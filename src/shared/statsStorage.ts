import { ArchiveCompletion, ArchiveCompletionMap, DailyGameResult, GuessDistribution, PlayerStats } from './types';

const LOCAL_STATS_KEY = 'defindleStats';
const ARCHIVE_COMPLETIONS_KEY = 'defindleArchiveCompleted';

export function createEmptyGuessDistribution(): GuessDistribution {
    return { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0 };
}

export function createEmptyStats(): PlayerStats {
    return {
        currentStreak: 0,
        maxStreak: 0,
        completedGames: 0,
        giveUpCount: 0,
        incorrectGuesses: 0,
        correctGuesses: 0,
        daysPlayed: 0,
        lastPlayedDate: null,
        guessDistribution: createEmptyGuessDistribution(),
        guessCounts: {}
    };
}

export function getUtcDateString(dateObj: Date = new Date()): string {
    return dateObj.toISOString().slice(0, 10);
}

export function getPreviousDateString(dateStr: string): string {
    const [year, month, day] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(year, month - 1, day));
    dt.setUTCDate(dt.getUTCDate() - 1);
    return getUtcDateString(dt);
}

function normalizeGuessDistribution(raw: unknown): GuessDistribution {
    const base = createEmptyGuessDistribution();
    if (!raw || typeof raw !== 'object') return base;
    const obj = raw as Record<string, unknown>;
    (['1', '2', '3', '4', '5', '6'] as const).forEach((key) => {
        const val = obj[key];
        if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
            base[key] = Math.floor(val);
        }
    });
    return base;
}

function normalizeGuessCounts(raw: unknown): Record<string, number> {
    if (!raw || typeof raw !== 'object') return {};
    const counts: Record<string, number> = {};
    for (const [word, val] of Object.entries(raw as Record<string, unknown>)) {
        const cleaned = word.trim().toLowerCase().slice(0, 32);
        if (cleaned && typeof val === 'number' && Number.isFinite(val) && val > 0) {
            counts[cleaned] = Math.floor(val);
        }
    }
    return counts;
}

export function getTopGuessedWords(
    guessCounts: Record<string, number>,
    limit: number = 5
): Array<{ word: string; count: number }> {
    return Object.entries(guessCounts)
        .filter(([, count]) => count > 0)
        .sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]))
        .slice(0, limit)
        .map(([word, count]) => ({ word, count }));
}

/**
 * Converts either snake_case server stats or camelCase local stats into PlayerStats.
 */
export function normalizeStatsPayload(raw: unknown, todayDate: string = getUtcDateString()): PlayerStats {
    if (!raw || typeof raw !== 'object') return createEmptyStats();
    const obj = raw as Record<string, unknown>;

    const readNum = (camel: string, snake: string): number => {
        const val = obj[camel] ?? obj[snake];
        return typeof val === 'number' && Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
    };

    const rawLastPlayed = obj.lastPlayedDate ?? obj.last_played_date;
    const lastPlayedDate = typeof rawLastPlayed === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawLastPlayed)
        ? rawLastPlayed
        : null;

    const storedStreak = readNum('currentStreak', 'current_streak');
    const yesterday = getPreviousDateString(todayDate);
    const currentStreak = lastPlayedDate && lastPlayedDate !== todayDate && lastPlayedDate !== yesterday
        ? 0
        : storedStreak;

    const maxStreak = Math.max(readNum('maxStreak', 'max_streak'), storedStreak);

    return {
        currentStreak,
        maxStreak,
        completedGames: readNum('completedGames', 'completed_games'),
        giveUpCount: readNum('giveUpCount', 'give_up_count'),
        incorrectGuesses: readNum('incorrectGuesses', 'incorrect_guesses'),
        correctGuesses: readNum('correctGuesses', 'correct_guesses'),
        daysPlayed: readNum('daysPlayed', 'days_played'),
        lastPlayedDate,
        guessDistribution: normalizeGuessDistribution(obj.guessDistribution ?? obj.guess_distribution),
        guessCounts: normalizeGuessCounts(obj.guessCounts ?? obj.guess_counts)
    };
}

