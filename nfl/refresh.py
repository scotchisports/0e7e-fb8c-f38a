"""Build a small public NFL data file. No ticket data is sent to either feed."""
import csv
import io
import json
import math
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

from bs4 import BeautifulSoup

GAMES = "https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv"
COVERS = "https://www.covers.com/sport/football/nfl/odds"
ESPN = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/"
PICKS = "https://www.covers.com/sport/football/nfl/matchup/{}/picks"
# Player markets kept from each Covers game page, by its link slug.
PROP_KINDS = {"passingyards": "pass", "passingtouchdowns": "ptd", "rushingyards": "rush",
              "receivingyards": "rec", "receptionsmade": "recs", "scoreatouchdown": "td"}
EAST = ZoneInfo("America/New_York")
ALIASES = {"JAC": "JAX", "WAS": "WSH", "LA": "LAR"}


def download(url, timeout=35):
    req = Request(url, headers={"User-Agent": "ScotchiSports/1.0 (NFL scoreboard)"})
    with urlopen(req, timeout=timeout) as response:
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
        if not row["away_score"] and (row.get("espn") or "").isdigit():
            g["event"] = row["espn"]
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
            link = row.select_one('a[href*="/matchup/"]')
            found = link and re.search(r"/matchup/(\d+)", link["href"])
            if found:
                result.setdefault((game["day"], *teams), {})["_matchup"] = found[1]
    return result


def american_to_decimal(text):
    n = number(text.replace("+", ""))
    if n is None or abs(n) < 100:
        return None
    return round(1 + (n/100 if n > 0 else 100/abs(n)), 3)


def props(html, away, home):
    """Player props from a Covers game page: one side each, priced by every listed book."""
    soup = BeautifulSoup(html, "html.parser")
    found = {}
    for card in soup.select(".game-projections-container"):
        slug = card.select_one('a[data-linkcont^="odds_click-"]')
        kind = slug and PROP_KINDS.get(slug["data-linkcont"].split("-")[1])
        player = card.select_one("a.player-link")
        text = " ".join(card.get_text(" ", strip=True).split())
        matchup = re.search(r"\b([A-Z]{2,3}) @ ([A-Z]{2,3})\b", text)
        if not kind or not player or not matchup or (team(matchup[1]), team(matchup[2])) != (away, home):
            continue
        logo = card.select_one('.card-info img[src*="/svg_logos/nfl/"]')
        side_team = logo and re.search(r"/nfl/([a-z]+)\.svg", logo["src"])
        pos = card.select_one(".player-position")
        proj = re.search(r"(\d+(?:\.\d+)?)\s+(?:OVER|UNDER|TDs)\s+PROJECTION", text)
        books = {}
        for column in card.select(".compare-odds-column"):
            logo_img, odds = column.select_one("img[alt]"), column.select_one("a.book-odds")
            if not logo_img or not odds:
                continue
            book = logo_img["alt"].replace(" logo", "").strip()
            quote = re.match(r"^(?:([ou])(\d+(?:\.\d+)?)\s+)?([+-]\d+)$", " ".join(odds.get_text(" ", strip=True).split()))
            price = quote and american_to_decimal(quote[3])
            if not price or not book or len(book) > 30:
                continue
            books[book] = [float(quote[2]) if quote[2] else None, price, quote[1] or "y"]
        sides = {v[2] for v in books.values()}
        if not books or len(sides) != 1 or (kind == "td") != (sides == {"y"}):
            continue
        name = " ".join(player.get_text(" ", strip=True).split())
        avatar = card.select_one("img.AvatarImage[alt]")
        full = avatar["alt"].removesuffix(" logo").strip() if avatar else ""
        if not full or not name or full[0].lower() != name[0].lower() or len(full) > 64:
            full = name
        found[(kind, side_team and side_team[1], full)] = {
                               "k": kind, "p": name, "full": full, "pos": (pos.get_text(strip=True).strip("()") if pos else ""),
                               "t": team(side_team[1].upper()) if side_team else None, "s": sides.pop(),
                               "proj": float(proj[1]) if proj else None,
                               "b": {book: v[:2] for book, v in books.items()}}
    return list(found.values())


BOOK_KEEP = timedelta(hours=36)


def merge_books(old_game, fresh, stamp, now):
    """Fresh quotes per book, keeping earlier quotes from books this run did not see.

    Covers shows US sportsbooks to some visitors and prediction markets (Polymarket,
    Novig...) to others, so one run can miss bet365 entirely. Replacing the whole set
    lost bet365 until a later run happened to see it again. Each quote carries its own
    time so the page can drop old ones.
    """
    kept = {}
    for name, q in (old_game.get("books") or {}).items():
        at = q.get("at") or old_game.get("at")
        try:
            fresh_enough = at and now - datetime.fromisoformat(at) < BOOK_KEEP
        except ValueError:
            fresh_enough = False
        if fresh_enough:
            kept[name] = {**q, "at": at}
    return {**kept, **{name: {**q, "at": stamp} for name, q in fresh.items()}}


