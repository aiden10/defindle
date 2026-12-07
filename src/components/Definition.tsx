import { Fragment } from 'react';
import './Definition.css';
import { useGame } from '../shared/GameContext';
import { getWordPartOfSpeechEntries, PartOfSpeechEntry, splitRedactedText } from '../shared/wordInfo';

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

export function PartOfSpeechLine({
    entries,
    className = 'word-pos-bar'
}: {
    entries: PartOfSpeechEntry[];
    className?: string;
}) {
    if (entries.length === 0) return null;

    return (
        <p
            className={className}
            aria-label={entries.map((entry) => entry.full).join(' / ')}
        >
            {entries.map((entry, index) => (
                <Fragment key={entry.full}>
                    {index > 0 && <span className='word-pos-sep'>/</span>}
                    <span className='word-pos-item'>
                        <span>{entry.prefix}</span>
                        <span className='word-pos-dot'>.</span>
                        <span className='word-pos-rest'>{entry.rest}</span>
                    </span>
                </Fragment>
            ))}
        </p>
    );
}

export default function DefinitionContainer() {
    const { definition, examples, guesses, word } = useGame();
    const numToShow = Math.min(1 + guesses.length * 1, definition.length);
    const posEntries = getWordPartOfSpeechEntries(word);

    return (
        <div id='definition-container'>
            <PartOfSpeechLine entries={posEntries} />
            {examples.length > 0 && (
                <div className='word-examples-block' aria-label='Example sentences'>
                    {examples.map((ex, i) => (
                        <p key={i} className='word-example-line'>
                            &ldquo;{renderRedactedDefinition(ex)}&rdquo;
                        </p>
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