export function loadLocalStats(todayDate: string = getUtcDateString()): PlayerStats {
    try {
        const raw = localStorage.getItem(LOCAL_STATS_KEY);
        if (!raw) return createEmptyStats();
        return normalizeStatsPayload(JSON.parse(raw), todayDate);
    } catch {
        return createEmptyStats();
    }
}

export function saveLocalStats(stats: PlayerStats): void {
    try {
        localStorage.setItem(LOCAL_STATS_KEY, JSON.stringify(stats));
    } catch {
        // Ignore storage write errors.
    }
}

/**
 * Applies a single daily result client-side (matching server/update_stats.py) and
 * blocks duplicate recording for the same date.
 */
export function applyDailyResultToStats(
    existing: PlayerStats,
    result: DailyGameResult
): { stats: PlayerStats; updated: boolean } {
    if (existing.lastPlayedDate === result.date) {
        return { stats: existing, updated: false };
    }

    const yesterday = getPreviousDateString(result.date);
    let newStreak = 0;
    if (result.outcome === 'correct') {
        if (existing.lastPlayedDate === yesterday || (existing.lastPlayedDate === null && existing.currentStreak > 0)) {
            newStreak = existing.currentStreak + 1;
        } else {
            newStreak = 1;
        }
    }

    const nextDistribution: GuessDistribution = { ...existing.guessDistribution };
    if (result.outcome === 'correct' && result.totalGuesses >= 1 && result.totalGuesses <= 6) {
        const key = String(result.totalGuesses) as keyof GuessDistribution;
        nextDistribution[key] = (nextDistribution[key] || 0) + 1;
    }

    const nextGuessCounts: Record<string, number> = { ...existing.guessCounts };
    if (Array.isArray(result.guessedWords)) {
        for (const rawWord of result.guessedWords.slice(0, 6)) {
            const cleaned = rawWord.trim().toLowerCase().slice(0, 32);
            if (cleaned) {
                nextGuessCounts[cleaned] = (nextGuessCounts[cleaned] || 0) + 1;
            }
        }
    }

    const updatedStats: PlayerStats = {
        currentStreak: newStreak,
        maxStreak: Math.max(existing.maxStreak, newStreak),
        completedGames: existing.completedGames + 1,
        giveUpCount: existing.giveUpCount + (result.outcome === 'give_up' ? 1 : 0),
        incorrectGuesses: existing.incorrectGuesses + result.incorrectGuesses,
        correctGuesses: existing.correctGuesses + (result.outcome === 'correct' ? 1 : 0),
        daysPlayed: existing.daysPlayed + 1,
        lastPlayedDate: result.date,
        guessDistribution: nextDistribution,
        guessCounts: nextGuessCounts
    };

    return { stats: updatedStats, updated: true };
}

export function loadArchiveCompletions(): ArchiveCompletionMap {
    try {
        const raw = localStorage.getItem(ARCHIVE_COMPLETIONS_KEY);
        if (!raw) return {};
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return {};

        const result: ArchiveCompletionMap = {};
        for (const [dateKey, entry] of Object.entries(parsed as Record<string, unknown>)) {
            if (
                /^\d{4}-\d{2}-\d{2}$/.test(dateKey) &&
                entry &&
                typeof entry === 'object' &&
                ['correct', 'incorrect_guesses', 'give_up'].includes((entry as ArchiveCompletion).outcome) &&
                typeof (entry as ArchiveCompletion).guesses === 'number'
            ) {
                result[dateKey] = {
                    outcome: (entry as ArchiveCompletion).outcome,
                    guesses: (entry as ArchiveCompletion).guesses
                };
            }
        }
        return result;
    } catch {
        return {};
    }
}

export function saveArchiveCompletion(dateStr: string, completion: ArchiveCompletion): ArchiveCompletionMap {
    const existing = loadArchiveCompletions();
    const updated: ArchiveCompletionMap = {
        ...existing,
        [dateStr]: completion
    };
    try {
        localStorage.setItem(ARCHIVE_COMPLETIONS_KEY, JSON.stringify(updated));
    } catch {
        // Ignore storage errors.
    }
    return updated;
}
