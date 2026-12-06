import wordPosData from '../resources/word_pos.json';

const POS_LABELS: Record<string, string> = {
    n: 'noun',
    v: 'verb',
    a: 'adjective',
    r: 'adverb',
    p: 'preposition',
    c: 'conjunction',
    pr: 'pronoun'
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
 * Returns the parts of speech (most common first) for a playable word.
 */
export function getWordPartsOfSpeech(word: string): string[] {
    if (!word) return [];
    const codes = posLookup[word.toLowerCase()];
    if (!codes) return [];
    return codes
        .map((code) => POS_LABELS[code])
        .filter((label): label is string => Boolean(label));
}
