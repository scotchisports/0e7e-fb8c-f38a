"""Build a small public NFL data file. No ticket data is sent to either feed."""
import csv
import io
import json
import math
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

from bs4 import BeautifulSoup

GAMES = "https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv"
COVERS = "https://www.covers.com/sport/football/nfl/odds"
EAST = ZoneInfo("America/New_York")
ALIASES = {"JAC": "JAX", "WAS": "WSH", "LA": "LAR"}


def download(url):
    req = Request(url, headers={"User-Agent": "ScotchiSports/1.0 (NFL scoreboard)"})
    with urlopen(req, timeout=35) as response:
        return response.read().decode("utf-8-sig")


def team(ab):
    return ALIASES.get(ab, ab)


def number(value):
    if not value or value == "NA":
        return None
    result = float(value)
    return result if math.isfinite(result) else None


def schedule(text, season):
    games = []
    for row in csv.DictReader(io.StringIO(text)):
        if row["season"] != str(season):
            continue
        away, home = team(row["away_team"]), team(row["home_team"])
        week = int(row["week"]) if row["game_type"] == "REG" else {
            "WC": 19, "DIV": 20, "CON": 21, "SB": 23
        }.get(row["game_type"])
        if not week or not row["gameday"]:
            continue
        g = dict(week=week, day=row["gameday"], away=away, home=home)
        # nflverse spread_line is the expected home margin, i.e. the away handicap.
        if row["away_score"] and row["home_score"]:
            g.update(score=[int(row["away_score"]), int(row["home_score"])],
                     spread=number(row["spread_line"]),
                     ml=[number(row["away_moneyline"]), number(row["home_moneyline"])])
        games.append(g)
    if len(games) < 250 or len({g["away"] for g in games}) != 32:
        raise ValueError("Incomplete NFL schedule")
    return games


def quote(cell, market):
    sides = [cell.select_one("."+side+"-cell") for side in ("away", "home")]
    prices = []
    for side in sides:
        raw = side and side.select_one(".__decimal")
        value = number(raw.get_text(strip=True)) if raw else None
        if value is None or not 1 < value <= 1001:
            return None
        prices.append(value)
    if market == "moneyline":
        if not 0.95 < sum(1/p for p in prices) < 1.25:
            return None
        return {"moneyline": prices}
    lines = []
    for i, side in enumerate(sides):
        text = side.get_text(" ", strip=True).replace("−", "-")
        match = re.match(r"^(?:[ouOU]\s*)?([+-]?\d+(?:\.\d+)?)\s", text)
        if market == "total" and not text.lower().startswith("ou"[i]):
            return None
        if not match:
            return None
        lines.append(float(match[1]))
    a, h = lines
    if market == "spread" and a == -h and abs(a) < 50:
        return {market: a, market+"Prices": prices}
    if market == "total" and 10 < a == h < 100:
        return {market: a, market+"Prices": prices}


def markets(html, games, now):
    today = now.astimezone(EAST).date()
    # Only the upcoming meeting. Never apply a reversed or old divisional matchup.
    upcoming = {(g["away"], g["home"]): g for g in games if "score" not in g
                and str(today) <= g["day"] <= str(today+timedelta(days=9))}
    result = {}
    soup = BeautifulSoup(html, "html.parser")
    for market in ("moneyline", "spread", "total"):
        for row in soup.select(f"#{market}-table .oddsGameRow"):
            teams = tuple(team(img["alt"].split()[0]) for img in row.select(".teams-div img[alt]"))
            game = upcoming.get(teams)
            if not game:
                continue
            day = datetime.fromisoformat(game["day"]).date()
            stamp = row.select_one(".game-time")
            label = stamp.get_text(" ", strip=True).replace("\xa0", " ").split(",")[0].strip() if stamp else ""
            if label != day.strftime("%b %d").replace(" 0", " ") and not (
                (label == "Today" and day == today) or (label == "Tomorrow" and day == today+timedelta(days=1))
            ):
                continue
            for cell in row.select("td[data-book]"):
                book = cell["data-book"].strip()
                try:
                    value = quote(cell, market)
                except ValueError:
                    continue
                if value is None or not book or len(book) > 42:
                    continue
                key = (game["day"], *teams)
                result.setdefault(key, {}).setdefault(book, {}).update(value)
    return result


def build(previous, now):
    stamp = now.isoformat(timespec="seconds")
    season = now.year - (now.month < 4)
    if previous.get("season") != season:
        previous = {}
    try:
        games = schedule(download(GAMES), season)
        if sum("score" in g for g in games) < sum("score" in g for g in previous.get("games", [])):
            raise ValueError("Regressed score count")
        stats_at = stamp
    except Exception as error:
        print("Schedule unavailable:", error, file=sys.stderr)
        if not previous:
            raise
        games, stats_at = previous["games"], previous["statsAt"]
    try:
        board = markets(download(COVERS), games, now)
    except Exception as error:
        print("Comparison unavailable:", error, file=sys.stderr)
        board = {}
    old = {(g["day"], g["away"], g["home"]): g for g in previous.get("games", [])}
    matched = 0
    for game in games:
        key = game["day"], game["away"], game["home"]
        if "score" in game:
            continue
        books = {name: q for name, q in board.get(key, {}).items() if "moneyline" in q}
        if books:
            matched += 1
            game.update(at=stamp, books=books)
        elif old.get(key, {}).get("books"):
            game.update(at=old[key]["at"], books=old[key]["books"])
    print(season, len(games), "fixtures,", matched, "with fresh prices")
    return dict(season=season, statsAt=stats_at, games=games)


if __name__ == "__main__":
    src, dst = map(Path, sys.argv[1:])
    result = build(json.loads(src.read_text()) if src.exists() else {}, datetime.now(timezone.utc))
    dst.write_text(json.dumps(result, separators=(",", ":"), allow_nan=False)+"\n")
