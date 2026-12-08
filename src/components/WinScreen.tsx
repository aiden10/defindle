import './WinScreen.css';
import '../shared/types';
import confetti from 'canvas-confetti';
import { Button } from '@mui/material';
import { useEffect, useState } from 'react';
import { END_CAUSES } from '../shared/types';
import { useGame } from '../shared/GameContext';
import { getMerriamWebsterUrl, getWordPartOfSpeechEntries } from '../shared/wordInfo';
import { isCloseEnoughMatch } from '../shared/validWords';
import { PartOfSpeechLine, renderRedactedDefinition } from './Definition';
import Login from './Login';
import Stats from './Stats';

interface WinScreenProps {
    onPlayToday?: () => void;
}

export default function WinScreen({ onPlayToday }: WinScreenProps) {
    const {
        winScreenVisible,
        endCause,
        word,
        definition,
        examples,
        winScreenText,
        guesses,
        auth,
        customGame,
        isArchiveGame,
        gameDate,
        isReplay,
        setModalOpen,
        setStatsModalOpen,
        setArchiveModalOpen,
        restartGame,
    } = useGame();

    const [showDefinitions, setShowDefinitions] = useState(false);
    const posEntries = getWordPartOfSpeechEntries(word);

    useEffect(() => {
        setShowDefinitions(false);
    }, [winScreenVisible, word]);

    useEffect(() => {
        if (!winScreenVisible || endCause !== END_CAUSES.CORRECT) return;

        const duration = 1000;
        const end = Date.now() + duration;

        (function frame() {
            confetti({
                particleCount: 10,
                startVelocity: 50,
                spread: 120,
                angle: 60,
                origin: {
                    x: 0,
                    y: 0
                }
            });
            confetti({
                particleCount: 10,
                startVelocity: 50,
                spread: 120,
                angle: 120,
                origin: {
                    x: 1,
                    y: 0
                }
            });
            if (Date.now() < end) requestAnimationFrame(frame);
        })();
    }, [winScreenVisible, endCause]);

    if (!winScreenVisible) return null;

    return (
        <div id='win-screen'>
            <h1>{winScreenText}</h1>
            {isArchiveGame && (
                <p className="win-screen-subtitle">Archive game: {gameDate} (does not affect daily stats)</p>
            )}
            {isReplay && !customGame && !isArchiveGame && (
                <p className="win-screen-subtitle">Practice replay — daily stats were already recorded.</p>
            )}
            <div id='your-guesses'>
                {guesses.map((guess, index) => {
                    const isCorrect = isCloseEnoughMatch(guess, word);
                    return (
                        <div key={index} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <p className={isCorrect && endCause !== END_CAUSES.CORRECT ? 'correct-guess' : ''}>{guess}</p>
                            {index !== guesses.length - 1 && (
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M5 12H19M19 12L12 5M19 12L12 19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                                </svg>
                            )}
                        </div>
                    );
                })}
            </div>
            {(endCause === END_CAUSES.ALREADY_DONE) && <h2 className='hidden-word'>{word}</h2>}
            {(endCause === END_CAUSES.CORRECT) && <h2 id="guess-string">solved in {guesses.length}</h2>}
            {!customGame && !isArchiveGame && <Stats />}
            {definition.length > 0 && definition[0] !== '' && (
                <div className="win-definitions-section">
                    <button
                        type="button"
                        className="win-definitions-toggle"
                        onClick={() => setShowDefinitions((prev) => !prev)}
                        aria-expanded={showDefinitions}
                    >
                        {showDefinitions ? 'hide all definitions' : 'view all definitions'}
                    </button>
                    {showDefinitions && (
                        <div className="win-definitions-card">
                            <PartOfSpeechLine entries={posEntries} className="win-definitions-pos" />
                            {examples.length > 0 && (
                                <div className="win-examples-block">
                                    {examples.map((ex, i) => (
                                        <p key={i} className="win-example-line">
                                            &ldquo;{renderRedactedDefinition(ex)}&rdquo;
                                        </p>
                                    ))}
                                </div>
                            )}
                            <ol className="win-definitions-list">
                                {definition.map((def, i) => (
                                    <li key={i}>{renderRedactedDefinition(def)}</li>
                                ))}
                            </ol>
                            {word && (
                                <a
                                    className="win-dictionary-link"
                                    href={getMerriamWebsterUrl(word)}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    view "{word}" on Merriam-Webster ↗
                                </a>
                            )}
                        </div>
                    )}
                </div>
            )}
            <div className="win-screen-actions">
                <Button variant="outlined" onClick={() => setStatsModalOpen(true)}>stats</Button>
                <Button variant="outlined" onClick={() => setArchiveModalOpen(true)}>archive</Button>
                <Button variant="outlined" onClick={() => setModalOpen(true)}>custom game</Button>
                <Button variant="outlined" onClick={restartGame}>play again</Button>
                {isArchiveGame && onPlayToday && (
                    <Button variant="outlined" onClick={onPlayToday}>today's word</Button>
                )}
            </div>
            {!auth.user && !auth.loading && <Login />}
            {auth.user && (
                <Button
                    variant='outlined'
                    onClick={() => {
                        localStorage.removeItem("authToken");
                        window.location.reload();
                    }}
                >
                    sign out
                </Button>
            )}
        </div>
    );
}
