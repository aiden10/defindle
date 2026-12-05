import { clearDailyGameState, loadDailyGameState, saveDailyGameState } from './dailyStorage';

describe('dailyStorage', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it('restores in-progress guesses on the same day without marking completed', () => {
        saveDailyGameState({
            word: 'species',
            guesses: ['natural', 'practice'],
            completed: false
        });

        expect(loadDailyGameState('species')).toEqual({
            word: 'species',
            guesses: ['natural', 'practice'],
            completed: false
        });
    });

    it('clears stale in-progress guesses when the daily word changes', () => {
        saveDailyGameState({
            word: 'species',
            guesses: ['natural', 'practice'],
            completed: false
        });

        expect(loadDailyGameState('measure')).toBeNull();
        expect(localStorage.getItem('dailyGameState')).toBeNull();
    });

    it('clears completed state from a previous day when the daily word changes', () => {
        saveDailyGameState({
            word: 'species',
            guesses: ['species'],
            completed: true
        });

        expect(loadDailyGameState('measure')).toBeNull();
        expect(localStorage.getItem('dailyGameState')).toBeNull();
    });

    it('does not downgrade a completed daily record during a same-day replay', () => {
        saveDailyGameState({
            word: 'species',
            guesses: ['natural', 'species'],
            completed: true
        });

        saveDailyGameState({
            word: 'species',
            guesses: ['order'],
            completed: false
        });

        expect(loadDailyGameState('species')).toEqual({
            word: 'species',
            guesses: ['natural', 'species'],
            completed: true
        });
    });

    it('drops orphaned legacy guessesToday from an unfinished previous day', () => {
        localStorage.setItem('guessesToday', JSON.stringify(['oldguess1', 'oldguess2']));

        expect(loadDailyGameState('measure')).toBeNull();
        expect(localStorage.getItem('guessesToday')).toBeNull();
    });

    it('migrates legacy completed daily state when legacy word matches today', () => {
        localStorage.setItem('word', 'species');
        localStorage.setItem('guessesToday', JSON.stringify(['natural', 'species']));

        expect(loadDailyGameState('species')).toEqual({
            word: 'species',
            guesses: ['natural', 'species'],
            completed: true
        });
        expect(localStorage.getItem('word')).toBeNull();
        expect(localStorage.getItem('guessesToday')).toBeNull();
        expect(localStorage.getItem('dailyGameState')).not.toBeNull();
    });

    it('clears corrupted JSON gracefully', () => {
        localStorage.setItem('dailyGameState', '{not-valid-json');

        expect(loadDailyGameState('species')).toBeNull();
        expect(localStorage.getItem('dailyGameState')).toBeNull();
    });

    it('clears all keys on clearDailyGameState', () => {
        localStorage.setItem('dailyGameState', '{}');
        localStorage.setItem('word', 'species');
        localStorage.setItem('guessesToday', '[]');

        clearDailyGameState();

        expect(localStorage.getItem('dailyGameState')).toBeNull();
        expect(localStorage.getItem('word')).toBeNull();
        expect(localStorage.getItem('guessesToday')).toBeNull();
    });
});
