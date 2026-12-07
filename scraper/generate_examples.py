#!/usr/bin/env python3
"""Generate redacted example sentences (scraper/examples.json) from WordNet.

Redacts exact matches, WordNet-lemmatized inflections/irregular forms
(e.g. go -> went, child -> children, measure -> measures), and derived suffix forms.
"""

import json
import pathlib
import re
from nltk.corpus import wordnet as wn

REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
DEFINITIONS_PATH = REPO_ROOT / "scraper" / "all_definitions.json"
OUTPUT_PATH = REPO_ROOT / "scraper" / "examples.json"

WN_POS_LIST = (wn.VERB, wn.NOUN, wn.ADJ, wn.ADV)
MAX_EXAMPLES_PER_WORD = 2

# Common English derivational/inflectional suffixes for fallback matching.
SUFFIXES = (
    "ing", "ers", "er", "ed", "es", "s", "ly", "ment", "ments", "ness",
    "ful", "less", "able", "ible", "al", "ial", "ous", "eous", "ious",
    "ize", "ise", "ized", "ised", "izing", "ising", "ify", "tion", "tions",
    "ation", "ations", "ive", "ic", "y", "ty", "ity", "ant", "ent",
    "ism", "ist", "ists", "ship", "ate", "ated", "ating", "est",
)

# Irregular forms that are their own headwords in WordNet (so morphy doesn't collapse them).
IRREGULAR_FORMS: dict[str, set[str]] = {
    "good": {"better", "best"},
    "bad": {"worse", "worst"},
    "well": {"better", "best"},
    "far": {"farther", "farthest", "further", "furthest"},
    "little": {"less", "least", "lesser"},
    "much": {"more", "most"},
    "many": {"more", "most"},
    "be": {"am", "is", "are", "was", "were", "been", "being"},
    "have": {"has", "had", "having"},
    "do": {"does", "did", "done", "doing"},
    "go": {"goes", "went", "gone", "going"},
    "see": {"sees", "saw", "seen", "seeing"},
    "take": {"takes", "took", "taken", "taking"},
    "give": {"gives", "gave", "given", "giving"},
    "make": {"makes", "made", "making"},
    "come": {"comes", "came", "coming"},
    "know": {"knows", "knew", "known", "knowing"},
    "think": {"thinks", "thought", "thinking"},
    "find": {"finds", "found", "finding"},
    "tell": {"tells", "told", "telling"},
    "feel": {"feels", "felt", "feeling"},
    "leave": {"leaves", "left", "leaving"},
    "bring": {"brings", "brought", "bringing"},
    "begin": {"begins", "began", "begun", "beginning"},
    "keep": {"keeps", "kept", "keeping"},
    "hold": {"holds", "held", "holding"},
    "write": {"writes", "wrote", "written", "writing"},
    "stand": {"stands", "stood", "standing"},
    "hear": {"hears", "heard", "hearing"},
    "run": {"runs", "ran", "running"},
    "move": {"moves", "moved", "moving"},
    "grow": {"grows", "grew", "grown", "growing"},
    "draw": {"draws", "drew", "drawn", "drawing"},
    "break": {"breaks", "broke", "broken", "breaking"},
    "fall": {"falls", "fell", "fallen", "falling"},
    "speak": {"speaks", "spoke", "spoken", "speaking"},
    "strike": {"strikes", "struck", "stricken", "striking"},
    "drive": {"drives", "drove", "driven", "driving"},
    "bear": {"bears", "bore", "borne", "born", "bearing"},
    "rise": {"rises", "rose", "risen", "rising"},
    "throw": {"throws", "threw", "thrown", "throwing"},
    "catch": {"catches", "caught", "catching"},
    "teach": {"teaches", "taught", "teaching"},
    "fight": {"fights", "fought", "fighting"},
    "lead": {"leads", "led", "leading"},
    "bind": {"binds", "bound", "binding"},
    "choose": {"chooses", "chose", "chosen", "choosing"},
    "wear": {"wears", "wore", "worn", "wearing"},
    "child": {"children"},
    "foot": {"feet"},
    "tooth": {"teeth"},
    "mouse": {"mice"},
    "goose": {"geese"},
    "woman": {"women"},
    "man": {"men"},
}

TOKEN_RE = re.compile(r"[A-Za-z]+(?:-[A-Za-z]+)*(?:'[A-Za-z]+)?")


