import unittest
from unittest.mock import Mock
from live import snapshot


class BackupTests(unittest.TestCase):
    def setUp(self):
        sides = [dict(homeAway=side, score=0, team=dict(abbreviation=ab))
                 for side, ab in [('away', 'NYJ'), ('home', 'ARI')]]
        comp = dict(competitors=sides, status=dict(type=dict(state='in', completed=False)))
        self.game = dict(id='42', date='2026-12-20T21:05Z', competitions=[comp])
        self.board = dict(events=[self.game], season=dict(year=2026), week=dict(number=15))
        self.summary = dict(header=dict(competitions=[dict(comp, id='42')]), boxscore=dict(players=[
            dict(team=side['team'], statistics=[dict(name='receiving', keys=['receptions'],
                 athletes=[dict(athlete=dict(displayName='Mason Taylor'), stats=['0'])] if i == 0 else [])])
            for i, side in enumerate(sides)]))

    def test_partial_failure_retains_the_last_stat_and_its_time(self):
        result = snapshot(2026, 2, 15, {}, Mock(side_effect=[self.board, self.summary]))
        row = result['summaries']['42']
        self.assertEqual(row['data']['boxscore']['players'][0]['statistics'][0]['athletes'][0]['stats'], ['0'])
        row['t'] = 1000
        new = snapshot(2026, 2, 15, result, Mock(side_effect=[self.board, TimeoutError('summary timed out')]))
        self.assertEqual(new['summaries']['42']['t'], 1000)
        self.assertGreater(new['at'], 1000)

    def test_no_pregame_summary_and_no_cross_week_reuse(self):
        self.game['competitions'][0]['status']['type']['state'] = 'pre'
        get = Mock(return_value=self.board)
        result = snapshot(2026, 2, 15, {}, get)
        self.assertEqual(get.call_count, 1)
        self.assertEqual(result['summaries'], {})
        with self.assertRaises(ValueError):
            snapshot(2026, 2, 16, result, get)


if __name__ == '__main__':
    unittest.main()
