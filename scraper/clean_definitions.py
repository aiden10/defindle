#!/usr/bin/env python3
"""Clean compound/substring word leaks in scraper/all_definitions.json and drop empty redacted clues."""

import json
import pathlib
import re

REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
DEFINITIONS_PATH = REPO_ROOT / "scraper" / "all_definitions.json"

TOKEN_RE = re.compile(r"[A-Za-z]+(?:-[A-Za-z]+)*(?:'[A-Za-z]+)?")


def censor_compound_leaks(word: str, definition: str) -> str:
    target = word.lower()
    if len(target) < 4:
        return definition

    def replace_token(match: re.Match[str]) -> str:
        token = match.group(0)
        if token.upper() == "REDACTED":
            return token

        possessive = ""
        core = token
        if "'" in token:
            core, tail = token.split("'", 1)
            possessive = "'" + tail

        if "-" in core and "-" not in target:
            parts = core.split("-")
            changed = False
            new_parts = []
            for p in parts:
                if target in p.lower():
                    new_parts.append("<REDACTED>")
                    changed = True
                else:
                    new_parts.append(p)
            if changed:
                return "-".join(new_parts) + possessive
            return token

        if target in core.lower():
            return "<REDACTED>" + possessive

        return token

    return TOKEN_RE.sub(replace_token, definition)


def is_useless_redacted_clue(definition: str) -> bool:
    """Return True if a definition has no meaningful words left besides <REDACTED>."""
    stripped = re.sub(r"<REDACTED>", "", definition, flags=re.IGNORECASE)
    remaining_words = re.findall(r"[A-Za-z]{2,}", stripped)
    return len(remaining_words) == 0


def main() -> None:
    definitions: dict[str, list[str]] = json.loads(DEFINITIONS_PATH.read_text(encoding="utf-8"))
    cleaned: dict[str, list[str]] = {}
    leaks_fixed = 0
    clues_dropped = 0

    for word, def_list in definitions.items():
        new_list: list[str] = []
        for d in def_list:
            updated = censor_compound_leaks(word, d)
            if updated != d:
                leaks_fixed += 1
            if is_useless_redacted_clue(updated):
                clues_dropped += 1
                continue
            new_list.append(updated)

        # Keep at least one definition even in an extreme edge case.
        cleaned[word] = new_list if new_list else [censor_compound_leaks(word, d) for d in def_list]

    assert list(cleaned.keys()) == list(definitions.keys()), "Key order must remain identical!"
    DEFINITIONS_PATH.write_text(json.dumps(cleaned), encoding="utf-8")
    print(f"Cleaned {len(cleaned)} words: {leaks_fixed} compound leaks redacted, {clues_dropped} pure-redacted clues dropped.")
    print("meal ->", cleaned.get("meal"))


if __name__ == "__main__":
    main()
