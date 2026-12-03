import { useEffect, useState } from "react";
import { History } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { useFocusMode } from "../../app/providers/FocusModeProvider";
import { Button, Dialog, EmptyState, PageHeader, SegmentedControl, formatBand, hasLicense } from "../../design-system";
import { speakingApi, type HistoryFilter, type HistoryPage, type Topic } from "../../services/speakingService";
import { loginHref, useSession } from "../auth";
import { useStudySnapshot } from "../study";
import { MockView, PracticeView } from "./SpeakingPractice";
import { HistoryView } from "./SpeakingResults";
import { SpeakingRoom } from "./SpeakingRoom";
import styles from "./Speaking.module.css";

const SPEAKING_MODES = [
  { value: "room", label: "Phòng luyện nói" },
  { value: "parts", label: "Ôn luyện từng Part" },
  { value: "mock", label: "Thi thử" },
] as const;

type SpeakingViewMode = (typeof SPEAKING_MODES)[number]["value"];

function LearnerGate({ next, description }: { next: string; description: string }) {
  const { status } = useSession();
  return (
    <EmptyState
      tier="solid"
      title={status === "teacher" ? "Dành cho tài khoản học viên" : "Đăng nhập để tiếp tục"}
      description={description}
      action={status === "guest" ? <Button to={loginHref(next)}>Đăng nhập</Button> : undefined}
    />
  );
}

