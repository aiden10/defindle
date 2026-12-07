import { useState, useEffect, useCallback } from "react";
import { CHECK_TOKEN_URL, PROD_URL, CUSTOM_WORD_URL, GET_STATS_URL, UPDATE_STATS_URL } from "./constants";
import { Auth, DailyGameResult, PlayerStats } from "./types";
import { getUtcDateString, loadLocalStats, normalizeStatsPayload, saveLocalStats } from "./statsStorage";

export interface DailyWordPayload {
  word: string;
  definition: string[];
  examples: string[];
  date: string;
  today: string;
  isArchive: boolean;
}

export function useAuth() {
  const [auth, setAuth] = useState<Auth>({ loading: true, user: null });

  useEffect(() => {
    const token = localStorage.getItem("authToken");
    if (!token) return setAuth({ loading: false, user: null });

    fetch(CHECK_TOKEN_URL, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(d => setAuth({ loading: false, user: d.valid ? d.user : null }))
      .catch(() => setAuth({ loading: false, user: null }));
  }, []);

  return auth;
}

export function useCustomWord(base64Word: string | null) {
  const [data, setData] = useState<{ word: string; definition: string[]; examples: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!base64Word) {
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }

    const fetchCustomWord = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`${CUSTOM_WORD_URL}?word=${encodeURIComponent(base64Word)}`);
        if (!response.ok) {
          throw new Error(`Response status: ${response.status}`);
        }
        const json = await response.json();
        setData({
          word: json.word,
          definition: json.definition,
          examples: Array.isArray(json.examples) ? json.examples : []
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'An unknown error occurred');
      } finally {
        setLoading(false);
      }
    };

    fetchCustomWord();
  }, [base64Word]);

  return { data, error, loading };
}

export function useDailyWord(archiveDate: string | null, enabled: boolean = true) {
  const [data, setData] = useState<DailyWordPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(enabled);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const fetchDailyWord = async () => {
      setLoading(true);
      setError(null);
      try {
        const url = archiveDate
          ? `${PROD_URL}?date=${encodeURIComponent(archiveDate)}`
          : PROD_URL;
        const response = await fetch(url);
        if (!response.ok) {
          let message = `Response status: ${response.status}`;
          try {
            const errJson = await response.json();
            if (errJson.error) message = errJson.error;
          } catch {
            // Keep default message.
          }
          throw new Error(message);
        }
        const json = await response.json();
        const fallbackToday = getUtcDateString();
        const resolvedDate = typeof json.date === 'string' ? json.date : (archiveDate || fallbackToday);
        const resolvedToday = typeof json.today === 'string' ? json.today : fallbackToday;
        const isArchive = typeof json.isArchive === 'boolean'
          ? json.isArchive
          : Boolean(archiveDate && resolvedDate !== resolvedToday);

        if (!cancelled) {
          setData({
            word: json.word,
            definition: json.definition,
            examples: Array.isArray(json.examples) ? json.examples : [],
            date: resolvedDate,
            today: resolvedToday,
            isArchive
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'An unknown error occurred');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchDailyWord();
    return () => {
      cancelled = true;
    };
  }, [archiveDate, enabled]);

  return { data, error, loading };
}

export function useStats(setStats: (stats: PlayerStats) => void) {
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchStats = async () => {
      const token = localStorage.getItem("authToken");
      if (!token) {
        setStats(loadLocalStats());
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(GET_STATS_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token })
        });

        if (!response.ok) {
          throw new Error(`Response status: ${response.status}`);
        }

        const json = await response.json();
        const normalized = normalizeStatsPayload(json.stats);
        setStats(normalized);
        saveLocalStats(normalized);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'An unknown error occurred');
        setStats(loadLocalStats());
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, [setStats]);

  return { loading, error };
}

export function useUpdateStats(onStatsSynced?: (stats: PlayerStats) => void) {
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const submitDailyResult = useCallback(async (result: DailyGameResult) => {
    const token = localStorage.getItem("authToken");
    if (!token) {
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await fetch(UPDATE_STATS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          result: {
            date: result.date,
            outcome: result.outcome,
            incorrect_guesses: result.incorrectGuesses,
            total_guesses: result.totalGuesses,
            guessed_words: result.guessedWords ?? []
          }
        })
      });

      if (!response.ok) {
        throw new Error(`Response status: ${response.status}`);
      }

      const json = await response.json();
      if (json.updated_stats) {
        const synced = normalizeStatsPayload(json.updated_stats, result.date);
        saveLocalStats(synced);
        onStatsSynced?.(synced);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unknown error occurred');
      console.error("Failed to update stats:", err);
    } finally {
      setLoading(false);
    }
  }, [onStatsSynced]);

  return { submitDailyResult, loading, error };
}
