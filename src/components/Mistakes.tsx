
import { MAX_GUESSES } from '../shared/constants';
import { useGame } from '../shared/GameContext';

function Mistakes() {
    const { guesses } = useGame();
    const mistakesLeft = MAX_GUESSES - guesses.length;

    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '1vh', whiteSpace: 'nowrap' }}>
            <span id='mistake-text'>lives:</span>
            {Array.from({ length: mistakesLeft }).map((_, i) => (
                <svg
                    key={i}
                    width="22"
                    height="22"
                    viewBox="0 0 20 20"
                    style={{ display: 'inline-block', flexShrink: 0 }}
                >
                    <circle
                        cx="10"
                        cy="10"
                        r="8"
                        fill="#c1c17d"
                        stroke="#a0a066ff"
                        strokeWidth="1"
                    />
                </svg>
            ))}
        </div>
    );
}

export default Mistakes;