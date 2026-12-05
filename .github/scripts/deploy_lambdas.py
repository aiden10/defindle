#!/usr/bin/env python3
"""Package and deploy changed AWS Lambda Python files defined in server/lambdas.json."""

from __future__ import annotations

import argparse
import json
import pathlib
import subprocess
import sys
import tempfile
import zipfile
from typing import Any, Callable

PLACEHOLDER_PREFIX = "REPLACE_WITH_"
INFRA_TRIGGER_FILES = {
    "server/lambdas.json",
    ".github/workflows/deploy-lambdas.yml",
    ".github/scripts/deploy_lambdas.py",
}

CommandRunner = Callable[[list[str]], str]


def run_aws_cli(args: list[str]) -> str:
    """Execute an AWS CLI command and return stripped stdout."""
    completed = subprocess.run(
        ["aws", *args],
        check=True,
        capture_output=True,
        text=True,
    )
    return completed.stdout.strip()


def normalize_path(path: str) -> str:
    """Normalize repository-relative paths to POSIX forward slashes."""
    return pathlib.PurePosixPath(path.replace("\\", "/")).as_posix().lstrip("./")


def load_config(config_path: pathlib.Path) -> tuple[str, dict[str, list[str]]]:
    """Load and validate region and source-to-Lambda-function mappings."""
    raw: Any = json.loads(config_path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise ValueError("Config root must be a JSON object")

    region = raw.get("region")
    if not isinstance(region, str) or not region.strip():
        raise ValueError("Config 'region' must be a non-empty string")

    raw_functions = raw.get("functions")
    if not isinstance(raw_functions, dict) or not raw_functions:
        raise ValueError("Config 'functions' must be a non-empty object")

    normalized: dict[str, list[str]] = {}
    for source_path, targets in raw_functions.items():
        if not isinstance(source_path, str) or not source_path.strip():
            raise ValueError("Source path keys in 'functions' must be non-empty strings")

        if isinstance(targets, str):
            target_list = [targets]
        elif isinstance(targets, list) and all(isinstance(t, str) for t in targets):
            target_list = targets
        else:
            raise ValueError(
                f"Targets for '{source_path}' must be a function name string or list of strings"
            )

        if not target_list:
            raise ValueError(f"Targets list for '{source_path}' cannot be empty")

        normalized[normalize_path(source_path)] = [t.strip() for t in target_list]

    return region.strip(), normalized


def select_sources_to_deploy(
    functions: dict[str, list[str]],
    changed_files: list[str] | None,
    deploy_all: bool,
) -> list[str]:
    """Select which configured Lambda source files should be deployed."""
    if deploy_all or changed_files is None:
        return list(functions.keys())

    normalized_changed = {normalize_path(f) for f in changed_files if f.strip()}
    if normalized_changed & INFRA_TRIGGER_FILES:
        return list(functions.keys())

    return [src for src in functions if src in normalized_changed]


def archive_filename_from_handler(handler: str) -> str:
    """Convert an AWS Lambda Handler string (e.g. 'lambda_function.lambda_handler') to zip path."""
    cleaned = handler.strip()
    if "." not in cleaned:
        raise ValueError(f"Unexpected Lambda handler format: '{handler}'")

    module_path, _func_name = cleaned.rsplit(".", 1)
    if not module_path or ".." in module_path.split(".") or module_path.startswith("/"):
        raise ValueError(f"Invalid Lambda handler module path: '{handler}'")

    return "/".join(module_path.split(".")) + ".py"


def build_zip_package(
    source_file: pathlib.Path,
    archive_filename: str,
    zip_path: pathlib.Path,
) -> pathlib.Path:
    """Create a deployment zip archive containing `source_file` stored at `archive_filename`."""
    if not source_file.is_file():
        raise FileNotFoundError(f"Lambda source file not found: {source_file}")

    info = zipfile.ZipInfo(archive_filename)
    info.date_time = (2020, 1, 1, 0, 0, 0)
    info.external_attr = 0o644 << 16

    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr(info, source_file.read_bytes())

    return zip_path


def deploy_targets(
    repo_root: pathlib.Path,
    config_path: pathlib.Path,
    changed_files: list[str] | None = None,
    deploy_all: bool = False,
    dry_run: bool = False,
    allow_placeholders: bool = False,
    runner: CommandRunner = run_aws_cli,
) -> list[tuple[str, str, str]]:
    """Package and deploy selected Lambda functions. Returns (source, function_name, archive_name)."""
    region, functions = load_config(config_path)
    selected_sources = select_sources_to_deploy(functions, changed_files, deploy_all)

    if not selected_sources:
        print("No mapped Lambda source files changed; skipping deployment.")
        return []

    deployed: list[tuple[str, str, str]] = []
    skipped_placeholders: list[tuple[str, str]] = []
    explicit_sources = (
        {normalize_path(f) for f in changed_files} if changed_files is not None else set()
    )
    is_bulk_run = deploy_all or changed_files is None or bool(explicit_sources & INFRA_TRIGGER_FILES)

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = pathlib.Path(tmpdir)

        for source_rel in selected_sources:
            source_file = repo_root / source_rel
            if not source_file.is_file():
                raise FileNotFoundError(f"Configured source file does not exist: {source_rel}")

            for idx, function_name in enumerate(functions[source_rel]):
                is_placeholder = not function_name or function_name.startswith(PLACEHOLDER_PREFIX)
                if is_placeholder and not allow_placeholders:
                    if is_bulk_run and source_rel not in explicit_sources:
                        print(
                            f"::warning::Skipping unconfigured target '{function_name}' "
                            f"for '{source_rel}' in {config_path}."
                        )
                        skipped_placeholders.append((source_rel, function_name))
                        continue
                    raise ValueError(
                        f"Placeholder function name '{function_name}' for '{source_rel}' in "
                        f"{config_path}. Replace it with your actual AWS Lambda function name."
                    )

                if dry_run:
                    archive_name = "lambda_function.py"
                else:
                    handler = runner(
                        [
                            "lambda",
                            "get-function-configuration",
                            "--region",
                            region,
                            "--function-name",
                            function_name,
                            "--query",
                            "Handler",
                            "--output",
                            "text",
                        ]
                    )
                    archive_name = archive_filename_from_handler(handler)

                zip_path = tmp_path / f"{source_file.stem}-{idx}.zip"
                build_zip_package(source_file, archive_name, zip_path)

                if dry_run:
                    print(
                        f"[dry-run] {source_rel} -> {function_name} ({region}) "
                        f"packaged as {archive_name}"
                    )
                else:
                    print(f"Deploying {source_rel} -> {function_name} ({region}) as {archive_name}...")
                    runner(
                        [
                            "lambda",
                            "update-function-code",
                            "--region",
                            region,
                            "--function-name",
                            function_name,
                            "--zip-file",
                            f"fileb://{zip_path}",
                        ]
                    )
                    runner(
                        [
                            "lambda",
                            "wait",
                            "function-updated",
                            "--region",
                            region,
                            "--function-name",
                            function_name,
                        ]
                    )
                    print(f"Deployed {function_name} successfully.")

                deployed.append((source_rel, function_name, archive_name))

    if not deployed and skipped_placeholders:
        raise ValueError(
            f"All selected Lambda targets in {config_path} are still placeholders. "
            "Configure at least one AWS Lambda function name before deploying."
        )

    return deployed


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Deploy AWS Lambda functions from server/.")
    parser.add_argument(
        "--config",
        default="server/lambdas.json",
        help="Path to Lambda mapping JSON file (default: server/lambdas.json)",
    )
    parser.add_argument(
        "--changed-files",
        nargs="*",
        default=None,
        help="List of changed repository-relative file paths",
    )
    parser.add_argument(
        "--deploy-all",
        action="store_true",
        help="Deploy all configured functions regardless of changed files",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate config and package zip archives without calling AWS",
    )
    parser.add_argument(
        "--allow-placeholders",
        action="store_true",
        help="Allow REPLACE_WITH_* placeholder function names (useful for CI dry-run validation)",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    repo_root = pathlib.Path.cwd()
    config_path = (repo_root / args.config).resolve()

    try:
        deploy_targets(
            repo_root=repo_root,
            config_path=config_path,
            changed_files=args.changed_files,
            deploy_all=args.deploy_all,
            dry_run=args.dry_run,
            allow_placeholders=args.allow_placeholders,
        )
    except (ValueError, FileNotFoundError, subprocess.CalledProcessError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        if isinstance(exc, subprocess.CalledProcessError) and exc.stderr:
            print(exc.stderr, file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
