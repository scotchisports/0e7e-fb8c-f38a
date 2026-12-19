"""Build the UK guide from public fixtures and UK television schedules.

This job writes only data. Never store page HTML, executable code or API credentials
in the feed. Keep an eighth day so the page can roll forward before the morning run.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
import gzip
import json
from pathlib import Path
import re
import shutil
import sys
import time
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright

UK = ZoneInfo('Europe/London')
NOW = datetime.now(UK)
DAYS = [NOW.date() + timedelta(days=i) for i in range(8)]
SPORTS = ('football', 'rugby', 'cricket', 'darts', 'nfl', 'golf', 'tennis', 'snooker', 'motorsport')
EXCLUDE = re.compile(r"\b(women\w*|ladies|girls|WTA|LPGA|SWPL\d*|WBBL|WTGL|female|frauen)\b", re.I)
# Match competition names, never the division of the clubs taking part in a cup.
LEAGUES = {'Premier League', 'Scottish Premiership'}
CUPS = {
    'FA Cup', 'FA Trophy', 'FA Vase', 'FA Youth Cup', 'Community Shield', 'FA Community Shield',
    'Carabao Cup', 'EFL Cup', 'League Cup', 'EFL Trophy', 'Premier League International Cup',
    'Scottish Cup', 'Scottish FA Cup', 'Scottish League Cup', 'Scottish Challenge Cup',
    'Scottish Junior Cup', 'SPFL Trust Trophy', 'Scottish Youth Cup', 'Scottish FA Youth Cup',
    'UEFA Super Cup', 'UEFA Champions League', 'UEFA Europa League', 'UEFA Conference League',
}
ALIASES = {
    'Premier Sports Cup': 'Scottish League Cup', 'KDM Evolution Trophy': 'Scottish Challenge Cup',
    'English Premier League': 'Premier League', 'Scottish Premier League': 'Scottish Premiership',
    'EFL Cup': 'Carabao Cup', 'League Cup': 'Carabao Cup', 'Scottish FA Cup': 'Scottish Cup',
    'Scottish Gas Scottish Cup': 'Scottish Cup', 'Vertu Trophy': 'EFL Trophy',
    'Emirates FA Cup': 'FA Cup', 'William Hill Premiership': 'Scottish Premiership',
    'SPFL Premiership': 'Scottish Premiership', 'Premier Sports League Cup': 'Scottish League Cup',
    'Champions League': 'UEFA Champions League', 'Europa League': 'UEFA Europa League',
    'Conference League': 'UEFA Conference League', 'UEFA Europa Conference League': 'UEFA Conference League',
}
CLUBS = {
    'qpr': 'queens park rangers', 'west brom': 'west bromwich albion',
    'mk dons': 'milton keynes dons', 'doncaster': 'doncaster rovers',
    'bournemouth afc': 'bournemouth', 'afc bournemouth': 'bournemouth',
    'brighton & hove albion': 'brighton', 'brighton and hove albion':'brighton', 'heart of midlothian': 'hearts',
    'aa gent':'gent', 'kaa gent':'gent', 'sk brann':'brann', 'fc lugano':'lugano',
    'man utd': 'manchester united', 'man city': 'manchester city',
    'clermont': 'clermont auvergne', 'sale': 'sale sharks', 'leicester': 'leicester tigers',
    'benetton rugby': 'benetton treviso', 'cardiff': 'cardiff rugby', 'bath': 'bath rugby',
    'rc toulon': 'toulon', 'vannes': 'rugby club vannes', 'exeter': 'exeter chiefs',
    'bordeaux': 'bordeaux begles', 'zebre parma': 'zebre',
}


def competition(label):
    label = clean(label.replace('\xa0', ' · ')).removeprefix('The ')
    parts = re.split(r' [·–-] | (?=(?:Final|Semi[- ]?Final|Quarter[- ]?Final|Qualifying|Qualifiers)\b)',
                     label, maxsplit=1, flags=re.I)
    parts[0] = ALIASES.get(parts[0], parts[0])
    return ' · '.join(parts)


EXTRA_FOOTBALL = {
    'Championship', 'League One', 'League Two', 'EFL Trophy', 'Carabao Cup',
    'La Liga', 'Serie A', 'Bundesliga', 'Belgian Pro League', 'Ligue 1',
    'Italian Super Cup', 'UEFA Champions League', 'UEFA Europa League', 'UEFA Conference League',
}


def extra_football(item):
    # Keep televised EFL and major European fixtures added from WherestheMatch.
    title = competition(item['comp']).split(' · ')[0]
    return title in EXTRA_FOOTBALL and not item.get('off')


def included(comp, name):
    if EXCLUDE.search(comp + ' ' + name):
        return False
    title = competition(comp).split(' · ')[0]
    return (title in LEAGUES or title in CUPS or
            any(side in ('England', 'Scotland') for side in name.split(' v ')))


def clean(s):
    return ' '.join(s.split())


def event(day, sport, kickoff, comp, name, channels):
    assert sport in SPORTS and day in DAYS
    if not re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d', kickoff):
        raise ValueError(f'Unexpected time {kickoff!r}')
    tv = list(dict.fromkeys(clean(c) for c in channels if c and c.strip()))
    return dict(date=day.isoformat(), sport=sport, time=kickoff, comp=clean(comp),
                name=clean(name), channels=tv or ['No UK TV listed'], off=not tv)


def fetch(url):
    for attempt in range(3):
        try:
            req = Request(url, headers={'Accept-Encoding': 'gzip', 'User-Agent': 'UKFamilySportGuide/1.0'})
            with urlopen(req, timeout=18) as r:
                data = r.read()
            return (gzip.decompress(data) if data.startswith(b'\x1f\x8b') else data).decode('utf-8')
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def document(url):
    return BeautifulSoup(fetch(url), 'html.parser')


def football_tv():
    doc = document('https://www.live-footballontv.com/')
    day = None
    result = []
    for row in doc.select('.fixture-date, .fixture'):
        if 'fixture-date' in row['class']:
            label = re.sub(r'(?<=\d)(st|nd|rd|th)\b', '', row.get_text(strip=True))
            day = datetime.strptime(label, '%A %d %B %Y').date()
            if day > DAYS[-1]:
                break
            continue
        if day not in DAYS:
            continue
        name = clean(row.select_one('.fixture__teams').text).split(' (joins')[0]
        comp = competition(row.select_one('.fixture__competition').get_text(strip=True))
        start = row.select_one('.fixture__time').get_text(strip=True)
        channels = [t.text for t in row.select('.channel-pill')]
        if included(comp, name) and re.fullmatch(r'\d\d:\d\d', start):
            result.append(event(day, 'football', start, comp, name, channels))
    if not doc.select_one('.fixture-date'):
        raise ValueError('Football TV dates missing')
    return result


def football_day(day):
    # The fixtures list also covers matches without a UK broadcast.
    doc = document('https://www.skysports.com/football-scores-fixtures/' + day.isoformat())
    canonical = doc.select_one('link[rel="canonical"]')
    today_root = day == NOW.date() and canonical and canonical['href'].endswith('/football-scores-fixtures')
    if not canonical or not (today_root or canonical['href'].endswith(day.isoformat())):
        raise ValueError(f'Wrong football schedule for {day}')
    result = []
    for row in doc.select('.ui-sport-match-score[data-state]'):
        data = json.loads(row['data-state'])
        label = re.sub(r'(?<=\d)(st|nd|rd|th)\b', '', data['start']['date'])
        if label != day.strftime('%A %-d %B'):
            raise ValueError(f'Fixture date {label} does not match {day}')
        comp = competition(data['competition']['name']['full'])
        name = ' v '.join(data['teams'][side]['name']['full'] for side in ('home','away'))
        if not included(comp, name) or data.get('isCancelled') or data.get('isPostponed') or data.get('isAbandoned'):
            continue
        start = data['start']['time']
        if re.fullmatch(r'\d\d:\d\d', start or ''):
            channel = (data.get('channel') or {}).get('description')
            result.append(event(day, 'football', start, comp, name, [channel] if channel else []))
    return result


def rugby():
    # Hosted runners can default to a US TV market. Choose UK listings as a visitor would.
    with sync_playwright() as pw:
        chrome = shutil.which('google-chrome') or shutil.which('chromium')
        browser = pw.chromium.launch(executable_path=chrome)
        page = browser.new_page(timezone_id='Europe/London', locale='en-GB')
        page.set_default_timeout(18000)
        page.route('**/*', lambda r: r.abort() if r.request.resource_type in ('image','media','font') else r.continue_())
        page.goto('https://www.rugbykickoff.com/', wait_until='domcontentloaded')
        form = page.locator('.site-settings-form')
        form.locator('[name=country_selected]').select_option('United Kingdom', force=True)
        form.locator('[name=timezone]').select_option('Europe/London', force=True)
        with page.expect_navigation(wait_until='domcontentloaded'):
            form.evaluate('form => form.requestSubmit()')
        rows = rugby_listings(page)
        browser.close()
        return rows


def rugby_listings(page):
    rows = []
    for i in range(1, 9):
        if i > 1:
            page.goto(f'https://www.rugbykickoff.com/?page={i}', wait_until='domcontentloaded')
        if (page.locator('[name=country_selected]').input_value() != 'United Kingdom' or
                page.locator('[name=timezone]').input_value() != 'Europe/London'):
            raise ValueError('Rugby guide did not switch to UK listings')
        doc = BeautifulSoup(page.content(), 'html.parser')
        cards = doc.select('.fixture-card')
        for card in cards:
            stamp = re.search(r'(\d{4}-\d\d-\d\d)/?$', card.select_one('.fixture-card__link')['href'])
            if not stamp:
                continue
            day = date.fromisoformat(stamp[1])
            if day > DAYS[-1]:
                return rows
            name = card.select_one('.fixture-card__title').get_text(' ', strip=True)
            comp = card.select_one('.fixture-card__location').text.split(' - ')[0]
            tv = [n['alt'] for n in card.select('.provider-pill img[alt]')]
            kickoff = card.select_one('.fixture-card__time-value').get_text(strip=True)
            if day in DAYS and tv and not EXCLUDE.search(name + ' ' + comp) and re.fullmatch(r'\d\d:\d\d', kickoff):
                rows.append(event(day, 'rugby', kickoff, comp, name, tv))
        if not doc.select_one(f'a[href="?page={i+1}"]'):
            break
    return rows


def sky(sport):
    doc = document(f'https://www.skysports.com/watch/{sport}-on-sky')
    dates = {d.strftime('%a %d %B').replace(' 0',' '): d for d in DAYS}
    rows = []
    day = None
    for n in doc.select('h3, .event-group'):
        if n.name == 'h3':
            label = re.sub(r'(?<=\d)(st|rd|nd|th)\b', '', clean(n.text))
            day = dates.get(label)
        elif day and n.strong and n.select_one('.event-detail') and not EXCLUDE.search(n.text):
            name = clean(n.strong.text)
            detail = clean(n.select_one('.event-detail').text)
            channels = re.findall(r'([^,()]+?)\s*\((\d\d:\d\d)\)', detail)
            if not channels or (sport == 'tennis' and re.search('United Cup|mixed',name,re.I)):
                continue
            comp = detail.split(',')[0] if not detail.startswith('Sky') else sport.title()
            if sport == 'nfl':
                sides = name.removeprefix('NFL: ').split(' @ ')
                if len(sides) != 2:
                    continue
                name = ' v '.join(reversed(sides)).replace('LA Chargers','Los Angeles Chargers')
                comp = 'NFL'
            rows.append(event(day, sport, channels[0][1], comp, name, [c for c, _ in channels]))
    return rows


def nfl_day(day):
    url = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=' + day.strftime('%Y%m%d')
    rows = []
    for game in json.loads(fetch(url))['events']:
        kickoff = datetime.fromisoformat(game['date']).astimezone(UK)
        if kickoff.date() not in DAYS or game['status']['type']['name'] in ('STATUS_POSTPONED','STATUS_CANCELED'):
            continue
        teams = {c['homeAway']:c['team']['displayName'] for c in game['competitions'][0]['competitors']}
        rows.append(event(kickoff.date(), 'nfl', kickoff.strftime('%H:%M'), 'NFL',
                          teams['home'] + ' v ' + teams['away'], []))
    return rows


def uk_week(sport):
    # The public guide switches weeks in JavaScript. Read the displayed cards for both weeks.
    slug = 'american-football' if sport == 'nfl' else sport
    rows = []
    with sync_playwright() as pw:
        chrome = shutil.which('google-chrome') or shutil.which('chromium')
        browser = pw.chromium.launch(executable_path=chrome)
        page = browser.new_page(timezone_id='Europe/London', locale='en-GB')
        page.route('**/*', lambda r: r.abort() if r.request.resource_type in ('image','media','font') else r.continue_())
        page.goto(f'https://whereismatch.com/watch/{slug}/', wait_until='domcontentloaded', timeout=40000)
        for week in range(2):
            if week:
                old = page.locator('.matches').inner_text()
                page.get_by_role('button', name='Next week', exact=True).click(timeout=12000)
                page.wait_for_function("s => document.querySelector('.matches')?.innerText !== s", arg=old, timeout=12000)
                page.wait_for_timeout(1000)
            doc = BeautifulSoup(page.content(), 'html.parser')
            for card in doc.select('article.match-card'):
                when = datetime.fromisoformat(card.time['datetime']).astimezone(UK)
                title = card.select_one('.match-title')
                comp = card.select_one('.match-meta').get_text(strip=True).split(' — Regular Season')[0]
                name = ' v '.join(t.text.strip() for t in title.select('.match-title__team')) or title.get_text(' ',strip=True)
                tv = [n.text.strip() for n in card.select('.channel-pill')]
                if when.date() not in DAYS or EXCLUDE.search(name + ' ' + comp) or not tv:
                    continue
                if sport == 'nfl' and comp.upper() != 'NFL':
                    continue
                rows.append(event(when.date(), sport, when.strftime('%H:%M'), comp, name, tv))
        browser.close()
    return rows


def key(item):
    def side(s):
        s = s.lower().strip().replace(' utd',' united')
        return CLUBS.get(s, s)
    name = item['name']
    if item['sport'] == 'golf':
        name = re.sub(r' \d{4}$', '', name.removeprefix('AfrAsia Bank '))
    return item['date'], item['sport'], tuple(map(side, name.split(' v ')))


def verified_cricket_times(results):
    # The UK listing kept the original start on Sunday and dropped Saturday.
    # FANZO's Sky Sports Cricket guide lists both broadcasts at 15:30 UK.
    # CSA's updated fixtures list the first balls at 18:00 SAST (16:00 GMT).
    # https://www.fanzo.com/en/tvguide/cricket/sky/5392
    # https://www.cricket.co.za/up-next/?fixture_type=159
    for day in (date(2026, 12, 12), date(2026, 12, 13)):
        if day not in DAYS:
            continue
        fixture = event(day, 'cricket', '15:30', 'Twenty20 International',
                        'South Africa v Bangladesh', ['Sky Sports Cricket'])
        k = key(fixture)
        current = results.setdefault(k, fixture)
        # Preserve the original link even though the broadcast time changed.
        current.update(time=fixture['time'], firstBall='16:00', linkTime='12:30')
        if current['off']:
            current.update(channels=fixture['channels'], off=False)


def generate(previous):
    retained = {key(x): x for x in previous['events'] if date.fromisoformat(x['date']) in DAYS
                and 'FloSports' not in x['channels']
                and (x['sport'] != 'football' or included(x['comp'], x['name']) or extra_football(x))}
    results = {}
    warnings = []

    def collect(label, fn, *args):
        try:
            rows = fn(*args)
            print(f'{label}: {len(rows)} fixtures', flush=True)
            return rows
        except Exception as exc:
            warnings.append(label)
            print(f'::warning::{label} unavailable: {str(exc)[:160]}', flush=True)
            return []

    def many(label, fn, dates):
        with ThreadPoolExecutor(max_workers=2) as pool:
            return [row for group in pool.map(lambda d: collect(f'{label} {d}', fn, d), dates) for row in group]

    # Match broadcast listings to fixture times. Never infer a UK channel from a US feed.
    football = many('Football', football_day, DAYS)
    for item in football:
        results[key(item)] = item
    for item in collect('UK football TV', football_tv):
        k = key(item)
        if k not in results:
            # Broadcasters often abbreviate one of the team names.
            matches = [j for j in results if j[:2] == k[:2] and len(j[2]) == len(k[2]) == 2
                       and any(a == b and a != 'tbc' for a,b in zip(j[2], k[2]))]
            if len(matches) == 1:
                k = matches[0]
        if k in results:
            item['name'] = results[k]['name']
        results[k] = item

    for item in collect('Rugby', rugby) + collect('Golf', sky, 'golf') + collect('Tennis', sky, 'tennis'):
        results[key(item)] = item
    for item in collect('Cricket', uk_week, 'cricket'):
        results[key(item)] = item

    nfl = many('NFL', nfl_day, [DAYS[0] - timedelta(days=1), *DAYS])
    for item in nfl:
        results[key(item)] = item
    for item in collect('UK NFL', uk_week, 'nfl') + collect('Sky NFL', sky, 'nfl'):
        k = key(item)
        if k in results:
            item['time'] = results[k]['time']
            if not results[k]['off']:
                item['channels'] = list(dict.fromkeys(item['channels'] + results[k]['channels']))
        results[k] = item

    if not any(x['sport'] == 'football' for x in results.values()) and any('football' in w.lower() for w in warnings):
        raise RuntimeError('Missing football schedule. Keeping the previous feed.')
    for k, old in retained.items():
        if k not in results:
            # Keep known finite listings where coverage can be partial, and games already in progress.
            started = (old['date'] == str(DAYS[0]) and old['time'] <= NOW.strftime('%H:%M'))
            same_game = any(j[:2] == k[:2] and any(a == b and a != 'tbc' for a,b in zip(j[2],k[2]))
                            for j in results)
            missing_day = f"Football {old['date']}" in warnings
            if not same_game and (started or old['sport'] != 'football' or extra_football(old) or missing_day or 'UK football TV' in warnings):
                results[k] = old
            continue
        current = results[k]
        if current['off'] and (not old['off'] and warnings or old['off']):
            current['channels'], current['off'] = old['channels'], old['off']
        if old['sport'] == 'rugby' and any('Sports ' in c for c in old['channels']):
            if any(c in ('Premier Sports', 'TNT Sports') for c in current['channels']):
                current['channels'] = old['channels']
        # Preserve full team names from the initial manually checked schedule.
        if len(current['name']) < len(old['name']):
            current['name'] = old['name']

    # Apply confirmed changes after the missing-fixture fallback as well as the live listings.
    verified_cricket_times(results)
    rows = sorted(results.values(), key=lambda x:(x['date'], SPORTS.index(x['sport']), x['time'], x['off']))
    if len(rows) < max(5, len(retained) // 2) or len({r['date'] for r in rows}) < 3:
        raise RuntimeError('Incomplete schedule. Keeping the previous feed.')
    return dict(first=str(DAYS[0]), updated=NOW.isoformat(timespec='seconds'), partial=bool(warnings), events=rows)


if __name__ == '__main__':
    old = json.loads(Path(sys.argv[1]).read_text())
    if any('FloSports' in x['channels'] for x in old['events']):
        old = json.loads(Path(__file__).with_name('schedule.json').read_text())
    feed = generate(old)
    if any('FloSports' in x['channels'] for x in feed['events']):
        raise ValueError('Unexpected USA coverage in UK fixtures')
    Path(sys.argv[2]).write_text(json.dumps(feed, ensure_ascii=False, separators=(',',':')) + '\n')
    print(f"Built {len(feed['events'])} events from {feed['first']}.")
