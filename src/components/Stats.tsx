import { useGame } from '../shared/GameContext';
import './Stats.css';

export default function Stats() {
    const { stats } = useGame();
    const winRate = stats.completedGames > 0
        ? Math.round((stats.correctGuesses / stats.completedGames) * 100)
        : 0;

    return (
        <div className="stats-summary-strip" aria-label="Daily stats summary">
            <div className="stats-summary-item">
                <span className="stats-summary-value">{stats.daysPlayed}</span>
                <span className="stats-summary-label">days played</span>
            </div>
            <div className="stats-summary-item">
                <span className="stats-summary-value">{winRate}%</span>
                <span className="stats-summary-label">win rate</span>
            </div>
            <div className="stats-summary-item">
                <span className="stats-summary-value">{stats.currentStreak}</span>
                <span className="stats-summary-label">streak</span>
            </div>
            <div className="stats-summary-item">
                <span className="stats-summary-value">{stats.maxStreak}</span>
                <span className="stats-summary-label">max streak</span>
            </div>
        </div>
    );
}
