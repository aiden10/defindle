import { useCallback, useEffect, useState } from 'react';
import { Button } from '@mui/material';
import WordInput from './components/WordInput.tsx';
import DefinitionContainer from './components/Definition.tsx';
import WordToast from './components/WordToast.tsx';
import WordModal from './components/WordModal.tsx';
import StatsModal from './components/StatsModal.tsx';
import ArchiveModal from './components/ArchiveModal.tsx';
import WinScreen from './components/WinScreen.tsx';
import Mistakes from './components/Mistakes.tsx';
import Guesses from './components/Guesses.tsx';
import Login from './components/Login.tsx';
import { END_CAUSES } from './shared/types.ts';
import { useGame } from './shared/GameContext.tsx';
import { useAuth, useCustomWord, useDailyWord, useStats } from './shared/hooks.ts';
import { loadDailyGameState } from './shared/dailyStorage.ts';
import { Analytics } from "@vercel/analytics/react";

import './App.css';
import './components/Buttons.css';

interface RouteState {
  base64Word: string | null;
  archiveDate: string | null;
}

function parseRouteFromLocation(): RouteState {
  const pathname = window.location.pathname;
  const customMatch = pathname.match(/\/custom\/([^/]+)/);
  if (customMatch) {
    return { base64Word: customMatch[1], archiveDate: null };
  }

  const archiveMatch = pathname.match(/\/archive\/(\d{4}-\d{2}-\d{2})/);
  if (archiveMatch) {
    return { base64Word: null, archiveDate: archiveMatch[1] };
  }

  const params = new URLSearchParams(window.location.search);
  const queryDate = params.get('date');
  if (queryDate && /^\d{4}-\d{2}-\d{2}$/.test(queryDate)) {
    return { base64Word: null, archiveDate: queryDate };
  }

  return { base64Word: null, archiveDate: null };
}

