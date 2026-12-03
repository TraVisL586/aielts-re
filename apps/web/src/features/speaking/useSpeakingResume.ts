import { useEffect, useState } from "react";
import { useSession } from "../auth";
import { speakingApi, type SpeakingState } from "../../services/speakingService";

export function useSpeakingResume() {
  const { status } = useSession();
  const [state, setState] = useState<SpeakingState | null>(null);
  const [loading, setLoading] = useState(status === "learner");
  const [error, setError] = useState("");
  const [request, setRequest] = useState(0);

  useEffect(() => {
    if (status !== "learner") return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    speakingApi
      .currentMock(controller.signal)
      .then(
        (value) => {
          if (!controller.signal.aborted) setState(value);
        },
        () => {
          if (!controller.signal.aborted) setError("Chưa kiểm tra được bài thi đang dở.");
        },
      )
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [request, status]);

  return {
    state: status === "learner" ? state : null,
    loading: status === "learner" && loading,
    error,
    refresh: () => setRequest((value) => value + 1),
  };
}
