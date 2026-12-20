"""Public score and box-score backup for browsers that cannot reach ESPN."""
import json
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from urllib.request import Request, urlopen

API = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/'
INTERVAL = 60


def read(path):
    request = Request(API + path, headers={'User-Agent': 'ScotchiSports/1.0 (NFL scoreboard)'})
    with urlopen(request, timeout=10) as response:
        return json.load(response)


def fields(obj, keys):
    return {k: obj[k] for k in keys.split() if k in obj}


def event_row(event):
    comp = event['competitions'][0]
    sides = [dict(fields(c, 'homeAway score'), team=fields(c['team'], 'id abbreviation shortDisplayName name logo color'))
             for c in comp['competitors']]
    sit = comp.get('situation') or {}
    situation = fields(sit, 'possession possessionText isRedZone shortDownDistanceText downDistanceText yardLine')
    situation['lastPlay'] = fields(sit.get('lastPlay') or {}, 'id probability')
    return dict(fields(event, 'id date shortName'), competitions=[
        dict(competitors=sides, status=comp['status'], situation=situation)])


def summary_row(data, event, stamp):
    comp = data['header']['competitions'][0]
    if str(comp['id']) != str(event['id']):
        raise ValueError('Mismatched summary')
    players = []
    for block in data['boxscore']['players']:
        groups = []
        for group in block.get('statistics', []):
            if not group.get('keys'):
                continue
            athletes = [dict(athlete=fields(a['athlete'], 'id displayName shortName'), stats=a['stats'])
                        for a in group.get('athletes', []) if a.get('athlete') and a.get('stats')]
            groups.append(dict(fields(group, 'keys name'), athletes=athletes))
        players.append(dict(team=fields(block['team'], 'id abbreviation'), statistics=groups))
    if len(players) != 2 or not any(g['athletes'] for p in players for g in p['statistics']):
        raise ValueError('No player stats yet')
    teams = [dict(team=fields(b['team'], 'abbreviation'), statistics=[
        fields(stat, 'name displayValue value') for stat in b.get('statistics', [])])
        for b in data['boxscore'].get('teams', [])]
    scoring = [fields(play, 'period clock awayScore homeScore type scoringType team text')
               for play in data.get('scoringPlays') or []]
    header = dict(competitions=[dict(competitors=[fields(c, 'homeAway linescores')
                                                   for c in comp['competitors']])])
    return dict(t=stamp, final=bool(comp['status']['type'].get('completed')),
                data=dict(boxscore=dict(players=players, teams=teams), scoringPlays=scoring, header=header))


def snapshot(season, stage, week, previous, fetch=read):
    board = fetch(f'scoreboard?seasontype={stage}&week={week}&dates={season}')
    if not board.get('events') or int(board['week']['number']) != week or int(board['season']['year']) != season:
        raise ValueError('Wrong or empty scoreboard')
    events = list(map(event_row, board['events']))
    stamp = int(time.time() * 1000)
    key = f'{season}/{stage}/{week}'
    prior = previous.get('summaries', {}) if previous.get('key') == key else {}

    def update(event):
        sid = str(event['id'])
        stored = prior.get(sid)
        if event['competitions'][0]['status']['type']['state'] == 'pre':
            return sid, None
        if stored and stored.get('final'):
            return sid, stored
        try:
            return sid, summary_row(fetch('summary?event=' + sid), event, stamp)
        except Exception as exc:
            print(f'{sid}: {exc}', flush=True)
            return sid, stored

    with ThreadPoolExecutor(max_workers=3) as pool:
        summaries = {k: v for k, v in pool.map(update, events) if v}
    return dict(key=key, at=stamp, events=events, summaries=summaries)


def config(page):
    def block(label):
        return json.loads(page.split('/* ===== ' + label + ' START', 1)[1].split('*/', 1)[1].split('/* =====', 1)[0])
    week = block('WEEK TICKET JSON')
    starts = [datetime.fromisoformat(e['date'].replace('Z', '+00:00')).timestamp() for e in block('BAKED GAMES')]
    return (int(week['season']), int(week.get('espn_seasontype') or (3 if week.get('stage') == 'playoffs' else 2)),
            int(week['espn_week'])), starts


def publish(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')
    for args in (['add', '--', str(path)], ['commit', '-qm', 'Update NFL scores and player stats'],
                 ['push', '-q', 'origin', 'HEAD:refs/heads/nfl-live']):
        subprocess.run(['git', *args], check=True)


def run(page, path):
    args, starts = config(page)
    stop = time.time() + 210 * 60
    previous = json.loads(path.read_text()) if path.exists() else {}
    failures = 0
    while time.time() < stop:
        now = time.time()
        # Stay idle outside the ticket's game windows, including the offseason.
        if not any(-5*3600 < kickoff-now < stop-now for kickoff in starts):
            break
        due = [s for s in starts if s > now]
        if due and not any(0 <= now-s < 5*3600 for s in starts):
            time.sleep(min(due)-now)
            continue
        try:
            data = snapshot(*args, previous)
        except Exception as exc:
            failures += 1
            if failures >= 5:
                raise
            print(f'Scoreboard unavailable: {exc}', flush=True)
            time.sleep(INTERVAL)
            continue
        failures = 0
        states = [e['competitions'][0]['status']['type']['state'] for e in data['events']]
        if 'in' in states or previous.get('events') != data['events'] or previous.get('summaries') != data['summaries']:
            publish(path, data)
        previous = data
        missing = any(e['competitions'][0]['status']['type']['state'] == 'post' and
                      not data['summaries'].get(str(e['id']), {}).get('final') for e in data['events'])
        if not missing and 'in' not in states:
            delayed = any(e['competitions'][0]['status']['type']['state'] == 'pre' and
                          0 <= now-datetime.fromisoformat(e['date'].replace('Z', '+00:00')).timestamp() < 3600
                          for e in data['events'])
            if not delayed:
                if not due or min(due) >= stop:
                    break
                time.sleep(max(1, min(due)-time.time()))
                continue
        time.sleep(max(1, now + INTERVAL - time.time()))


if __name__ == '__main__':
    run(Path(sys.argv[1]).read_text(), Path('scores.json'))
