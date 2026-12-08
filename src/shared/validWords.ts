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

const IRREGULAR_GROUPS: string[][] = [
    ['go', 'goes', 'went', 'gone', 'going'],
    ['good', 'better', 'best'],
    ['bad', 'worse', 'worst'],
    ['far', 'farther', 'farthest', 'further', 'furthest'],
    ['take', 'takes', 'took', 'taken', 'taking'],
    ['give', 'gives', 'gave', 'given', 'giving'],
    ['make', 'makes', 'made', 'making'],
    ['come', 'comes', 'came', 'coming'],
    ['see', 'sees', 'saw', 'seen', 'seeing'],
    ['know', 'knows', 'knew', 'known', 'knowing'],
    ['think', 'thinks', 'thought', 'thinking'],
    ['find', 'finds', 'found', 'finding'],
    ['tell', 'tells', 'told', 'telling'],
    ['feel', 'feels', 'felt', 'feeling'],
    ['leave', 'leaves', 'left', 'leaving'],
    ['bring', 'brings', 'brought', 'bringing'],
    ['begin', 'begins', 'began', 'begun', 'beginning'],
    ['keep', 'keeps', 'kept', 'keeping'],
    ['hold', 'holds', 'held', 'holding'],
    ['write', 'writes', 'wrote', 'written', 'writing'],
    ['stand', 'stands', 'stood', 'standing'],
    ['hear', 'hears', 'heard', 'hearing'],
    ['run', 'runs', 'ran', 'running'],
    ['grow', 'grows', 'grew', 'grown', 'growing'],
    ['draw', 'draws', 'drew', 'drawn', 'drawing'],
    ['break', 'breaks', 'broke', 'broken', 'breaking'],
    ['fall', 'falls', 'fell', 'fallen', 'falling'],
    ['speak', 'speaks', 'spoke', 'spoken', 'speaking'],
    ['strike', 'strikes', 'struck', 'stricken', 'striking'],
    ['drive', 'drives', 'drove', 'driven', 'driving'],
    ['bear', 'bears', 'bore', 'borne', 'born', 'bearing'],
    ['rise', 'rises', 'rose', 'risen', 'rising'],
    ['throw', 'throws', 'threw', 'thrown', 'throwing'],
    ['catch', 'catches', 'caught', 'catching'],
    ['teach', 'teaches', 'taught', 'teaching'],
    ['fight', 'fights', 'fought', 'fighting'],
    ['lead', 'leads', 'led', 'leading'],
    ['bind', 'binds', 'bound', 'binding'],
    ['choose', 'chooses', 'chose', 'chosen', 'choosing'],
    ['wear', 'wears', 'wore', 'worn', 'wearing'],
    ['child', 'children'],
    ['foot', 'feet'],
    ['tooth', 'teeth'],
    ['mouse', 'mice'],
    ['goose', 'geese'],
    ['woman', 'women'],
    ['man', 'men']
];

const IRREGULAR_CANONICAL = new Map<string, string>();
for (const group of IRREGULAR_GROUPS) {
    const canonical = group[0];
    for (const form of group) {
        IRREGULAR_CANONICAL.set(form, canonical);
    }
}

const MORPH_SUFFIXES = [
    'ations', 'ation', 'itions', 'ition', 'ments', 'ment', 'nesses', 'ness',
    'ities', 'ity', 'encies', 'ency', 'ancies', 'ancy', 'ences', 'ence',
    'ances', 'ance', 'ables', 'able', 'ibles', 'ible', 'ings', 'ing',
    'ions', 'ion', 'ives', 'ive', 'ists', 'ist', 'isms', 'ism',
    'ally', 'ily', 'ous', 'eous', 'ious', 'ful', 'less', 'ize', 'ise',
    'ized', 'ised', 'izing', 'ising', 'ent', 'ant', 'est', 'ers', 'er',
    'ies', 'ied', 'ed', 'es', 'al', 'ic', 'ly', 's'
];

function getInflectionalStems(word: string): Set<string> {
    const stems = new Set<string>([word]);
    if (word.endsWith('ies') && word.length > 4) stems.add(word.slice(0, -3) + 'y');
    if (word.endsWith('ied') && word.length > 4) stems.add(word.slice(0, -3) + 'y');
    if (word.endsWith('ves') && word.length > 4) {
        stems.add(word.slice(0, -3) + 'f');
        stems.add(word.slice(0, -3) + 'fe');
    }
    if (word.endsWith('es') && word.length > 3) {
        stems.add(word.slice(0, -2));
        stems.add(word.slice(0, -1));
    }
    if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3) {
        stems.add(word.slice(0, -1));
    }
    if (word.endsWith('ed') && word.length > 3) {
        const s = word.slice(0, -2);
        stems.add(s, );
        stems.add(s + 'e');
        if (s.length >= 3 && s[s.length - 1] === s[s.length - 2]) stems.add(s.slice(0, -1));
    }
    if (word.endsWith('ing') && word.length > 4) {
        const s = word.slice(0, -3);
        stems.add(s);
        stems.add(s + 'e');
        if (s.length >= 3 && s[s.length - 1] === s[s.length - 2]) stems.add(s.slice(0, -1));
    }
    return stems;
}

function getDerivationalStems(word: string): Set<string> {
    const stems = new Set<string>();
    const addStem = (s: string) => {
        if (s.length < 4) return;
        stems.add(s);
        if (s.endsWith('e') && s.length > 4) stems.add(s.slice(0, -1));
        if (s.endsWith('i') && s.length > 4) stems.add(s.slice(0, -1) + 'y');
        if (s.endsWith('y') && s.length > 4) stems.add(s.slice(0, -1) + 'i');
        if (s.endsWith('s') && s.length > 4) stems.add(s.slice(0, -1) + 'd');
    };

    addStem(word);
    for (const suffix of MORPH_SUFFIXES) {
        if (word.endsWith(suffix) && word.length - suffix.length >= 4) {
            const stem = word.slice(0, -suffix.length);
            addStem(stem);
            if (stem.length >= 4 && stem[stem.length - 1] === stem[stem.length - 2]) {
                addStem(stem.slice(0, -1));
            }
        }
    }
    return stems;
}

/**
 * Returns true if `guess` is an exact match, inflectional variant (e.g. meal/meals,
 * run/running, child/children), or close morphological family variant (e.g. impotent/impotence,
 * happy/happiness) of `target`. Never matches opposite-prefix words (e.g. impotent vs potent).
 */
export function isCloseEnoughMatch(guess: string, target: string): boolean {
    const g = guess.trim().toLowerCase();
    const t = target.trim().toLowerCase();
    if (!g || !t) return false;
    if (g === t) return true;

    const gCanon = IRREGULAR_CANONICAL.get(g);
    const tCanon = IRREGULAR_CANONICAL.get(t);
    if (gCanon && tCanon && gCanon === tCanon) return true;

    // Inflectional check (works for 3-letter words like run/running and meal/meals).
    const gInfl = getInflectionalStems(g);
    const tInfl = getInflectionalStems(t);
    for (const s of gInfl) {
        if (s.length >= 3 && tInfl.has(s)) return true;
    }

    // Derivational word-family check (requires >= 4-char shared root; prefixes are never stripped).
    const gDeriv = getDerivationalStems(g);
    const tDeriv = getDerivationalStems(t);
    for (const s of gDeriv) {
        if (tDeriv.has(s)) return true;
    }

    return false;
}
