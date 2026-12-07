import Box from '@mui/material/Box';
import Modal from '@mui/material/Modal';
import Button from '@mui/material/Button';
import { useGame } from '../shared/GameContext';
import { GuessDistribution } from '../shared/types';
import { getTopGuessedWords } from '../shared/statsStorage';
import { PartOfSpeechLine } from './Definition';
import './Stats.css';
import './Buttons.css';

const GUESS_ROWS: Array<{
    bucket: keyof GuessDistribution;
    roman: string;
    label: string;
}> = [
    { bucket: '1', roman: 'i.', label: '1 guess' },
    { bucket: '2', roman: 'ii.', label: '2 guesses' },
    { bucket: '3', roman: 'iii.', label: '3 guesses' },
    { bucket: '4', roman: 'iv.', label: '4 guesses' },
    { bucket: '5', roman: 'v.', label: '5 guesses' },
    { bucket: '6', roman: 'vi.', label: '6 guesses' }
];

const NOUN_ENTRY = [{ short: 'n.', full: 'noun', prefix: 'n', rest: 'oun' }];

function pluralize(count: number, singular: string, plural?: string): string {
    return count === 1 ? singular : (plural || `${singular}s`);
}

export default function StatsModal() {
    const { statsModalOpen, setStatsModalOpen, stats, auth } = useGame();

    const winRate = stats.completedGames > 0
        ? Math.round((stats.correctGuesses / stats.completedGames) * 100)
        : 0;

    const maxDistCount = Math.max(
        1,
        ...GUESS_ROWS.map((row) => stats.guessDistribution[row.bucket] || 0)
    );

    const topWords = getTopGuessedWords(stats.guessCounts, 5);

    return (
        <Modal
            open={statsModalOpen}
            onClose={() => setStatsModalOpen(false)}
            aria-labelledby="stats-modal-title"
        >
            <Box className="stats-modal">
                <div className="stats-entry-header">
                    <div className="stats-headword-row">
                        <h2 id="stats-modal-title" className="stats-headword">statistics</h2>
                        <span className="stats-pronunciation">\ stə-ˈtis-tiks \</span>
                        <PartOfSpeechLine entries={NOUN_ENTRY} className="stats-pos" />
                    </div>
                    <button
                        type="button"
                        className="stats-modal-close"
                        onClick={() => setStatsModalOpen(false)}
                        aria-label="Close stats"
                    >
                        ×
                    </button>
                </div>

                <ol className="stats-senses">
                    <li>
                        a player with a <mark className="stats-highlight">{winRate}%</mark> win rate across{' '}
                        <mark className="stats-highlight">{stats.completedGames}</mark>{' '}
                        completed {pluralize(stats.completedGames, 'game')} (<b>{stats.correctGuesses}</b>{' '}
                        {pluralize(stats.correctGuesses, 'win')}, <b>{stats.giveUpCount}</b> given up,{' '}
                        <b>{stats.incorrectGuesses}</b> wrong {pluralize(stats.incorrectGuesses, 'guess', 'guesses')}).
                    </li>
                    <li>
                        a daily streak of <mark className="stats-highlight">{stats.currentStreak}</mark>{' '}
                        {pluralize(stats.currentStreak, 'day')} in a row (best:{' '}
                        <mark className="stats-highlight">{stats.maxStreak}</mark>), across{' '}
                        <b>{stats.daysPlayed}</b> {pluralize(stats.daysPlayed, 'day')} played.
                    </li>
                    <li>
                        guesses taken to solve:
                        <div className="stats-depth-list" aria-label="Guess distribution">
                            {GUESS_ROWS.map(({ bucket, roman, label }) => {
                                const count = stats.guessDistribution[bucket] || 0;
                                const highlightWidth = count > 0
                                    ? Math.max(18, Math.round((count / maxDistCount) * 100))
                                    : 0;
                                return (
                                    <div key={bucket} className="stats-depth-row">
                                        {highlightWidth > 0 && (
                                            <span
                                                className="stats-depth-wash"
                                                style={{ width: `${highlightWidth}%` }}
                                                aria-hidden="true"
                                            />
                                        )}
                                        <span className="stats-depth-roman">{roman}</span>
                                        <span className="stats-depth-label">{label}</span>
                                        <span className="stats-depth-leader" aria-hidden="true" />
                                        <span className={`stats-depth-count${count > 0 ? ' stats-depth-count-active' : ''}`}>
                                            {count}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </li>
                </ol>

                <p className="stats-crossref">
                    <em>See also (most guessed):</em>{' '}
                    {topWords.length > 0
                        ? topWords.map((item) => (item.count > 1 ? `${item.word} (${item.count})` : item.word)).join(', ')
                        : 'none recorded yet'}
                    .
                </p>

                {!auth.user && (
                    <p className="stats-sync-note">
                        Saved locally in this browser. Sign in to sync across devices.
                    </p>
                )}

                <Button
                    variant="outlined"
                    fullWidth
                    onClick={() => setStatsModalOpen(false)}
                >
                    close
                </Button>
            </Box>
        </Modal>
    );
}