def _build_target_roots(word: str) -> set[str]:
    lower = word.lower()
    roots = {lower}
    if len(lower) > 3 and lower.endswith("e"):
        roots.add(lower[:-1])
    if len(lower) > 3 and lower.endswith("y"):
        roots.add(lower[:-1] + "i")
    for pos in WN_POS_LIST:
        morphed = wn.morphy(lower, pos)
        if morphed:
            roots.add(morphed.lower())
    return roots


def _single_part_matches(part: str, target_lower: str, target_roots: set[str]) -> bool:
    clean = part.lower()
    if not clean:
        return False

    if clean == target_lower or clean in IRREGULAR_FORMS.get(target_lower, ()):
        return True

    # Irregular & regular inflection check via WordNet lemmatizer (e.g. went -> go, mice -> mouse).
    for pos in WN_POS_LIST:
        lemma = wn.morphy(clean, pos)
        if lemma and (lemma.lower() == target_lower or lemma.lower() in target_roots):
            return True

    # Suffix stripping (handles derivations like measure -> measurement, natural -> naturally).
    for suffix in SUFFIXES:
        if clean.endswith(suffix) and len(clean) > len(suffix) + 1:
            stem = clean[:-len(suffix)]
            if stem == target_lower or stem in target_roots:
                return True
            # Handle doubled final consonant (e.g. running -> run, stopped -> stop).
            if len(stem) >= 3 and stem[-1] == stem[-2] and stem[:-1] in target_roots:
                return True

    # Prefix/compound match for longer words (e.g. water -> waterproof, species -> subspecies).
    if len(target_lower) >= 5 and target_lower in clean:
        return True

    return False


def redact_example(word: str, sentence: str) -> tuple[str, bool]:
    """Replace all occurrences/inflections/irregular forms of `word` with `<REDACTED>`."""
    target_lower = word.lower()
    target_roots = _build_target_roots(word)
    redacted_any = False

    def replace_token(match: re.Match[str]) -> str:
        nonlocal redacted_any
        token = match.group(0)

        # Preserve possessive/contraction tail like 's.
        possessive = ""
        core = token
        if "'" in token:
            core, tail = token.split("'", 1)
            possessive = "'" + tail

        # For hyphenated compounds (e.g. self-interest), split first unless target is hyphenated.
        if "-" in core and "-" not in target_lower:
            parts = core.split("-")
            changed = False
            new_parts = []
            for p in parts:
                if _single_part_matches(p, target_lower, target_roots):
                    new_parts.append("<REDACTED>")
                    changed = True
                else:
                    new_parts.append(p)
            if changed:
                redacted_any = True
                return "-".join(new_parts) + possessive
            return token

        if _single_part_matches(core, target_lower, target_roots):
            redacted_any = True
            return "<REDACTED>" + possessive

        return token

    redacted = TOKEN_RE.sub(replace_token, sentence)
    return redacted, redacted_any


def pick_examples_for_word(word: str) -> list[str]:
    lower = word.lower()
    candidates: list[str] = []
    seen: set[str] = set()

    for syn in wn.synsets(lower):
        # Prefer synsets where the exact word is a lemma.
        is_exact = any(l.name().lower() == lower for l in syn.lemmas())
        if not is_exact:
            continue
        for ex in syn.examples():
            cleaned = ex.strip()
            if not cleaned:
                continue
            redacted, matched = redact_example(word, cleaned)
            if not matched:
                continue
            norm = redacted.lower()
            if norm in seen:
                continue
            seen.add(norm)
            candidates.append(redacted)

    # Prefer natural medium-length sentences (25-110 chars) over tiny 2-word fragments.
    def score(text: str) -> tuple[int, int]:
        n = len(text)
        ideal = 0 if 25 <= n <= 110 else (1 if 15 <= n <= 140 else 2)
        return (ideal, abs(n - 55))

    candidates.sort(key=score)
    return candidates[:MAX_EXAMPLES_PER_WORD]


def main() -> None:
    definitions = json.loads(DEFINITIONS_PATH.read_text(encoding="utf-8"))
    examples_map: dict[str, list[str]] = {}
    covered = 0

    for word in definitions:
        exs = pick_examples_for_word(word)
        if exs:
            examples_map[word] = exs
            covered += 1

    OUTPUT_PATH.write_text(
        json.dumps(examples_map, separators=(",", ":")),
        encoding="utf-8",
    )
    print(
        f"Wrote examples for {covered}/{len(definitions)} words "
        f"({covered / len(definitions) * 100:.1f}%) to {OUTPUT_PATH} "
        f"({OUTPUT_PATH.stat().st_size:,} bytes)"
    )


if __name__ == "__main__":
    main()
