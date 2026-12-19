"""Offline fixture checks. Run with python -m unittest discover -s nfl."""
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

import refresh


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self.game = dict(away="SEA", home="PHI", day="2026-12-19", event="123")
        self.comp = dict(status={"type": {"state": "pre"}}, date="2026-12-20T01:00Z", competitors=[
            dict(homeAway="home", team=dict(id="1", abbreviation="PHI")),
            dict(homeAway="away", team=dict(id="2", abbreviation="SEA"))])
        self.data = dict(header=dict(id="123", competitions=[self.comp]),
                         predictor={"homeTeam": {"gameProjection": "34.7"}})

    def test_matching_fixture_and_newest_report(self):
        injury = dict(athlete={"displayName": "A. Player"}, date="2026-12-18T16:00Z", status="Out")
        self.data["injuries"] = [dict(team={"id": "1"}, injuries=[injury])]
        league = {"1": [dict(injury, status="Active", date="2026-12-19T12:00Z")]}
        preview = refresh.espn_preview(self.game, self.data, league, "stamp")
        self.assertEqual(preview["fpiHome"], 34.7)
        self.assertEqual(preview["reports"]["PHI"][0][2], "Active")
        self.assertNotIn("SEA", preview["reports"])
        for change in (dict(event="124"), dict(day="2026-12-20"), dict(away="NE")):
            self.assertIsNone(refresh.espn_preview({**self.game, **change}, self.data, {}, "stamp"))
        self.comp["status"]["type"]["state"] = "in"
        self.assertIsNone(refresh.espn_preview(self.game, self.data, {}, "stamp"))

    def test_outage_keeps_odds_and_does_not_redate_old_summary(self):
        prior = {**self.game, "preview": {"id": "123", "at": "2026-12-16T06:00:00Z"},
                 "books": {"bet365": {"at": "2026-12-19T10:00:00Z", "moneyline": [1.5, 2.8]}}}
        now = datetime(2026, 12, 19, 12, tzinfo=timezone.utc)
        with patch.object(refresh, "download", side_effect=["schedule", "", OSError("offline"), OSError("offline")]), \
                patch.object(refresh, "schedule", return_value=[self.game.copy()]), \
                patch("builtins.print"):
            out = refresh.build({"season": 2026, "games": [prior], "statsAt": now.isoformat()}, now)
        self.assertEqual(out["games"][0]["preview"]["at"], prior["preview"]["at"])
        self.assertEqual(out["games"][0]["books"], prior["books"])

    def test_full_name_from_player_avatar(self):
        card = """<section class="game-projections-container">ATL @ WSH
        <a data-linkcont="odds_click-rushingyards-x"></a>
        <a class="player-link">B. Robinson</a>
        <img class="AvatarImage" alt="Bijan Robinson logo">
        <div class="card-info"><img src="/svg_logos/nfl/atl.svg"></div>
        <div class="compare-odds-column"><img alt="bet365 logo"><a class="book-odds">o79.5 -115</a></div>
        </section>"""
        row = refresh.props(card, "ATL", "WSH")[0]
        self.assertEqual((row["full"], row["t"], row["s"]), ("Bijan Robinson", "ATL", "o"))
        self.assertEqual(row["b"]["bet365"], [79.5, 1.87])