export default function MyApp() {
  const {
    setWord,
    setDefinition,
    setExamples,
    setEndCause,
    setWinScreenVisible,
    setToastHeading,
    setToastMessage,
    setToastVisible,
    setModalOpen,
    setStatsModalOpen,
    setArchiveModalOpen,
    handleGuess,
    handleGiveUp,
    setCustomGame,
    setIsArchiveGame,
    setGameDate,
    setTodayDate,
    setDailyCompleted,
    resetBoardForNewGame,
    setAuth,
    stats,
    setStats,
    setGuesses
  } = useGame();

  const [route, setRoute] = useState<RouteState>(() => parseRouteFromLocation());
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  useEffect(() => {
    const onPopState = () => {
      resetBoardForNewGame();
      setRoute(parseRouteFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [resetBoardForNewGame]);

  const handleSelectArchiveDate = useCallback((dateStr: string) => {
    resetBoardForNewGame();
    window.history.pushState({}, '', `/archive/${dateStr}`);
    setRoute({ base64Word: null, archiveDate: dateStr });
  }, [resetBoardForNewGame]);

  const handlePlayToday = useCallback(() => {
    resetBoardForNewGame();
    window.history.pushState({}, '', '/');
    setRoute({ base64Word: null, archiveDate: null });
  }, [resetBoardForNewGame]);

  const auth = useAuth();
  useStats(setStats);

  const isCustomGame = route.base64Word !== null;
  const customWordData = useCustomWord(route.base64Word);
  const dailyWordData = useDailyWord(route.archiveDate, !isCustomGame);

  const { data, error, loading } = isCustomGame ? customWordData : dailyWordData;

  useEffect(() => {
    setAuth(auth);
  }, [auth, setAuth]);

  useEffect(() => {
    setCustomGame(isCustomGame);
  }, [isCustomGame, setCustomGame]);

  useEffect(() => {
    if (loading || !data) return;

    setDefinition(data.definition);
    setExamples(data.examples || []);
    setWord(data.word);

    if (isCustomGame) {
      setIsArchiveGame(false);
      setDailyCompleted(false);
      return;
    }

    const dailyPayload = dailyWordData.data;
    if (!dailyPayload) return;

    setTodayDate(dailyPayload.today);
    setGameDate(dailyPayload.date);
    setIsArchiveGame(dailyPayload.isArchive);

    if (dailyPayload.isArchive) {
      setDailyCompleted(false);
      return;
    }

    const savedState = loadDailyGameState(dailyPayload.word);

    if (savedState) {
      setGuesses(savedState.guesses);
      if (savedState.completed) {
        setDailyCompleted(true);
        setEndCause(END_CAUSES.ALREADY_DONE);
        setWinScreenVisible(true);
      } else {
        setDailyCompleted(false);
      }
    } else {
      setGuesses([]);
      setDailyCompleted(false);
    }
  }, [
    data,
    dailyWordData.data,
    loading,
    isCustomGame,
    setDefinition,
    setExamples,
    setWord,
    setEndCause,
    setWinScreenVisible,
    setGuesses,
    setIsArchiveGame,
    setGameDate,
    setTodayDate,
    setDailyCompleted
  ]);

  useEffect(() => {
    const dailyPayload = dailyWordData.data;
    if (isCustomGame || !dailyPayload || dailyPayload.isArchive) return;
    if (stats.lastPlayedDate === dailyPayload.today) {
      setDailyCompleted(true);
    }
  }, [isCustomGame, dailyWordData.data, stats.lastPlayedDate, setDailyCompleted]);

  useEffect(() => {
    if (error) {
      setToastHeading("Error loading word");
      setToastMessage(error);
      setToastVisible(true);
    }
  }, [error, setToastHeading, setToastMessage, setToastVisible]);

  return (
    <div id="app-shell">
      <Analytics />
      <WinScreen onPlayToday={handlePlayToday} />
      <WordToast />
      <WordModal />
      <StatsModal />
      <ArchiveModal
        activeArchiveDate={route.archiveDate}
        onSelectDate={handleSelectArchiveDate}
        onPlayToday={handlePlayToday}
      />
      <div id="top-info">
        <h2 id='instruction'><b>defindle</b>: guess the word by its <mark>definitions</mark></h2>
        {route.archiveDate && (
          <div id="archive-banner">
            <span>archive: <b>{route.archiveDate}</b></span>
            <button type="button" className="archive-banner-link" onClick={handlePlayToday}>
              today's word
            </button>
          </div>
        )}
        <Mistakes />
      </div>
      <DefinitionContainer />
      <div id='inputs'>
        <Guesses />
        <WordInput />
        <div id='input-buttons'>
          <div className='primary-buttons-row'>
            <Button variant="outlined" className="guess-button" onClick={handleGuess}>guess</Button>
            <Button
              variant="outlined"
              className="mobile-menu-toggle"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="secondary-action-buttons"
            >
              {mobileMenuOpen ? 'less' : 'more'}
              <svg
                className={`mobile-menu-chevron${mobileMenuOpen ? ' open' : ''}`}
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path d="M6 9L12 15L18 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Button>
          </div>
          <div
            id="secondary-action-buttons"
            className={`secondary-buttons-wrap${mobileMenuOpen ? ' open' : ''}`}
          >
            <div className='secondary-buttons'>
              <Button
                variant="outlined"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleGiveUp();
                }}
              >
                give up?
              </Button>
              <Button
                variant="outlined"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setStatsModalOpen(true);
                }}
              >
                stats
              </Button>
              <Button
                variant="outlined"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setArchiveModalOpen(true);
                }}
              >
                archive
              </Button>
              <Button
                variant="outlined"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setModalOpen(true);
                }}
              >
                custom game
              </Button>
              {
                auth.user && <Button variant='outlined'
                  onClick={() => {
                    localStorage.removeItem("authToken");
                    window.location.reload();
                  }}>sign out</Button>
              }
              {!auth.user && !auth.loading && <Login />}
            </div>
          </div>
        </div>
      </div>
      <a href="https://github.com/aiden10/defindle/" target='_blank' rel="noreferrer">
        <svg
          id='github' xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" /></svg>
      </a>
    </div>
  );
}
