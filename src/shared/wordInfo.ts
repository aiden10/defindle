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
