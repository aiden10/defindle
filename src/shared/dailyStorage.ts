const DAILY_STORAGE_KEY = 'dailyGameState';
const LEGACY_WORD_KEY = 'word';
const LEGACY_GUESSES_KEY = 'guessesToday';

export interface DailyGameState {
    word: string;
    guesses: string[];
    completed: boolean;
}

function removeLegacyKeys(): void {
    localStorage.removeItem(LEGACY_WORD_KEY);
    localStorage.removeItem(LEGACY_GUESSES_KEY);
}

function parseGuessesArray(raw: string | null): string[] | null {
    if (!raw) return null;
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return null;
        return parsed.filter((item): item is string => typeof item === 'string');
    } catch {
        return null;
    }
}

function readRawDailyState(): DailyGameState | null {
    const raw = localStorage.getItem(DAILY_STORAGE_KEY);
    if (!raw) return null;

    try {
        const parsed: unknown = JSON.parse(raw);
        if (
            typeof parsed !== 'object' ||
            parsed === null ||
            typeof (parsed as DailyGameState).word !== 'string' ||
            !Array.isArray((parsed as DailyGameState).guesses) ||
            typeof (parsed as DailyGameState).completed !== 'boolean'
        ) {
            return null;
        }

        const record = parsed as DailyGameState;
        return {
            word: record.word,
            guesses: record.guesses.filter((g): g is string => typeof g === 'string'),
            completed: record.completed
        };
    } catch {
        return null;
    }
}

/**
 * Clears all daily game progress keys (current and legacy) from localStorage.
 */
export function clearDailyGameState(): void {
    try {
        localStorage.removeItem(DAILY_STORAGE_KEY);
        removeLegacyKeys();
    } catch {
        // Ignore storage errors (e.g. disabled cookies/storage).
    }
}

/**
 * Loads saved daily game state for `currentWord`.
 * Clears stale in-progress or completed state from previous days and migrates legacy keys.
 */
export function loadDailyGameState(currentWord: string): DailyGameState | null {
    if (!currentWord) return null;

    try {
        const existingRaw = localStorage.getItem(DAILY_STORAGE_KEY);
        if (existingRaw !== null) {
            const parsed = readRawDailyState();
            if (!parsed || parsed.word !== currentWord) {
                clearDailyGameState();
                return null;
            }
            removeLegacyKeys();
            return parsed;
        }

        // Migrate legacy keys ('word' + 'guessesToday') if they belong to today's completed word.
        const legacyWord = localStorage.getItem(LEGACY_WORD_KEY);
        const legacyGuessesRaw = localStorage.getItem(LEGACY_GUESSES_KEY);

        if (legacyWord === currentWord) {
            const migrated: DailyGameState = {
                word: currentWord,
                guesses: parseGuessesArray(legacyGuessesRaw) ?? [],
                completed: true
            };
            localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(migrated));
            removeLegacyKeys();
            return migrated;
        }

        // Drop orphaned in-progress guessesToday (no matching word) or previous-day entries.
        if (legacyWord !== null || legacyGuessesRaw !== null) {
            removeLegacyKeys();
        }
        return null;
    } catch {
        return null;
    }
}

/**
 * Persists daily game progress for `state.word`.
 * Preserves an already-completed record for the same word so post-completion replays do not erase it.
 */
export function saveDailyGameState(state: DailyGameState): void {
    if (!state.word) return;

    try {
        const existing = readRawDailyState();
        if (existing && existing.word === state.word && existing.completed) {
            return;
        }

        localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(state));
        removeLegacyKeys();
    } catch {
        // Ignore storage errors (e.g. quota exceeded or disabled storage).
    }
}
