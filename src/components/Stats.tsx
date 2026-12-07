import { useGame } from '../shared/GameContext';
import './Stats.css';

export default function Stats() {
    const { stats } = useGame();
    const winRate = stats.completedGames > 0
        ? Math.round((stats.correctGuesses / stats.completedGames) * 100)
        : 0;

    return (
        <p className="stats-citation-strip" aria-label="Daily stats summary">
            <em>record:</em>{' '}
            <b>{winRate}%</b> solved
            <span className="stats-citation-sep">/</span>
            <b>{stats.currentStreak}</b> streak <em>(best {stats.maxStreak})</em>
            <span className="stats-citation-sep">/</span>
            <b>{stats.daysPlayed}</b> {stats.daysPlayed === 1 ? 'day' : 'days'} played
        </p>
    );
}
