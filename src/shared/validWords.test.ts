import { isValidGuessWord, matchesDictionary } from './validWords';

describe('validWords', () => {
    it('accepts exact words and common English inflections', () => {
        const dict = new Set(['measure', 'run', 'try', 'quick', 'happy', 'species']);
        expect(matchesDictionary('measure', dict)).toBe(true);
        expect(matchesDictionary('measures', dict)).toBe(true);
        expect(matchesDictionary('measured', dict)).toBe(true);
        expect(matchesDictionary('measuring', dict)).toBe(true);
        expect(matchesDictionary('running', dict)).toBe(true);
        expect(matchesDictionary('tried', dict)).toBe(true);
        expect(matchesDictionary('tries', dict)).toBe(true);
        expect(matchesDictionary('quickly', dict)).toBe(true);
        expect(matchesDictionary('happily', dict)).toBe(true);
    });

    it('rejects non-words, gibberish, and fake 2-letter inflections', () => {
        const dict = new Set(['measure', 'species', 'in', 'at']);
        expect(matchesDictionary('asdfgh', dict)).toBe(false);
        expect(matchesDictionary('1234', dict)).toBe(false);
        expect(matchesDictionary('', dict)).toBe(false);
        expect(matchesDictionary('ined', dict)).toBe(false);
        expect(matchesDictionary('ating', dict)).toBe(false);
        expect(matchesDictionary('ins', dict)).toBe(false);
    });

    it('always accepts the target word itself', () => {
        expect(isValidGuessWord('species')).toBe(true);
        expect(isValidGuessWord('quixotic', 'quixotic')).toBe(true);
    });
});
