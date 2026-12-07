import TextField from '@mui/material/TextField';
import Autocomplete, { createFilterOptions } from '@mui/material/Autocomplete';
import { FilterOptionsState } from '@mui/material';
import './WordInput.css';
import { useGame } from '../shared/GameContext';
import { useEffect, useRef, useState } from 'react';
import customGameKeys from '../resources/custom_game_keys.json';

const baseFilter = createFilterOptions<string>({
    ignoreCase: true,
    matchFrom: "start",
    limit: 100,
});

const filterOptions = (options: string[], state: FilterOptionsState<string>) => {
    if (state.inputValue === "") return [];
    return baseFilter(options, state);
};

interface WordInputProps {
    customValue?: string;
    onCustomChange?: (value: string) => void;
    label?: string;
    customGames?: boolean;
}

export default function WordInput({
    customValue,
    onCustomChange,
    label = "word",
    customGames = false
}: WordInputProps = {}) {
    const textFieldRef = useRef<HTMLInputElement>(null);
    const { inputClear, guessedWord } = useGame();
    const [guessText, setGuessText] = useState<string>("");

    const isCustomMode = customValue !== undefined && onCustomChange !== undefined;

    useEffect(() => {
        if (!isCustomMode) {
            setGuessText("");
            guessedWord.current = "";
            if (textFieldRef.current && inputClear > 0) {
                textFieldRef.current.focus();
            }
        }
    }, [inputClear, isCustomMode, guessedWord]);

    if (!isCustomMode) {
        return (
            <TextField
                className="word-text-input"
                fullWidth
                label={label}
                value={guessText}
                inputRef={textFieldRef}
                autoComplete="off"
                onChange={(event) => {
                    const next = event.target.value;
                    setGuessText(next);
                    guessedWord.current = next;
                }}
            />
        );
    }

    return (
        <Autocomplete
            disablePortal
            freeSolo
            noOptionsText="No matching words found"
            filterOptions={filterOptions}
            options={customGames ? Object.keys(customGameKeys) : []}
            value={customValue}
            renderInput={(params) =>
                <TextField
                    {...params}
                    label={label}
                    inputRef={textFieldRef}
                />
            }
            onChange={(event, value) => {
                onCustomChange(value || "");
            }}
            onInputChange={(event, value) => {
                onCustomChange(value || "");
            }}
        />
    );
}
