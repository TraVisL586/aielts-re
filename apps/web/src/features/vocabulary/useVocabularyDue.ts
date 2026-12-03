import { useCallback, useEffect, useState } from "react";
import { vocabApi, type Stats } from "../../services/vocabularyService";
import { useSession } from "../auth";

export interface VocabularyDueSnapshot {
  due: number;
  retentionRate: number | null;
  streakDays: number;
  activeCards: number;
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
}

/** Tóm tắt số thẻ đến hạn hôm nay cho Hub; chỉ gọi API khi đã đăng nhập. */
export function useVocabularyDue(): VocabularyDueSnapshot {
  const { status, identity } = useSession();
  const isAuthenticated = status === "learner";
  const ownerKey = identity?.actorId || identity?.username || identity?.displayName || status;

  const [due, setDue] = useState(0);
  const [retentionRate, setRetentionRate] = useState<number | null>(null);
  const [streakDays, setStreakDays] = useState(0);
  const [activeCards, setActiveCards] = useState(0);
  const [loading, setLoading] = useState(status === "loading" || isAuthenticated);
  const [error, setError] = useState("");

  const fetchStats = useCallback(
    async (signal?: AbortSignal) => {
      if (!isAuthenticated) {
        setDue(0);
        setRetentionRate(null);
        setStreakDays(0);
        setActiveCards(0);
        setError("");
        setLoading(status === "loading");
        return;
      }
      setLoading(true);
      setError("");
      try {
        const stats = await vocabApi<Stats>("/stats", undefined, {
          signal,
          silentUnauthorized: true,
        });
        if (signal?.aborted) return;
        setDue(stats.due || 0);
        setRetentionRate(stats.retention ?? null);
        setStreakDays(stats.streak_days || 0);
        setActiveCards(Math.max(0, (stats.total || 0) - (stats.paused || 0)));
      } catch (err) {
        if (signal?.aborted || (err instanceof DOMException && err.name === "AbortError")) return;
        setError((err as Error).message);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [isAuthenticated, status],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchStats(controller.signal);
    return () => controller.abort();
  }, [fetchStats, ownerKey]);

  const reload = useCallback(() => fetchStats(), [fetchStats]);

  return {
    due,
    retentionRate,
    streakDays,
    activeCards,
    loading,
    error,
    reload,
  };
}
