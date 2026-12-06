import wordPosData from '../resources/word_pos.json';

export interface PartOfSpeechEntry {
    short: string;
    full: string;
    prefix: string;
    rest: string;
}

const POS_ENTRIES: Record<string, PartOfSpeechEntry> = {
    n: { short: 'n.', full: 'noun', prefix: 'n', rest: 'oun' },
    v: { short: 'v.', full: 'verb', prefix: 'v', rest: 'erb' },
    a: { short: 'adj.', full: 'adjective', prefix: 'adj', rest: 'ective' },
    r: { short: 'adv.', full: 'adverb', prefix: 'adv', rest: 'erb' },
    p: { short: 'prep.', full: 'preposition', prefix: 'prep', rest: 'osition' },
    c: { short: 'conj.', full: 'conjunction', prefix: 'conj', rest: 'unction' },
    pr: { short: 'pron.', full: 'pronoun', prefix: 'pron', rest: 'oun' }
};

const posLookup = wordPosData as Record<string, string[]>;

export interface TextSegment {
    text: string;
    redacted: boolean;
}

const REDACTED_PATTERN = /(<REDACTED>)/gi;

/**
 * Splits a definition string into plain and `<REDACTED>` segments for styled rendering.
 */
export function splitRedactedText(text: string): TextSegment[] {
    if (!text) return [];
    return text
        .split(REDACTED_PATTERN)
        .filter((part) => part.length > 0)
        .map((part) => ({
            text: part,
            redacted: part.toUpperCase() === '<REDACTED>'
        }));
}

export function getMerriamWebsterUrl(word: string): string {
    return `https://www.merriam-webster.com/dictionary/${encodeURIComponent(word.trim().toLowerCase())}`;
}

/**
 * Returns dictionary shorthand + full part-of-speech entries (most common first).
 */
export function getWordPartOfSpeechEntries(word: string): PartOfSpeechEntry[] {
    if (!word) return [];
    const codes = posLookup[word.toLowerCase()];
    if (!codes) return [];
    return codes
        .map((code) => POS_ENTRIES[code])
        .filter((entry): entry is PartOfSpeechEntry => Boolean(entry));
}

/**
 * Returns the parts of speech (most common first) for a playable word.
 */
export function getWordPartsOfSpeech(word: string): string[] {
    return getWordPartOfSpeechEntries(word).map((entry) => entry.full);
}
