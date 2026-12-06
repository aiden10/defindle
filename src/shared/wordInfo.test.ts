import { getWordPartsOfSpeech } from './wordInfo';
import customGameKeys from '../resources/custom_game_keys.json';

describe('wordInfo', () => {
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
