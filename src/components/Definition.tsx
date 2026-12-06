import './Definition.css';
import { useGame } from '../shared/GameContext';
import { getWordPartsOfSpeech, splitRedactedText } from '../shared/wordInfo';

export function renderRedactedDefinition(text: string) {
    return splitRedactedText(text).map((segment, index) =>
        segment.redacted ? (
            <span
                key={index}
                className='redacted-bar'
                aria-label='redacted word'
            />
        ) : (
            <span key={index}>{segment.text}</span>
        )
    );
}

export default function DefinitionContainer() {
    const { definition, guesses, word } = useGame();
    const numToShow = Math.min(1 + guesses.length * 1, definition.length);
    const partsOfSpeech = getWordPartsOfSpeech(word);

    return (
        <div id='definition-container'>
            {partsOfSpeech.length > 0 && (
                <div className='word-pos-bar' aria-label='Part of speech'>
                    {partsOfSpeech.map((pos) => (
                        <span key={pos} className='word-pos-pill'>
                            {pos}
                        </span>
                    ))}
                </div>
            )}
            {definition.map((d, i) => {
                const isBlurred = i >= numToShow;
                return (
                    <h1
                        key={i}
                        className={isBlurred ? 'blurred' : ''}
                    >
                        <mark>{renderRedactedDefinition(d)}</mark>
                    </h1>
                );
            })}
        </div>
    );
}
