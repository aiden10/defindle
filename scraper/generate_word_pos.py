#!/usr/bin/env python3
"""Generate src/resources/word_pos.json from scraper/all_definitions.json using WordNet + closed-class tags."""

import json
import pathlib
from collections import Counter
from nltk.corpus import wordnet as wn

REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
DEFINITIONS_PATH = REPO_ROOT / "scraper" / "all_definitions.json"
OUTPUT_PATH = REPO_ROOT / "src" / "resources" / "word_pos.json"

WN_POS_TO_CODE = {
    "n": "n",  # noun
    "v": "v",  # verb
    "a": "a",  # adjective
    "s": "a",  # adjective satellite
    "r": "r",  # adverb
}

# Closed-class words and compounds missing or under-tagged in WordNet.
# Codes: n=noun, v=verb, a=adjective, r=adverb, p=preposition, c=conjunction, pr=pronoun
EXTRA_POS = {
    "about": ["p", "r"],
    "above": ["p", "r"],
    "across": ["p", "r"],
    "after": ["p", "c", "r"],
    "against": ["p"],
    "along": ["p", "r"],
    "around": ["p", "r"],
    "before": ["p", "c", "r"],
    "behind": ["p", "r"],
    "below": ["p", "r"],
    "beneath": ["p", "r"],
    "between": ["p", "r"],
    "beyond": ["p", "r"],
    "but": ["c", "p"],
    "down": ["r", "p"],
    "else": ["r", "a"],
    "except": ["p", "c", "v"],
    "for": ["p", "c"],
    "fresh-water": ["a"],
    "himself": ["pr"],
    "in": ["p", "r"],
    "inside": ["p", "n", "a", "r"],
    "near": ["p", "a", "r"],
    "nothing": ["pr", "n"],
    "on": ["p", "r"],
    "out": ["r", "p"],
    "outside": ["p", "n", "a", "r"],
    "over": ["p", "r"],
    "past": ["p", "n", "a", "r"],
    "since": ["p", "c", "r"],
    "something": ["pr"],
    "that": ["pr", "c", "r"],
    "this": ["pr", "a"],
    "through": ["p", "r", "a"],
    "to": ["p", "r"],
    "toward": ["p"],
    "towards": ["p"],
    "under": ["p", "r"],
    "what": ["pr", "a"],
    "when": ["r", "c"],
    "while": ["c", "n", "v"],
    "whose": ["pr", "a"],
    "with": ["p"],
    "within": ["p", "r"],
    "without": ["p", "r"],
}


def get_pos_codes(word: str) -> list[str]:
    lower = word.lower()
    synsets = wn.synsets(lower)

    exact_counts: Counter[str] = Counter()
    all_counts: Counter[str] = Counter()

    for syn in synsets:
        code = WN_POS_TO_CODE.get(syn.pos())
        if not code:
            continue
        all_counts[code] += 1
        if any(lemma.name().lower() == lower for lemma in syn.lemmas()):
            exact_counts[code] += 1

    counts = exact_counts if exact_counts else all_counts
    ordered = [code for code, _ in counts.most_common()]

    extras = EXTRA_POS.get(lower, [])
    if extras:
        # Put curated primary closed-class tags first, preserving remaining WordNet tags.
        merged: list[str] = []
        for code in extras + ordered:
            if code not in merged:
                merged.append(code)
        ordered = merged

    return ordered


def main() -> None:
    definitions = json.loads(DEFINITIONS_PATH.read_text(encoding="utf-8"))
    pos_data: dict[str, list[str]] = {}
    missing: list[str] = []

    for word in definitions:
        codes = get_pos_codes(word)
        if not codes:
            missing.append(word)
        pos_data[word] = codes

    if missing:
        raise RuntimeError(f"Missing POS tags for {len(missing)} words: {missing[:20]}")

    OUTPUT_PATH.write_text(
        json.dumps(pos_data, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"Wrote {len(pos_data)} entries to {OUTPUT_PATH} ({OUTPUT_PATH.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
