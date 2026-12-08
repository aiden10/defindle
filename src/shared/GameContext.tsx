import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { ArchiveCompletionMap, Auth, DailyGameResult, DailyOutcome, END_CAUSES, PlayerStats } from './types';
import { MAX_GUESSES, BASE_URL } from './constants';
import { saveDailyGameState } from './dailyStorage';
import {
    applyDailyResultToStats,
    createEmptyStats,
    getUtcDateString,
    loadArchiveCompletions,
    saveArchiveCompletion,
    saveLocalStats
} from './statsStorage';
import { useUpdateStats } from './hooks';
import { isCloseEnoughMatch, isValidGuessWord, loadValidWords } from './validWords';
import customGameKeys from '../resources/custom_game_keys.json';

interface GameContextType {
    inputClear: number;
    setInputClear: (clear: number) => void;
    toastHeading: string;
    setToastHeading: (heading: string) => void;
    toastMessage: string;
    setToastMessage: (message: string) => void;
    winScreenText: string;
    setWinScreenText: (text: string) => void;
    guesses: string[];
    setGuesses: (guesses: string[]) => void;
    guessedWord: React.RefObject<string>;
    definition: string[];
    setDefinition: (definition: string[]) => void;
    examples: string[];
    setExamples: (examples: string[]) => void;
    word: string;
    setWord: (word: string) => void;
    toastVisible: boolean;
    setToastVisible: (open: boolean) => void;
    winScreenVisible: boolean;
    setWinScreenVisible: (visible: boolean) => void;
    endCause: END_CAUSES;
    setEndCause: (cause: END_CAUSES) => void;
    modalOpen: boolean;
    setModalOpen: (open: boolean) => void;
    statsModalOpen: boolean;
    setStatsModalOpen: (open: boolean) => void;
    archiveModalOpen: boolean;
    setArchiveModalOpen: (open: boolean) => void;
    handleGuess: () => void;
    handleGiveUp: () => void;
    handleCustomWord: (customWord: string) => string;
    customGame: boolean;
    setCustomGame: (custom: boolean) => void;
    isArchiveGame: boolean;
    setIsArchiveGame: (archive: boolean) => void;
    gameDate: string;
    setGameDate: (date: string) => void;
    todayDate: string;
    setTodayDate: (date: string) => void;
    dailyCompleted: boolean;
    setDailyCompleted: (completed: boolean) => void;
    isReplay: boolean;
    setIsReplay: (replay: boolean) => void;
    restartGame: () => void;
    resetBoardForNewGame: () => void;
    auth: Auth;
    setAuth: (auth: Auth) => void;
    stats: PlayerStats;
    setStats: (stats: PlayerStats) => void;
    archiveCompletions: ArchiveCompletionMap;
}

const GameContext = createContext<GameContextType | undefined>(undefined);

