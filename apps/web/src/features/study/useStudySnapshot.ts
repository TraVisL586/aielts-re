import { useCallback, useEffect, useState } from "react";
import { studyApi, type Activity, type StudySnapshot } from "../../services/studyService";
import { useSession } from "../auth";

export interface StudyHubSnapshot {
  nextActivity: Activity | null;
  completedCount: number;
  totalWeekCount: number;
  /** Mục tiêu do người học tự đặt (không phải ước lượng năng lực). */
  targetBand: number | null;
  goalConfigured: boolean;
  hasProposal: boolean;
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
}

/** Tóm tắt tiến độ lộ trình cho Hub; chỉ gọi API khi đã đăng nhập tài khoản học viên/giáo viên. */
export function useStudySnapshot(): StudyHubSnapshot {
  const { status, identity } = useSession();
  const isAuthenticated = status === "learner";
  const ownerKey = identity?.actorId || identity?.username || identity?.displayName || status;

  const [snapshot, setSnapshot] = useState<StudySnapshot | null>(null);
  const [loading, setLoading] = useState(status === "loading" || isAuthenticated);
  const [error, setError] = useState("");

  const fetchSnapshot = useCallback(
    async (signal?: AbortSignal) => {
      if (!isAuthenticated) {
        setSnapshot(null);
        setError("");
        setLoading(status === "loading");
        return;
      }
      setLoading(true);
      setError("");
      try {
        const result = await studyApi<StudySnapshot>("", undefined, { signal });
        if (!signal?.aborted) setSnapshot(result);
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
    void fetchSnapshot(controller.signal);
    return () => controller.abort();
  }, [fetchSnapshot, ownerKey]);

  const applied = snapshot?.plans.find((plan) => plan.status === "applied");
  const proposed = snapshot?.plans.find((plan) => plan.status === "proposed");
  const ledgerMap = new Map((snapshot?.ledger || []).map((item) => [item.id, item]));

  const resolvedActivities = (applied?.activities || []).map((item) => ({
    ...item,
    status: ledgerMap.get(item.id)?.status || item.status,
  }));

  const nextActivity =
    resolvedActivities.find((item) => item.status === "in_progress") ||
    resolvedActivities.find((item) => item.status === "planned" && item.date >= (snapshot?.today || "")) ||
    null;

  const completedCount = resolvedActivities.filter((item) => item.status === "completed").length;

  return {
    nextActivity,
    completedCount,
    totalWeekCount: resolvedActivities.length,
    targetBand: snapshot?.goal?.target_band ?? null,
    goalConfigured: Boolean(snapshot?.goal),
    hasProposal: Boolean(proposed),
    loading,
    error,
    reload: () => fetchSnapshot(),
  };
}
