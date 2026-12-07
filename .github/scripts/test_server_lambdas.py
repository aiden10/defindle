import datetime
import importlib
import pathlib
import sys
import types
import unittest
from unittest.mock import patch


def _install_lambda_dependency_stubs() -> None:
    """Install lightweight stubs for boto3/botocore/jwt if absent (e.g. CI validate job)."""
    if "boto3" not in sys.modules:
        boto3_mod = types.ModuleType("boto3")
        boto3_mod.client = lambda *args, **kwargs: None  # type: ignore[attr-defined]
        boto3_mod.resource = lambda *args, **kwargs: None  # type: ignore[attr-defined]
        dynamodb_mod = types.ModuleType("boto3.dynamodb")
        types_mod = types.ModuleType("boto3.dynamodb.types")

        class _DummyDeserializer:
            def deserialize(self, val):
                return val

        types_mod.TypeDeserializer = _DummyDeserializer  # type: ignore[attr-defined]
        sys.modules["boto3"] = boto3_mod
        sys.modules["boto3.dynamodb"] = dynamodb_mod
        sys.modules["boto3.dynamodb.types"] = types_mod

    if "botocore" not in sys.modules:
        botocore_mod = types.ModuleType("botocore")
        exc_mod = types.ModuleType("botocore.exceptions")

        class ClientError(Exception):
            def __init__(self, error_response, operation_name="UpdateItem"):
                super().__init__(str(error_response))
                self.response = error_response
                self.operation_name = operation_name

        exc_mod.ClientError = ClientError  # type: ignore[attr-defined]
        sys.modules["botocore"] = botocore_mod
        sys.modules["botocore.exceptions"] = exc_mod

    if "jwt" not in sys.modules:
        jwt_mod = types.ModuleType("jwt")

        class ExpiredSignatureError(Exception):
            pass

        class InvalidTokenError(Exception):
            pass

        jwt_mod.ExpiredSignatureError = ExpiredSignatureError  # type: ignore[attr-defined]
        jwt_mod.InvalidTokenError = InvalidTokenError  # type: ignore[attr-defined]
        jwt_mod.decode = lambda *args, **kwargs: {}  # type: ignore[attr-defined]
        sys.modules["jwt"] = jwt_mod


REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
SERVER_DIR = str(REPO_ROOT / "server")
if SERVER_DIR not in sys.path:
    sys.path.insert(0, SERVER_DIR)

_install_lambda_dependency_stubs()

daily = importlib.import_module("daily")
update_stats = importlib.import_module("update_stats")
get_stats = importlib.import_module("get_stats")


class DailyLambdaTest(unittest.TestCase):
    def test_parse_requested_date_validation(self) -> None:
        today = datetime.date(2026, 12, 5)
        self.assertEqual(daily.parse_requested_date(None, today), today)
        self.assertEqual(
            daily.parse_requested_date("2026-12-01", today),
            datetime.date(2026, 12, 1),
        )
        with self.assertRaises(ValueError):
            daily.parse_requested_date("2026-12-06", today)
        with self.assertRaises(ValueError):
            daily.parse_requested_date("2025-06-18", today)
        with self.assertRaises(ValueError):
            daily.parse_requested_date("not-a-date", today)

    def test_archive_word_does_not_overwrite_today_cache(self) -> None:
        defs = {
            "species": ["def1", "def2"],
            "practice": ["def3", "def4"],
            "measure": ["def5", "def6"],
        }
        writes = []

        def fake_read(key):
            if key == "all_definitions.json":
                return defs
            if key == "examples.json":
                return {
                    "species": ["a <REDACTED> of molecule"],
                    "practice": ["it is their <REDACTED>"],
                    "measure": ["strong <REDACTED> were taken"],
                }
            raise FileNotFoundError(key)

        def fake_write(key, data):
            writes.append((key, data))

        today = datetime.date(2026, 12, 5)
        daily._EXAMPLES_CACHE = None
        with patch.object(daily, "s3_read_json", side_effect=fake_read), patch.object(
            daily, "s3_write_json", side_effect=fake_write
        ):
            archive_res = daily.get_daily_word(requested_date="2026-12-01", today_date=today)
            self.assertEqual(archive_res["date"], "2026-12-01")
            self.assertEqual(archive_res["today"], "2026-12-05")
            self.assertTrue(archive_res["isArchive"])
            self.assertEqual(len(archive_res["examples"]), 1)
            self.assertEqual(writes, [])

            today_res = daily.get_daily_word(requested_date=None, today_date=today)
            self.assertEqual(today_res["date"], "2026-12-05")
            self.assertFalse(today_res["isArchive"])
            self.assertEqual(len(today_res["examples"]), 1)
            self.assertEqual(len(writes), 1)
            self.assertEqual(writes[0][0], "cache.json")