export function SpeakingRoute() {
  const [params, setParams] = useSearchParams();
  const studyActivityId = params.get("study_activity")?.trim() || null;
  const assignedQuestionId = params.get("question")?.trim() || null;
  const mode = params.get("mode") === "mock" ? "mock" : "review";
  const legacyParts = ["parts", "practice", "library"].includes(params.get("mode") ?? "");
  const section = params.get("section");
  const { status, identity } = useSession();
  const reviewMode =
    legacyParts ||
    section === "parts" ||
    (Boolean(studyActivityId) && section !== "room") ||
    (section !== "room" && status === "guest")
      ? "parts"
      : "room";
  const learner = status === "learner";
  const { targetBand } = useStudySnapshot();
  const { active } = useFocusMode();
  const [topics, setTopics] = useState<Topic[]>([]);
  const [topicsLoading, setTopicsLoading] = useState(true);
  const [topicsError, setTopicsError] = useState("");
  const [request, setRequest] = useState(0);
  const [historyRequest, setHistoryRequest] = useState(0);
  const [history, setHistory] = useState<HistoryPage>();
  const [historyView, setHistoryView] = useState<{ filter: HistoryFilter; title: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setTopicsLoading(true);
    setTopicsError("");
    speakingApi
      .topics(controller.signal)
      .then(
        (loaded) => {
          if (!controller.signal.aborted)
            setTopics(loaded.filter((topic) => topic.source && hasLicense(topic.license)));
        },
        () => {
          if (!controller.signal.aborted) setTopicsError("Chưa tải được ngân hàng câu hỏi.");
        },
      )
      .finally(() => {
        if (!controller.signal.aborted) setTopicsLoading(false);
      });
    return () => controller.abort();
  }, [request]);

  useEffect(() => {
    setHistory(undefined);
  }, [identity?.actorId, learner]);

  useEffect(() => {
    if (!learner) return;
    const controller = new AbortController();
    speakingApi.history({ limit: 1 }, controller.signal).then(
      (page) => {
        if (!controller.signal.aborted) setHistory(page);
      },
      () => {
        if (!controller.signal.aborted) setHistory(undefined);
      },
    );
    return () => controller.abort();
  }, [historyRequest, identity?.actorId, learner]);

  const refreshHistory = () => setHistoryRequest((value) => value + 1);
  const retry = () => setRequest((value) => value + 1);
  const historyTitle = mode === "mock" ? "Lịch sử thi thử" : "Lịch sử bài thi";
  const historyCount = mode === "mock" ? history?.mock_total : history?.total;
  const next = `/speaking?${params}`;
  const activeMode: SpeakingViewMode = mode === "mock" ? "mock" : reviewMode;

  function selectSpeakingMode(nextMode: SpeakingViewMode) {
    if (nextMode === "mock") {
      setParams({
        mode: "mock",
        ...(studyActivityId ? { study_activity: studyActivityId } : {}),
        ...(assignedQuestionId ? { question: assignedQuestionId } : {}),
      });
      return;
    }
    setParams({
      mode: "review",
      section: nextMode,
      ...(studyActivityId ? { study_activity: studyActivityId } : {}),
      ...(nextMode === "parts" && assignedQuestionId ? { question: assignedQuestionId } : {}),
    });
  }

  let panel;
  if (status === "loading") panel = <p role="status">Đang kiểm tra phiên đăng nhập…</p>;
  else if (activeMode === "mock")
    panel = learner ? (
      <MockView targetBand={targetBand} onHistoryChange={refreshHistory} />
    ) : (
      <LearnerGate next={next} description="Đăng nhập bằng tài khoản học viên để bắt đầu hoặc khôi phục bài thi thử." />
    );
  else if (activeMode === "parts")
    panel = (
      <PracticeView
        topics={topics}
        topicsLoading={topicsLoading}
        topicsError={topicsError}
        retryTopics={retry}
        targetBand={targetBand}
        studyActivityId={studyActivityId}
        assignedQuestionId={assignedQuestionId}
        summaries={learner ? history?.summaries : undefined}
        onHistoryChange={refreshHistory}
        onTopicHistory={
          learner
            ? (topic, part) =>
                setHistoryView({
                  filter: { topic_id: topic.id, mode: "practice", part },
                  title: `${topic.title} · Part ${part}`,
                })
            : undefined
        }
      />
    );
  else
    panel = learner ? (
      <SpeakingRoom
        topics={topics}
        topicsLoading={topicsLoading}
        topicsError={topicsError}
        onRetryTopics={retry}
        targetBand={targetBand}
        onHistoryChange={refreshHistory}
      />
    ) : (
      <LearnerGate
        next={next}
        description="Phòng hội thoại cần tài khoản học viên. Bạn có thể dùng thử ở Ôn luyện từng Part."
      />
    );

  return (
    <div className={styles.workspace}>
      {!active && (
        <PageHeader
          title="Luyện nói IELTS"
          description="Luyện theo chủ đề và nhận góp ý cụ thể cho từng câu trả lời."
          actions={
            <div className={styles.headingActions}>
              {learner && targetBand !== null && <span>Mục tiêu tài khoản {formatBand(targetBand)}</span>}
              {learner && (
                <Button
                  variant="secondary"
                  aria-haspopup="dialog"
                  onClick={() =>
                    setHistoryView({
                      title: historyTitle,
                      filter: mode === "mock" ? { mode: "mock" } : {},
                    })
                  }
                >
                  <History size={17} aria-hidden="true" />
                  {historyTitle}
                  {historyCount !== undefined && ` (${historyCount})`}
                </Button>
              )}
            </div>
          }
          bottom={
            <SegmentedControl
              options={SPEAKING_MODES}
              value={activeMode}
              label="Chế độ Speaking"
              onChange={selectSpeakingMode}
            />
          }
        />
      )}
      <div className={styles.stack}>
        <div key={activeMode}>{panel}</div>
      </div>
      {historyView && learner && (
        <Dialog
          open
          title={historyView.title}
          onClose={() => setHistoryView(null)}
          className={styles.wideDialog}
          actions={
            <Button variant="secondary" onClick={() => setHistoryView(null)}>
              Đóng lịch sử
            </Button>
          }
        >
          <HistoryView filter={historyView.filter} targetBand={targetBand} />
        </Dialog>
      )}
    </div>
  );
}
