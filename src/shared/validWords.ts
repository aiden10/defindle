import wordKeys from '../resources/words_keys.json';
import customGameKeys from '../resources/custom_game_keys.json';

const baseWordSet = new Set<string>([
    ...Object.keys(wordKeys).map((w) => w.toLowerCase()),
    ...Object.keys(customGameKeys).map((w) => w.toLowerCase())
]);

let expandedWordSet: Set<string> | null = null;
let loadPromise: Promise<void> | null = null;

/**
 * Lazily loads the 82k+ WordNet English word list from public/valid_words.txt.
 */
export function loadValidWords(): Promise<void> {
    if (expandedWordSet) return Promise.resolve();
    if (loadPromise) return loadPromise;

    loadPromise = fetch(`${process.env.PUBLIC_URL || ''}/valid_words.txt`)
        .then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.text();
        })
        .then((text) => {
            if (text.trimStart().startsWith('<')) {
                throw new Error('Unexpected HTML response for valid_words.txt');
            }
            const nextSet = new Set<string>(baseWordSet);
            for (const line of text.split(/\r?\n/)) {
                const w = line.trim().toLowerCase();
                if (w) nextSet.add(w);
            }
            expandedWordSet = nextSet;
        })
        .catch(() => {
            // Fall back to baseWordSet if the static dictionary fails to load.
        });

    return loadPromise;
}

/**
 * Checks whether `word` or a regular English inflection of a lemma in `dict` is valid.
 */
export function matchesDictionary(word: string, dict: Set<string>): boolean {
    const lower = word.trim().toLowerCase();
    if (!lower || !/^[a-z]+(?:-[a-z]+)*$/.test(lower)) return false;
    if (dict.has(lower)) return true;

    const candidates: string[] = [];

    if (lower.endsWith('ies') && lower.length > 4) {
        candidates.push(lower.slice(0, -3) + 'y');
    }
    if (lower.endsWith('es') && lower.length > 4) {
        candidates.push(lower.slice(0, -2), lower.slice(0, -1));
    }
    if (lower.endsWith('s') && lower.length > 3) {
        candidates.push(lower.slice(0, -1));
    }
    if (lower.endsWith('ied') && lower.length > 4) {
        candidates.push(lower.slice(0, -3) + 'y');
    }
    if (lower.endsWith('ed') && lower.length > 4) {
        const stem = lower.slice(0, -2);
        candidates.push(stem, stem + 'e');
        if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
            candidates.push(stem.slice(0, -1));
        }
    }
    if (lower.endsWith('ing') && lower.length > 5) {
        const stem = lower.slice(0, -3);
        candidates.push(stem, stem + 'e');
        if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
            candidates.push(stem.slice(0, -1));
        }
    }
    if (lower.endsWith('ly') && lower.length > 4) {
        const stem = lower.slice(0, -2);
        candidates.push(stem);
        if (stem.endsWith('i')) candidates.push(stem.slice(0, -1) + 'y');
    }
    if (lower.endsWith('er') && lower.length > 4) {
        const stem = lower.slice(0, -2);
        candidates.push(stem, stem + 'e');
        if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
            candidates.push(stem.slice(0, -1));
        }
    }
    if (lower.endsWith('est') && lower.length > 5) {
        const stem = lower.slice(0, -3);
        candidates.push(stem, stem + 'e');
        if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
            candidates.push(stem.slice(0, -1));
        }
    }

    return candidates.some((c) => c.length >= 3 && dict.has(c));
}

export function isValidGuessWord(guess: string, targetWord?: string): boolean {
    const lower = guess.trim().toLowerCase();
    if (!lower) return false;
    if (targetWord && lower === targetWord.trim().toLowerCase()) return true;
    const dict = expandedWordSet || baseWordSet;
    return matchesDictionary(lower, dict);
}