export const GameProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [inputClear, setInputClear] = useState<number>(0);
    const [toastHeading, setToastHeading] = useState<string>("");
    const [toastMessage, setToastMessage] = useState<string>("");
    const [winScreenText, setWinScreenText] = useState<string>("You've already completed today's word. Come back tomorrow.");
    const [guesses, setGuesses] = useState<string[]>([]);
    const guessedWord = useRef<string>("");
    const [definition, setDefinition] = useState<string[]>([""]);
    const [examples, setExamples] = useState<string[]>([]);
    const [word, setWord] = useState<string>("");
    const [toastVisible, setToastVisible] = useState(false);
    const [winScreenVisible, setWinScreenVisible] = useState(false);
    const [endCause, setEndCause] = useState(END_CAUSES.NONE);
    const [modalOpen, setModalOpen] = useState<boolean>(false);
    const [statsModalOpen, setStatsModalOpen] = useState<boolean>(false);
    const [archiveModalOpen, setArchiveModalOpen] = useState<boolean>(false);
    const [customGame, setCustomGame] = useState<boolean>(false);
    const [isArchiveGame, setIsArchiveGame] = useState<boolean>(false);
    const [gameDate, setGameDate] = useState<string>(getUtcDateString());
    const [todayDate, setTodayDate] = useState<string>(getUtcDateString());
    const [dailyCompleted, setDailyCompleted] = useState<boolean>(false);
    const [isReplay, setIsReplay] = useState<boolean>(false);
    const [auth, setAuth] = useState<Auth>({ loading: true, user: null });

    const [stats, setStats] = useState<PlayerStats>(() => createEmptyStats());
    const [archiveCompletions, setArchiveCompletions] = useState<ArchiveCompletionMap>(() => loadArchiveCompletions());

    const { submitDailyResult } = useUpdateStats(setStats);

    useEffect(() => {
        loadValidWords();
    }, []);

    const recordCompletedGame = useCallback((
        outcome: DailyOutcome,
        incorrectCount: number,
        totalGuesses: number,
        guessedWords: string[]
    ) => {
        if (customGame) return;

        if (isArchiveGame) {
            if (!isReplay && gameDate) {
                setArchiveCompletions(saveArchiveCompletion(gameDate, { outcome, guesses: totalGuesses }));
            }
            return;
        }

        // Prevent stat farming: ignore replays or already-completed daily games.
        if (isReplay || dailyCompleted) return;

        const effectiveDate = gameDate || todayDate || getUtcDateString();
        const result: DailyGameResult = {
            date: effectiveDate,
            outcome,
            incorrectGuesses: incorrectCount,
            totalGuesses,
            guessedWords
        };

        setDailyCompleted(true);
        setStats((prev) => {
            const { stats: nextStats, updated } = applyDailyResultToStats(prev, result);
            if (updated) {
                saveLocalStats(nextStats);
            }
            return nextStats;
        });

        submitDailyResult(result);
    }, [customGame, isArchiveGame, isReplay, dailyCompleted, gameDate, todayDate, submitDailyResult]);

    const handleCustomWord = (customWord: string) => {
        if (customWord in customGameKeys) return `${BASE_URL}/custom/${btoa(customWord)}`;
        return "";
    };

    const handleGiveUp = useCallback(() => {
        if (customGame || isArchiveGame || isReplay) {
            setWinScreenText(`The word was ${word}`);
        } else {
            setWinScreenText(`The word was ${word}. Try again tomorrow!`);
        }
        setEndCause(END_CAUSES.GIVE_UP);
        setWinScreenVisible(true);

        if (!customGame && !isArchiveGame && !isReplay) {
            saveDailyGameState({ word, guesses, completed: true });
        }
        recordCompletedGame('give_up', guesses.length, guesses.length, guesses);
    }, [word, guesses, customGame, isArchiveGame, isReplay, recordCompletedGame]);

    const handleGuess = useCallback(() => {
        setInputClear((prev) => prev + 1);

        const currentGuess = (guessedWord.current || '').trim();

        if (!currentGuess) {
            setToastVisible(true);
            setToastHeading('Guess cannot be blank!');
            setToastMessage('');
            return;
        }

        if (!isValidGuessWord(currentGuess, word)) {
            setToastVisible(true);
            setToastHeading('Invalid word');
            setToastMessage(`'${currentGuess}' is not a valid word`);
            return;
        }

        if (guesses.some((g) => g.toLowerCase() === currentGuess.toLowerCase())) {
            setToastVisible(true);
            setToastHeading('Already guessed');
            setToastMessage(`The word: '${currentGuess}' has already been guessed`);
            return;
        }

        const updatedGuesses = [...guesses, currentGuess];
        const isMatch = isCloseEnoughMatch(currentGuess, word);

        // incorrect
        if (!isMatch) {
            setGuesses(updatedGuesses);
            const outOfGuesses = updatedGuesses.length >= MAX_GUESSES;
            if (!customGame && !isArchiveGame && !isReplay) {
                saveDailyGameState({ word, guesses: updatedGuesses, completed: outOfGuesses });
            }
            if (outOfGuesses) {
                if (customGame || isArchiveGame || isReplay) {
                    setWinScreenText(`The word was ${word}`);
                } else {
                    setWinScreenText(`The word was ${word}. Try again tomorrow!`);
                }
                setEndCause(END_CAUSES.INCORRECT_GUESSES);
                setWinScreenVisible(true);
                recordCompletedGame('incorrect_guesses', updatedGuesses.length, updatedGuesses.length, updatedGuesses);
            }
            return;
        }

        // correct
        if (!customGame && !isArchiveGame && !isReplay) {
            saveDailyGameState({ word, guesses: updatedGuesses, completed: true });
        }
        setGuesses(updatedGuesses);
        setWinScreenText(`Congratulations, the word was ${word}`);
        setEndCause(END_CAUSES.CORRECT);
        setWinScreenVisible(true);
        recordCompletedGame('correct', guesses.length, updatedGuesses.length, updatedGuesses);
    }, [word, guesses, customGame, isArchiveGame, isReplay, recordCompletedGame]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (
                e.key === 'Enter' &&
                !modalOpen &&
                !statsModalOpen &&
                !archiveModalOpen &&
                !winScreenVisible
            ) {
                handleGuess();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [handleGuess, modalOpen, statsModalOpen, archiveModalOpen, winScreenVisible]);

    const restartGame = useCallback(() => {
        setIsReplay(true);
        setEndCause(END_CAUSES.NONE);
        setGuesses([]);
        setWinScreenVisible(false);
    }, []);

    const resetBoardForNewGame = useCallback(() => {
        setIsReplay(false);
        setEndCause(END_CAUSES.NONE);
        setGuesses([]);
        setWinScreenVisible(false);
        setWinScreenText("You've already completed today's word. Come back tomorrow.");
    }, []);

    const value = {
        inputClear,
        setInputClear,
        toastHeading,
        setToastHeading,
        toastMessage,
        setToastMessage,
        winScreenText,
        setWinScreenText,
        guesses,
        setGuesses,
        guessedWord,
        word,
        setWord,
        definition,
        setDefinition,
        examples,
        setExamples,
        toastVisible,
        setToastVisible,
        winScreenVisible,
        setWinScreenVisible,
        endCause,
        setEndCause,
        modalOpen,
        setModalOpen,
        statsModalOpen,
        setStatsModalOpen,
        archiveModalOpen,
        setArchiveModalOpen,
        handleGuess,
        handleGiveUp,
        handleCustomWord,
        customGame,
        setCustomGame,
        isArchiveGame,
        setIsArchiveGame,
        gameDate,
        setGameDate,
        todayDate,
        setTodayDate,
        dailyCompleted,
        setDailyCompleted,
        isReplay,
        setIsReplay,
        restartGame,
        resetBoardForNewGame,
        auth,
        setAuth,
        stats,
        setStats,
        archiveCompletions
    };

    return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
};

export const useGame = () => {
    const context = useContext(GameContext);
    if (context === undefined) {
        throw new Error('useGame must be used within a GameProvider');
    }
    return context;
};
