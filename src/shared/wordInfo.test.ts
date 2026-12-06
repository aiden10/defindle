import { getMerriamWebsterUrl, getWordPartOfSpeechEntries, getWordPartsOfSpeech, splitRedactedText } from './wordInfo';
import customGameKeys from '../resources/custom_game_keys.json';

describe('wordInfo', () => {
    it('returns dictionary shorthand and full part-of-speech entries', () => {
        expect(getWordPartOfSpeechEntries('species')).toEqual([
            { short: 'n.', full: 'noun', prefix: 'n', rest: 'oun' }
        ]);
        expect(getWordPartOfSpeechEntries('fresh-water')).toEqual([
            { short: 'adj.', full: 'adjective', prefix: 'adj', rest: 'ective' }
        ]);
        expect(getWordPartOfSpeechEntries('without')[0]).toEqual({
            short: 'prep.',
            full: 'preposition',
            prefix: 'prep',
            rest: 'osition'
        });
    });
    it('splits redacted tokens cleanly while preserving surrounding text', () => {
        expect(splitRedactedText('no redactions here')).toEqual([
            { text: 'no redactions here', redacted: false }
        ]);
        expect(splitRedactedText('self-<REDACTED> and <REDACTED>')).toEqual([
            { text: 'self-', redacted: false },
            { text: '<REDACTED>', redacted: true },
            { text: ' and ', redacted: false },
            { text: '<REDACTED>', redacted: true }
        ]);
        expect(splitRedactedText('')).toEqual([]);
    });

    it('builds Merriam-Webster dictionary URLs', () => {
        expect(getMerriamWebsterUrl('Species')).toBe('https://www.merriam-webster.com/dictionary/species');
        expect(getMerriamWebsterUrl('fresh-water')).toBe('https://www.merriam-webster.com/dictionary/fresh-water');
    });
    it('returns expanded part-of-speech labels for known words', () => {
        expect(getWordPartsOfSpeech('species')).toEqual(['noun']);
        expect(getWordPartsOfSpeech('Species')).toEqual(['noun']);
        expect(getWordPartsOfSpeech('practice')).toContain('noun');
        expect(getWordPartsOfSpeech('practice')).toContain('verb');
    });

    it('covers closed-class and hyphenated words', () => {
        expect(getWordPartsOfSpeech('without')).toContain('preposition');
        expect(getWordPartsOfSpeech('between')).toContain('preposition');
        expect(getWordPartsOfSpeech('himself')).toContain('pronoun');
        expect(getWordPartsOfSpeech('fresh-water')).toEqual(['adjective']);
    });

    it('covers every playable word in custom_game_keys.json', () => {
        const missing = Object.keys(customGameKeys).filter(
            (word) => getWordPartsOfSpeech(word).length === 0
        );
        expect(missing).toEqual([]);
    });

    it('returns empty array for empty or unknown words', () => {
        expect(getWordPartsOfSpeech('')).toEqual([]);
        expect(getWordPartsOfSpeech('notarealwordxyz')).toEqual([]);
    });
});
