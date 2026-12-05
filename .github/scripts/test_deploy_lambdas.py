import json
import pathlib
import tempfile
import unittest
import zipfile

import deploy_lambdas


class DeployLambdasTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.root = pathlib.Path(self.tmpdir.name)
        (self.root / "server").mkdir()
        (self.root / "server" / "daily.py").write_text("def lambda_handler(e, c): return {}\n", encoding="utf-8")
        (self.root / "server" / "check_token.py").write_text("def lambda_handler(e, c): return {}\n", encoding="utf-8")

        self.config_path = self.root / "server" / "lambdas.json"
        self.config_path.write_text(
            json.dumps(
                {
                    "region": "us-east-2",
                    "functions": {
                        "server/daily.py": ["fn-daily-test", "fn-daily-prod"],
                        "server/check_token.py": "fn-check-token",
                    },
                }
            ),
            encoding="utf-8",
        )

    def tearDown(self) -> None:
        self.tmpdir.cleanup()

    def test_archive_filename_from_handler(self) -> None:
        self.assertEqual(
            deploy_lambdas.archive_filename_from_handler("lambda_function.lambda_handler"),
            "lambda_function.py",
        )
        self.assertEqual(
            deploy_lambdas.archive_filename_from_handler("check_token.lambda_handler"),
            "check_token.py",
        )
        with self.assertRaises(ValueError):
            deploy_lambdas.archive_filename_from_handler("badhandler")

    def test_selects_only_changed_function_files(self) -> None:
        _, functions = deploy_lambdas.load_config(self.config_path)
        selected = deploy_lambdas.select_sources_to_deploy(
            functions,
            changed_files=["server/check_token.py", "server/README.md"],
            deploy_all=False,
        )
        self.assertEqual(selected, ["server/check_token.py"])

    def test_infra_change_triggers_all_functions(self) -> None:
        _, functions = deploy_lambdas.load_config(self.config_path)
        selected = deploy_lambdas.select_sources_to_deploy(
            functions,
            changed_files=["server/lambdas.json"],
            deploy_all=False,
        )
        self.assertEqual(selected, ["server/daily.py", "server/check_token.py"])

    def test_deploy_packages_using_live_handler_name(self) -> None:
        calls: list[list[str]] = []
        zip_contents: dict[str, list[str]] = {}

        def fake_runner(args: list[str]) -> str:
            calls.append(args)
            if args[:2] == ["lambda", "get-function-configuration"]:
                fn = args[args.index("--function-name") + 1]
                return "lambda_function.lambda_handler" if "daily" in fn else "check_token.lambda_handler"
            if args[:2] == ["lambda", "update-function-code"]:
                fn = args[args.index("--function-name") + 1]
                zip_arg = args[args.index("--zip-file") + 1].removeprefix("fileb://")
                with zipfile.ZipFile(zip_arg, "r") as zf:
                    zip_contents[fn] = zf.namelist()
            return ""

        deployed = deploy_lambdas.deploy_targets(
            repo_root=self.root,
            config_path=self.config_path,
            deploy_all=True,
            runner=fake_runner,
        )

        self.assertEqual(
            deployed,
            [
                ("server/daily.py", "fn-daily-test", "lambda_function.py"),
                ("server/daily.py", "fn-daily-prod", "lambda_function.py"),
                ("server/check_token.py", "fn-check-token", "check_token.py"),
            ],
        )
        self.assertEqual(zip_contents["fn-daily-prod"], ["lambda_function.py"])
        self.assertEqual(zip_contents["fn-check-token"], ["check_token.py"])
        wait_calls = [c for c in calls if c[:2] == ["lambda", "wait"]]
        self.assertEqual(len(wait_calls), 3)

    def test_rejects_placeholder_unless_allowed(self) -> None:
        self.config_path.write_text(
            json.dumps(
                {
                    "region": "us-east-2",
                    "functions": {
                        "server/daily.py": ["REPLACE_WITH_DAILY_FUNCTION_NAME"],
                    },
                }
            ),
            encoding="utf-8",
        )

        with self.assertRaises(ValueError):
            deploy_lambdas.deploy_targets(
                repo_root=self.root,
                config_path=self.config_path,
                deploy_all=True,
                dry_run=True,
                allow_placeholders=False,
            )

        dry = deploy_lambdas.deploy_targets(
            repo_root=self.root,
            config_path=self.config_path,
            deploy_all=True,
            dry_run=True,
            allow_placeholders=True,
        )
        self.assertEqual(len(dry), 1)

    def test_bulk_run_skips_partial_placeholders_when_one_is_configured(self) -> None:
        self.config_path.write_text(
            json.dumps(
                {
                    "region": "us-east-2",
                    "functions": {
                        "server/daily.py": ["fn-daily-prod"],
                        "server/check_token.py": ["REPLACE_WITH_CHECK_TOKEN_FUNCTION_NAME"],
                    },
                }
            ),
            encoding="utf-8",
        )

        deployed = deploy_lambdas.deploy_targets(
            repo_root=self.root,
            config_path=self.config_path,
            changed_files=["server/lambdas.json"],
            dry_run=True,
            allow_placeholders=False,
        )
        self.assertEqual(deployed, [("server/daily.py", "fn-daily-prod", "lambda_function.py")])

        with self.assertRaises(ValueError):
            deploy_lambdas.deploy_targets(
                repo_root=self.root,
                config_path=self.config_path,
                changed_files=["server/check_token.py"],
                dry_run=True,
                allow_placeholders=False,
            )


if __name__ == "__main__":
    unittest.main()
