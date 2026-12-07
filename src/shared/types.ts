export enum END_CAUSES {
    NONE,
    GIVE_UP,
    CORRECT,
    ALREADY_DONE,
    INCORRECT_GUESSES
}

export type LoginResponse = {
    credential: string;
};

export type Auth = {
    loading: boolean;
    user: string | null;
};

export type DailyOutcome = 'correct' | 'incorrect_guesses' | 'give_up';

export type GuessDistribution = Record<'1' | '2' | '3' | '4' | '5' | '6', number>;

export interface PlayerStats {
    currentStreak: number;
    maxStreak: number;
    completedGames: number;
    giveUpCount: number;
    incorrectGuesses: number;
    correctGuesses: number;
    daysPlayed: number;
    lastPlayedDate: string | null;
    guessDistribution: GuessDistribution;
    guessCounts: Record<string, number>;
}

export interface DailyGameResult {
    date: string;
    outcome: DailyOutcome;
    incorrectGuesses: number;
    totalGuesses: number;
    guessedWords?: string[];
}

export interface ArchiveCompletion {
    outcome: DailyOutcome;
    guesses: number;
}

export type ArchiveCompletionMap = Record<string, ArchiveCompletion>;