def espn_preview(game, data, league, stamp):
    """Small, dated backup for browsers that cannot fetch ESPN game summaries."""
    header = data["header"]
    comp = header["competitions"][0]
    teams = {t["homeAway"]: t["team"] for t in comp["competitors"]}
    kickoff = datetime.fromisoformat(comp["date"].replace("Z", "+00:00"))
    if (str(header["id"]) != game["event"] or comp["status"]["type"]["state"] != "pre"
            or str(kickoff.astimezone(EAST).date()) != game["day"]
            or any(team(teams[k]["abbreviation"]) != game[k] for k in ("away", "home"))):
        return None
    result = dict(at=stamp, id=game["event"], date=comp["date"], teamStats={}, leaders={}, reports={})
    for side, tm in teams.items():
        ab = team(tm["abbreviation"])
        projection = data.get("predictor", {}).get(side+"Team", {}).get("gameProjection")
        result["fpi"+side.title()] = number(str(projection)) if projection is not None else None
        summary = next((t["injuries"] for t in data.get("injuries", [])
                        if t["team"].get("id") == tm["id"]), None)
        full = league.get(str(tm["id"]))
        if summary is None and full is None:
            continue
        # Keep just the fields used by the same status parser as the live view.
        rows = {}
        for item in (summary or []) + (full or []):
            ath = item.get("athlete") or {}
            name = ath.get("displayName")
            date = item.get("date") or ""
            if name and (name not in rows or date >= rows[name][0]):
                rows[name] = [date, name, (ath.get("position") or {}).get("abbreviation", ""),
                              item.get("status", ""), (item.get("details") or {}).get("type", "")]
        result["reports"][ab] = [v[1:] for v in rows.values()]
    for block in data.get("boxscore", {}).get("teams", []):
        result["teamStats"][team(block["team"]["abbreviation"])] = {
            stat["name"]: number(stat.get("displayValue")) for stat in block.get("statistics", [])
            if re.fullmatch(r"-?\d+(?:\.\d+)?", str(stat.get("displayValue")))}
    for block in data.get("leaders", []):
        by_role = result["leaders"][team(block["team"]["abbreviation"])] = {}
        for role in block.get("leaders", []):
            if role["name"] in ("passingYards", "rushingYards", "receivingYards") and role.get("leaders"):
                first = role["leaders"][0]
                ath = first.get("athlete") or {}
                by_role[role["name"]] = dict(name=ath.get("displayName"), short=ath.get("shortName"),
                                             raw=first.get("displayValue", ""))
    odds = (data.get("pickcenter") or [{}])[0]
    for key, market, side in (("Spread", "pointSpread", "away"), ("Total", "total", "over")):
        for phase in ("open", "close"):
            line = odds.get(market, {}).get(side, {}).get(phase, {}).get("line")
            if re.fullmatch(r"[oO]?[+-]?\d+(?:\.\d+)?", str(line)):
                result[phase+key] = float(str(line).lstrip("oO"))
    return result


def refresh_previews(games, stamp, now):
    today = now.astimezone(EAST).date()
    upcoming = [g for g in games if g.get("event") and "score" not in g
                and str(today) <= g["day"] <= str(today+timedelta(days=6))]
    if not upcoming:
        return
    try:
        league = {str(t["id"]): t["injuries"] for t in json.loads(download(ESPN+"injuries", 10))["injuries"]}
    except Exception as error:
        print("League report unavailable:", error, file=sys.stderr)
        league = {}

    def load(game):
        try:
            raw = json.loads(download(ESPN+"summary?event="+game["event"], 10))
            item = espn_preview(game, raw, league, stamp)
            if item:
                game["preview"] = item
        except Exception as error:
            print("ESPN preview unavailable:", game["event"], error, file=sys.stderr)
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(load, upcoming))
    print(sum("preview" in g for g in upcoming), "dated ESPN previews")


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
    refresh_previews(games, stamp, now)
    matched = priced = 0
    for game in games:
        key = game["day"], game["away"], game["home"]
        if "score" in game:
            continue
        prior = old.get(key, {}).get("preview")
        if prior and prior.get("id") == game.get("event") and "preview" not in game:
            game["preview"] = prior  # Keep original timestamp. The site enforces a 24h limit.
        matchup = board.get(key, {}).get("_matchup")
        found = []
        if matchup:
            try:
                found = props(download(PICKS.format(matchup)), game["away"], game["home"])
            except Exception as error:
                print("Props unavailable:", key, error, file=sys.stderr)
        if found:
            priced += 1
            game.update(propsAt=stamp, props=found)
        elif old.get(key, {}).get("props"):
            game.update(propsAt=old[key]["propsAt"], props=old[key]["props"])
        fresh = {name: q for name, q in board.get(key, {}).items() if isinstance(q, dict) and "moneyline" in q}
        if fresh:
            matched += 1
        books = merge_books(old.get(key, {}), fresh, stamp, now)
        if books:
            game.update(at=max(q["at"] for q in books.values()), books=books)
    print(season, len(games), "fixtures,", matched, "with fresh prices,", priced, "with player props")
    return dict(season=season, statsAt=stats_at, games=games)


if __name__ == "__main__":
    src, dst = map(Path, sys.argv[1:])
    result = build(json.loads(src.read_text()) if src.exists() else {}, datetime.now(timezone.utc))
    dst.write_text(json.dumps(result, separators=(",", ":"), allow_nan=False)+"\n")
