import {
    applyDailyResultToStats,
    createEmptyStats,
    getTopGuessedWords,
    loadArchiveCompletions,
    loadLocalStats,
    normalizeStatsPayload,
    saveArchiveCompletion,
    saveLocalStats
} from './statsStorage';

describe('statsStorage', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it('records a daily win and blocks same-day stat farming', () => {
        const initial = createEmptyStats();
        const first = applyDailyResultToStats(initial, {
            date: '2026-12-05',
            outcome: 'correct',
            incorrectGuesses: 2,
            totalGuesses: 3
        });

        expect(first.updated).toBe(true);
        expect(first.stats.daysPlayed).toBe(1);
        expect(first.stats.completedGames).toBe(1);
        expect(first.stats.correctGuesses).toBe(1);
        expect(first.stats.incorrectGuesses).toBe(2);
        expect(first.stats.currentStreak).toBe(1);
        expect(first.stats.maxStreak).toBe(1);
        expect(first.stats.guessDistribution['3']).toBe(1);

        // Second attempt on the same day must be ignored.
        const replay = applyDailyResultToStats(first.stats, {
            date: '2026-12-05',
            outcome: 'correct',
            incorrectGuesses: 0,
            totalGuesses: 1
        });

        expect(replay.updated).toBe(false);
        expect(replay.stats).toEqual(first.stats);
    });

    it('increments streak on consecutive days and resets streak if a day is missed', () => {
        const day1 = applyDailyResultToStats(createEmptyStats(), {
            date: '2026-12-01',
            outcome: 'correct',
            incorrectGuesses: 1,
            totalGuesses: 2
        }).stats;

        const day2 = applyDailyResultToStats(day1, {
            date: '2026-12-02',
            outcome: 'correct',
            incorrectGuesses: 0,
            totalGuesses: 1
        }).stats;
        expect(day2.currentStreak).toBe(2);
        expect(day2.maxStreak).toBe(2);

        // Skipped 2026-12-03, wins on 2026-12-04 -> streak resets to 1, maxStreak stays 2.
        const day4 = applyDailyResultToStats(day2, {
            date: '2026-12-04',
            outcome: 'correct',
            incorrectGuesses: 3,
            totalGuesses: 4
        }).stats;
        expect(day4.currentStreak).toBe(1);
        expect(day4.maxStreak).toBe(2);
        expect(day4.daysPlayed).toBe(3);
    });

    it('tracks give ups and losses consistently without increasing correctGuesses', () => {
        const day1 = applyDailyResultToStats(createEmptyStats(), {
            date: '2026-12-01',
            outcome: 'correct',
            incorrectGuesses: 0,
            totalGuesses: 1
        }).stats;

        const day2 = applyDailyResultToStats(day1, {
            date: '2026-12-02',
            outcome: 'give_up',
            incorrectGuesses: 2,
            totalGuesses: 2
        }).stats;

        expect(day2.currentStreak).toBe(0);
        expect(day2.maxStreak).toBe(1);
        expect(day2.giveUpCount).toBe(1);
        expect(day2.completedGames).toBe(2);
        expect(day2.daysPlayed).toBe(2);
        expect(day2.incorrectGuesses).toBe(2);
        expect(day2.correctGuesses).toBe(1);
    });

    it('normalizes snake_case server payloads and resets stale streaks', () => {
        const normalized = normalizeStatsPayload(
            {
                current_streak: 4,
                max_streak: 7,
                completed_games: 10,
                give_up_count: 1,
                incorrect_guesses: 15,
                correct_guesses: 8,
                days_played: 10,
                last_played_date: '2026-12-01',
                guess_distribution: { '1': 2, '2': 3 }
            },
            '2026-12-05'
        );

        expect(normalized.currentStreak).toBe(0);
        expect(normalized.maxStreak).toBe(7);
        expect(normalized.daysPlayed).toBe(10);
        expect(normalized.guessDistribution['2']).toBe(3);
        expect(normalized.guessDistribution['6']).toBe(0);
    });

    it('persists local stats and archive completions in localStorage', () => {
        const stats = applyDailyResultToStats(createEmptyStats(), {
            date: '2026-12-05',
            outcome: 'correct',
            incorrectGuesses: 1,
            totalGuesses: 2
        }).stats;
        saveLocalStats(stats);
        expect(loadLocalStats('2026-12-05')).toEqual(stats);

        saveArchiveCompletion('2026-11-30', { outcome: 'correct', guesses: 4 });
        expect(loadArchiveCompletions()).toEqual({
            '2026-11-30': { outcome: 'correct', guesses: 4 }
        });
    });

    it('tracks guessed word frequencies and ranks most guessed words', () => {
        const day1 = applyDailyResultToStats(createEmptyStats(), {
            date: '2026-12-04',
            outcome: 'correct',
            incorrectGuesses: 1,
            totalGuesses: 2,
            guessedWords: ['Water', 'species']
        }).stats;

        const day2 = applyDailyResultToStats(day1, {
            date: '2026-12-05',
            outcome: 'correct',
            incorrectGuesses: 1,
            totalGuesses: 2,
            guessedWords: ['water', 'light']
        }).stats;

        expect(getTopGuessedWords(day2.guessCounts, 3)).toEqual([
            { word: 'water', count: 2 },
            { word: 'light', count: 1 },
            { word: 'species', count: 1 }
        ]);
    });
});