class StatsLambdaTest(unittest.TestCase):
    def test_update_stats_prevents_same_day_farming_and_tracks_streaks(self) -> None:
        day1 = datetime.date(2026, 12, 4)
        day2 = datetime.date(2026, 12, 5)

        stats, updated, reason = update_stats.apply_daily_result(
            {},
            {
                "date": "2026-12-04",
                "outcome": "correct",
                "incorrect_guesses": 1,
                "total_guesses": 2,
                "guessed_words": ["Water", "species"],
            },
            today_date=day1,
        )
        self.assertTrue(updated)
        self.assertIsNone(reason)
        self.assertEqual(stats["current_streak"], 1)
        self.assertEqual(stats["max_streak"], 1)
        self.assertEqual(stats["days_played"], 1)
        self.assertEqual(stats["completed_games"], 1)
        self.assertEqual(stats["guess_distribution"]["2"], 1)
        self.assertEqual(stats["guess_counts"], {"water": 1, "species": 1})

        # Replay on same day is rejected without mutating stats.
        same_day, updated_again, reason_again = update_stats.apply_daily_result(
            stats,
            {
                "date": "2026-12-04",
                "outcome": "correct",
                "incorrect_guesses": 0,
                "total_guesses": 1,
                "guessed_words": ["water"],
            },
            today_date=day1,
        )
        self.assertFalse(updated_again)
        self.assertEqual(reason_again, "already_recorded")
        self.assertEqual(same_day, stats)

        # Consecutive day win increments streak.
        day2_stats, updated_day2, _ = update_stats.apply_daily_result(
            stats,
            {
                "date": "2026-12-05",
                "outcome": "correct",
                "incorrect_guesses": 0,
                "total_guesses": 1,
                "guessed_words": ["water"],
            },
            today_date=day2,
        )
        self.assertTrue(updated_day2)
        self.assertEqual(day2_stats["current_streak"], 2)
        self.assertEqual(day2_stats["max_streak"], 2)
        self.assertEqual(day2_stats["days_played"], 2)
        self.assertEqual(day2_stats["guess_counts"]["water"], 2)

        # Archive date on day2 does not affect daily stats.
        _, updated_archive, reason_archive = update_stats.apply_daily_result(
            stats,
            {"date": "2026-12-01", "outcome": "correct", "incorrect_guesses": 0, "total_guesses": 1},
            today_date=day2,
        )
        self.assertFalse(updated_archive)
        self.assertEqual(reason_archive, "not_today")

    def test_update_stats_rejects_invalid_payloads(self) -> None:
        today = datetime.date(2026, 12, 5)
        with self.assertRaises(ValueError):
            update_stats.apply_daily_result(
                {},
                {"date": "2026-12-05", "outcome": "hacked", "incorrect_guesses": 0, "total_guesses": 1},
                today_date=today,
            )
        with self.assertRaises(ValueError):
            update_stats.apply_daily_result(
                {},
                {"date": "2026-12-05", "outcome": "correct", "incorrect_guesses": 6, "total_guesses": 7},
                today_date=today,
            )

    def test_get_stats_resets_stale_streak_and_fills_defaults(self) -> None:
        formatted = get_stats.format_user_stats(
            {
                "current_streak": 3,
                "completed_games": 5,
                "give_up_count": 1,
                "incorrect_guesses": 9,
                "correct_guesses": 4,
                "days_played": 5,
                "last_played_date": "2026-12-01",
            },
            today_date=datetime.date(2026, 12, 5),
        )
        self.assertEqual(formatted["current_streak"], 0)
        self.assertEqual(formatted["max_streak"], 3)
        self.assertEqual(formatted["guess_distribution"]["1"], 0)


if __name__ == "__main__":
    unittest.main()
