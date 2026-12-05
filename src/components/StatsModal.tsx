import Box from '@mui/material/Box';
import Modal from '@mui/material/Modal';
import Button from '@mui/material/Button';
import { useGame } from '../shared/GameContext';
import { GuessDistribution } from '../shared/types';
import './Stats.css';
import './Buttons.css';

const GUESS_BUCKETS: (keyof GuessDistribution)[] = ['1', '2', '3', '4', '5', '6'];

export default function StatsModal() {
    const { statsModalOpen, setStatsModalOpen, stats, auth } = useGame();

    const winRate = stats.completedGames > 0
        ? Math.round((stats.correctGuesses / stats.completedGames) * 100)
        : 0;

    const maxDistCount = Math.max(
        1,
        ...GUESS_BUCKETS.map((bucket) => stats.guessDistribution[bucket] || 0)
    );

    return (
        <Modal
            open={statsModalOpen}
            onClose={() => setStatsModalOpen(false)}
            aria-labelledby="stats-modal-title"
        >
            <Box className="stats-modal">
                <div className="stats-modal-header">
                    <h2 id="stats-modal-title">Daily Stats</h2>
                    <button
                        type="button"
                        className="stats-modal-close"
                        onClick={() => setStatsModalOpen(false)}
                        aria-label="Close stats"
                    >
                        ×
                    </button>
                </div>

                <div className="stats-grid">
                    <div className="stat-card">
                        <span className="stat-value">{stats.daysPlayed}</span>
                        <span className="stat-label">days played</span>
                    </div>
                    <div className="stat-card">
                        <span className="stat-value">{winRate}%</span>
                        <span className="stat-label">win rate</span>
                    </div>
                    <div className="stat-card">
                        <span className="stat-value">{stats.currentStreak}</span>
                        <span className="stat-label">current streak</span>
                    </div>
                    <div className="stat-card">
                        <span className="stat-value">{stats.maxStreak}</span>
                        <span className="stat-label">max streak</span>
                    </div>
                </div>

                <div className="stats-breakdown">
                    <span>wins: <b>{stats.correctGuesses}</b></span>
                    <span>completed: <b>{stats.completedGames}</b></span>
                    <span>given up: <b>{stats.giveUpCount}</b></span>
                    <span>wrong guesses: <b>{stats.incorrectGuesses}</b></span>
                </div>

                <div className="stats-distribution">
                    <h3>Guess Distribution</h3>
                    {GUESS_BUCKETS.map((bucket) => {
                        const count = stats.guessDistribution[bucket] || 0;
                        const widthPct = count > 0 ? Math.max(12, Math.round((count / maxDistCount) * 100)) : 8;
                        return (
                            <div key={bucket} className="dist-row">
                                <span className="dist-label">{bucket}</span>
                                <div className="dist-bar-track">
                                    <div
                                        className={`dist-bar-fill${count === 0 ? ' dist-bar-empty' : ''}`}
                                        style={{ width: `${widthPct}%` }}
                                    >
                                        {count}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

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
