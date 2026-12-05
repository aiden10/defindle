import { useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Modal from '@mui/material/Modal';
import Button from '@mui/material/Button';
import { ARCHIVE_START_DATE } from '../shared/constants';
import { useGame } from '../shared/GameContext';
import { getPreviousDateString } from '../shared/statsStorage';
import './ArchiveModal.css';
import './Buttons.css';

interface ArchiveModalProps {
    activeArchiveDate: string | null;
    onSelectDate: (dateStr: string) => void;
    onPlayToday: () => void;
}

function buildRecentDates(todayStr: string, count: number): string[] {
    const dates: string[] = [];
    let cursor = getPreviousDateString(todayStr);
    while (dates.length < count && cursor >= ARCHIVE_START_DATE) {
        dates.push(cursor);
        cursor = getPreviousDateString(cursor);
    }
    return dates;
}

function formatShortDate(dateStr: string): string {
    const [year, month, day] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(year, month - 1, day));
    return dt.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC'
    });
}

export default function ArchiveModal({
    activeArchiveDate,
    onSelectDate,
    onPlayToday
}: ArchiveModalProps) {
    const {
        archiveModalOpen,
        setArchiveModalOpen,
        todayDate,
        archiveCompletions
    } = useGame();

    const maxArchiveDate = useMemo(() => getPreviousDateString(todayDate), [todayDate]);
    const recentDates = useMemo(() => buildRecentDates(todayDate, 21), [todayDate]);
    const [pickedDate, setPickedDate] = useState<string>('');
    const [dateError, setDateError] = useState<string>('');

    const handleJumpToDate = () => {
        if (!pickedDate) {
            setDateError('Please choose a date first.');
            return;
        }
        if (pickedDate < ARCHIVE_START_DATE || pickedDate > maxArchiveDate) {
            setDateError(`Choose a date between ${ARCHIVE_START_DATE} and ${maxArchiveDate}.`);
            return;
        }
        setDateError('');
        setArchiveModalOpen(false);
        onSelectDate(pickedDate);
    };

    const handleChooseRecent = (dateStr: string) => {
        setDateError('');
        setArchiveModalOpen(false);
        onSelectDate(dateStr);
    };

    const handleReturnToday = () => {
        setDateError('');
        setArchiveModalOpen(false);
        onPlayToday();
    };

    return (
        <Modal
            open={archiveModalOpen}
            onClose={() => setArchiveModalOpen(false)}
            aria-labelledby="archive-modal-title"
        >
            <Box className="archive-modal">
                <div className="archive-modal-header">
                    <h2 id="archive-modal-title">Daily Archive</h2>
                    <button
                        type="button"
                        className="archive-modal-close"
                        onClick={() => setArchiveModalOpen(false)}
                        aria-label="Close archive"
                    >
                        ×
                    </button>
                </div>

                <p className="archive-modal-desc">
                    Play any previous day's word (archive games do not affect daily streaks or stats).
                </p>

                <div className="archive-date-picker-row">
                    <input
                        type="date"
                        className="archive-date-input"
                        min={ARCHIVE_START_DATE}
                        max={maxArchiveDate}
                        value={pickedDate}
                        onChange={(e) => {
                            setPickedDate(e.target.value);
                            setDateError('');
                        }}
                        aria-label="Choose archive date"
                    />
                    <Button variant="outlined" onClick={handleJumpToDate}>
                        play date
                    </Button>
                </div>
                {dateError && <p className="archive-error">{dateError}</p>}

                <h3 className="archive-section-title">Recent Days</h3>
                <div className="archive-recent-grid">
                    {recentDates.map((dateStr) => {
                        const record = archiveCompletions[dateStr];
                        const isActive = activeArchiveDate === dateStr;
                        const statusClass = record
                            ? (record.outcome === 'correct' ? 'archive-day-won' : 'archive-day-done')
                            : '';
                        return (
                            <button
                                key={dateStr}
                                type="button"
                                className={`archive-day-btn ${statusClass} ${isActive ? 'archive-day-active' : ''}`}
                                onClick={() => handleChooseRecent(dateStr)}
                                title={dateStr}
                            >
                                <span className="archive-day-label">{formatShortDate(dateStr)}</span>
                                {record && (
                                    <span className="archive-day-badge">
                                        {record.outcome === 'correct' ? `${record.guesses}/6` : '×'}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                <div className="archive-footer-actions">
                    {activeArchiveDate && (
                        <Button variant="outlined" onClick={handleReturnToday}>
                            today's word
                        </Button>
                    )}
                    <Button variant="outlined" onClick={() => setArchiveModalOpen(false)}>
                        close
                    </Button>
                </div>
            </Box>
        </Modal>
    );
}
