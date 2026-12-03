import { Clock3, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useFocusMode } from "../../../app/providers";
import {
  Button,
  Chip,
  ClayButton,
  compliance,
  ConfirmDialog,
  ErrorState,
  EstimateNotice,
  GlassSurface,
  IconButton,
  LoadingState,
  ProgressBar,
  SourceAttribution,
  StatusBadge,
  useMotion,
} from "../../../design-system";
import type { LearningLesson } from "../../../services/studyService";
import { loginHref, useSession } from "../../auth";
import { PanelConnectionNotice, usePanelSession } from "../../panel";
import { useStudyWriting } from "../../study";
import { WordSaver } from "../../vocabulary";
import { GradingPanel } from "../grading/GradingPanel";
import { PanelFlow } from "../grading/PanelFlow";
import { useWritingGrading } from "../grading/useWritingGrading";
import { WritingResult } from "../grading/WritingResult";
import { useWritingTimer } from "../useWritingTimer";
import { formatElapsed, isOvertime, recommendedWritingSeconds } from "../writingTimer";
import type { WritingRoom as Room } from "../writingRooms";
import { CriteriaGuide } from "./CriteriaGuide";
import { clearGuestDraft, readGuestDraft, saveGuestDraft } from "./guestDraft";
import { countWords, wordGuidance } from "./essayFacts";
import { WritingTeacherSubmission } from "./WritingTeacherSubmission";
import styles from "./WritingRoom.module.css";

export interface WritingRoomProps {
  room: Room;
  studyActivityId?: string;
  initialStudyLesson?: LearningLesson;
}

/**
 * Phòng viết (mẫu phòng tập trung): đề bài | bài làm, đồng hồ, bộ đếm từ tham khảo.
 * Bài theo lộ trình lưu nháp vào UC05. Các phòng khác giữ bài trong bộ nhớ trang.
 * Nộp bài qua /writing/runs; kết quả hiển thị trên đúng bản bài đã nộp.
 */
export function WritingRoom({ room, studyActivityId, initialStudyLesson }: WritingRoomProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { enter, exit } = useFocusMode();
  // Bài theo lộ trình lấy nháp từ UC05; phòng thường nhận lại bài khách đã giữ tạm trước khi đi đăng nhập.
  const [essay, setEssay] = useState(
    () => initialStudyLesson?.draft ?? (studyActivityId ? "" : (readGuestDraft(room.id, room.promptText) ?? "")),
  );
  const [confirmExit, setConfirmExit] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [savingAction, setSavingAction] = useState(false);
  const grading = useWritingGrading(room, { studyActivityId });
  const study = useStudyWriting(room.promptText, essay, setEssay, {
    activityId: studyActivityId,
    busy: grading.busy || grading.state.phase === "result",
    initialLesson: initialStudyLesson,
  });
  const session = usePanelSession();
  const account = useSession();
  const { reduced } = useMotion();
  const exitPath = studyActivityId ? `/study/learn/${encodeURIComponent(studyActivityId)}` : "/writing";
  const usePanelForSubmit = Boolean(!studyActivityId && session.expected);
  const phase = grading.state.phase;
  const unsaved = studyActivityId ? Boolean(study.context && study.context.draft !== essay) : Boolean(essay.trim());
  const guard = useRef({ unsaved, phase, busy: grading.busy });
  guard.current = { unsaved, phase, busy: grading.busy || savingAction };
  const editorId = useId();
  useEffect(() => clearGuestDraft(room.id), [room.id]);
  const promptTitleId = useId();

  const apiTaskType = room.taskType === "Task 1" ? "task1" : "task2";
  const allowedSeconds = recommendedWritingSeconds(apiTaskType);
  const { elapsedSeconds, status, pause, resume, restart, stop } = useWritingTimer(true, apiTaskType);
  const paused = status === "paused";
  const overtime = isOvertime(elapsedSeconds, allowedSeconds);
  const words = countWords(essay);
  const guidance = wordGuidance(apiTaskType, words);

  useEffect(() => {
    enter({
      title: `${room.taskType} · ${room.title}`,
      onExitRequest: () => {
        const { unsaved: current, phase: currentPhase, busy } = guard.current;
        if (busy || ((currentPhase === "writing" || currentPhase === "error") && current)) setConfirmExit(true);
        else navigate(exitPath);
      },
    });
    return () => exit();
  }, [enter, exit, exitPath, navigate, room.taskType, room.title]);

  async function saveLinkedDraft() {
    if (!studyActivityId || grading.busy || !unsaved) return true;
    setSavingAction(true);
    try {
      await study.flush();
      return true;
    } catch {
      return false;
    } finally {
      setSavingAction(false);
    }
  }

  const leave = async () => {
    setConfirmExit(false);
    if (studyActivityId && unsaved && !(await saveLinkedDraft())) return;
    grading.backToWriting();
    exit();
    navigate(exitPath);
  };

  const submit = async () => {
    setConfirmSubmit(false);
    if (studyActivityId && unsaved && !(await saveLinkedDraft())) return;
    // Khi gắn với buổi học UC05, luôn đi qua UC02 để backend xác nhận và cập nhật hoàn thành.
    void grading.submit(essay, stop(), usePanelForSubmit);
  };

  const goToLogin = (register: boolean) => {
    const submitted = grading.state.submission?.essay ?? essay;
    saveGuestDraft(room.id, room.promptText, submitted);
    const href = loginHref(location.pathname + location.search);
    grading.backToWriting();
    exit();
    navigate(register ? `${href}&auth=register` : href);
  };

  const backToEditing = () => {
    grading.backToWriting();
    resume();
  };

  const rewrite = () => {
    grading.backToWriting();
    setEssay("");
    restart();
  };

  const exitDialog = (
    <ConfirmDialog
      open={confirmExit}
      title="Rời phòng viết?"
      consequence={
        grading.busy
          ? "Bài đang được chấm. Rời phòng sẽ dừng theo dõi và bạn sẽ không xem được kết quả lượt này trên trang."
          : studyActivityId
            ? "Bản nháp sẽ được lưu vào buổi học trước khi bạn rời phòng."
            : "Bài đang viết chưa được lưu. Rời phòng sẽ xóa bài này và không thể khôi phục."
      }
      confirmLabel="Rời phòng"
      cancelLabel={grading.busy ? "Ở lại chờ kết quả" : "Ở lại viết tiếp"}
      onCancel={() => setConfirmExit(false)}
      onConfirm={leave}
    />
  );

  // Luôn render để giữ kết nối hội đồng (credential do người học nhập) suốt lượt chấm và nâng cấp.
  const connection = <PanelConnectionNotice struggling={session.struggling} onRetry={session.retry} />;

  if (studyActivityId && !study.context) {
    return study.error ? (
      <ErrorState
        title="Chưa tải được bản nháp Writing"
        message={study.error}
        onRetry={() => navigate(0)}
        secondaryAction={<Button to={exitPath}>Về buổi học</Button>}
      />
    ) : (
      <LoadingState layout="detail" label="Đang tải bài viết theo lộ trình…" />
    );
  }
  if (study.context && study.context.status !== "active") {
    return (
      <GlassSurface as="section" tier="solid" padding="lg" radius="xl">
        <h1 className={styles.title}>{room.title}</h1>
        <Button to={exitPath}>Về buổi học</Button>
      </GlassSurface>
    );
  }

  if (phase !== "writing" && grading.state.submission) {
    const submission = grading.state.submission;
    const attempt = grading.panel.panel ?? grading.panel.single;
    const canSendDraft =
      room.taskType === "Task 2" &&
      (phase === "error" || (phase === "panel" && (attempt?.phase === "error" || attempt?.phase === "expired")));
    return (
      <div className={styles.room}>
        {study.error ? <p role="alert">{study.error}</p> : null}
        <div className={styles.meta}>
          <Chip tone={room.taskType === "Task 1" ? "info" : "success"}>{room.taskType}</Chip>
          <h1 className={styles.title}>{room.title}</h1>
        </div>
        {connection}
        {phase === "panel" ? (
          <PanelFlow
            controller={grading.panel}
            connected={session.connected}
            title={`Kết quả ${room.taskType}`}
            onRewrite={rewrite}
          />
        ) : phase === "result" && grading.state.result ? (
          <WritingResult
            title={`Kết quả ${room.taskType}`}
            result={grading.state.result}
            essay={submission.essay}
            onRewrite={rewrite}
            extraActions={
              (account.status === "learner" && account.identity?.actorId) || studyActivityId ? (
                <>
                  {account.status === "learner" && account.identity?.actorId ? (
                    <Button to={"/reports?submission=" + encodeURIComponent(grading.state.result.run_id)}>
                      Xem bài trong báo cáo
                    </Button>
                  ) : null}
                  {studyActivityId ? (
                    <Button variant="secondary" to={exitPath}>
                      Quay lại buổi học
                    </Button>
                  ) : null}
                </>
              ) : undefined
            }
            notice={
              studyActivityId ? (
                <p>
                  Bài đã được chấm và gắn vào buổi học theo lộ trình. Quay lại buổi học để kiểm tra trạng thái hoàn
                  thành và kiểm điểm đích.
                </p>
              ) : (
                <p>
                  Môi trường này chưa cấu hình hội đồng chấm nên lượt này chấm thường, không nâng lên hội đồng được.
                </p>
              )
            }
          />
        ) : (
          <GradingPanel
            state={grading.state}
            progress={grading.progress}
            onStop={grading.stopFollowing}
            onResubmit={() => void grading.submit(submission.essay, submission.timeSpentSeconds, usePanelForSubmit)}
            onEdit={backToEditing}
            onLogin={goToLogin}
          />
        )}
        {canSendDraft && (
          <WritingTeacherSubmission
            prompt={submission.prompt}
            essay={submission.essay}
            elapsedSeconds={submission.timeSpentSeconds}
          />
        )}
        {exitDialog}
      </div>
    );
  }

  const promptTextNode = (
    <p className={styles.promptText} lang="en">
      {room.promptText}
    </p>
  );

  return (
    <div className={styles.room}>
      {connection}
      <div className={styles.workspace}>
        <GlassSurface
          as="section"
          tier="solid"
          padding="lg"
          radius="lg"
          className={styles.prompt}
          aria-labelledby={promptTitleId}
        >
          <div className={styles.meta}>
            <Chip tone={room.taskType === "Task 1" ? "info" : "success"}>{room.taskType}</Chip>
            <span className={styles.muted}>{room.source}</span>
          </div>
          <h1 id={promptTitleId} className={`${styles.title} ${!reduced ? styles.transitionTitle : ""}`}>
            {room.title}
          </h1>
          {account.status === "learner" ? <WordSaver>{promptTextNode}</WordSaver> : promptTextNode}
          {room.taskType === "Task 1" && room.imageSrc ? (
            <img
              className={`${styles.chart} ${!reduced ? styles.transitionChart : ""}`}
              src={room.imageSrc}
              alt={room.imageAlt || room.title}
            />
          ) : null}
          {room.dataTables?.map(({ title, unit, columns, rows }) => (
            <div key={title} className={styles.tableScroll} role="region" aria-label={title} tabIndex={0} lang="en">
              <table className={styles.dataTable}>
                <caption>
                  {title} ({unit})
                </caption>
                <thead>
                  <tr>
                    {columns.map((column) => (
                      <th key={column} scope="col">
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([label, ...values]) => (
                    <tr key={label}>
                      <th scope="row">{label}</th>
                      {values.map((value, index) => (
                        <td key={columns[index + 1]}>{value}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {room.attribution ? (
            <div className={styles.attribution}>
              <SourceAttribution
                source={room.attribution.creator}
                license={room.attribution.licenseName}
                href={room.attribution.sourceUrl}
              />
              {room.attribution.disclaimer ? <p>{room.attribution.disclaimer}</p> : null}
            </div>
          ) : null}
          <CriteriaGuide taskType={room.taskType} />
        </GlassSurface>

        <GlassSurface as="section" tier="solid" padding="lg" radius="lg" className={styles.essay} aria-label="Bài làm">
          <div className={styles.essayHead}>
            <h2 id={`${editorId}-title`} className={styles.essayTitle}>
              Bài làm của bạn
            </h2>
            <div className={styles.timer}>
              <span className={styles.clock} aria-label={`Thời gian đã viết ${formatElapsed(elapsedSeconds)}`}>
                <Clock3 size={16} aria-hidden="true" />
                <span aria-hidden="true">{formatElapsed(elapsedSeconds)}</span>
                <span className={styles.muted} aria-hidden="true">
                  / {allowedSeconds / 60} phút
                </span>
              </span>
              {paused ? <StatusBadge tone="info">Tạm dừng</StatusBadge> : null}
              {overtime ? <StatusBadge tone="warning">Quá thời gian gợi ý</StatusBadge> : null}
              <IconButton
                label={paused ? "Tiếp tục đồng hồ" : "Tạm dừng đồng hồ"}
                icon={paused ? <Play size={16} /> : <Pause size={16} />}
                variant="secondary"
                size="sm"
                onClick={paused ? resume : pause}
              />
              <IconButton
                label="Làm lại đồng hồ"
                icon={<RotateCcw size={16} />}
                variant="secondary"
                size="sm"
                onClick={restart}
              />
            </div>
          </div>

          <div className={styles.editorWrap}>
            <textarea
              id={editorId}
              aria-labelledby={`${editorId}-title`}
              className={styles.editor}
              value={essay}
              readOnly={paused || savingAction}
              aria-describedby={`${editorId}-count`}
              lang="en"
              spellCheck={false}
              placeholder="Bắt đầu viết bài luận Academic của bạn tại đây…"
              onChange={(event) => setEssay(event.target.value)}
            />
            {paused ? (
              <div className={styles.pausedOverlay} role="status">
                <p>Bài làm đang tạm dừng</p>
                <Button onClick={resume}>Tiếp tục</Button>
              </div>
            ) : null}
          </div>

          <div className={styles.counter} id={`${editorId}-count`}>
            <p className={styles.counterLine} aria-live="polite">
              <strong>
                {words} / {guidance.min} từ
              </strong>
              <span>{guidance.message}</span>
            </p>
            <ProgressBar value={words} max={guidance.min} label="Số từ so với độ dài tối thiểu" />
            <p className={styles.muted}>{compliance.WORD_COUNT_SOURCE}</p>
            {studyActivityId ? (
              study.error ? (
                <p role="alert">{study.error}</p>
              ) : (
                <p className={styles.muted} role="status">
                  {study.saving}
                </p>
              )
            ) : null}
          </div>
        </GlassSurface>
      </div>

      <GlassSurface as="footer" tier="panel" padding="md" radius="lg" className={styles.dock}>
        <EstimateNotice variant="compact" className={styles.dockNotice} />
        <div className={styles.dockActions}>
          {(() => {
            const submitDisabledReason = paused
              ? "Tiếp tục đồng hồ để nộp bài."
              : savingAction
                ? "Đang lưu bản nháp…"
                : account.status === "loading"
                  ? "Đang kiểm tra phiên đăng nhập…"
                  : usePanelForSubmit && !session.connected
                    ? "Đang kết nối hội đồng…"
                    : !essay.trim()
                      ? "Viết ít nhất một đoạn bài làm để mở nút nộp bài."
                      : null;
            return (
              <>
                {room.taskType === "Task 2" && (
                  <WritingTeacherSubmission
                    prompt={room.promptText}
                    essay={essay}
                    elapsedSeconds={elapsedSeconds}
                    disabled={paused || savingAction}
                  />
                )}
                {/* Chờ hội đồng tự kết nối xong để bài không lỡ rơi sang đường chấm thường. */}
                <div className={styles.submitStack}>
                  <ClayButton
                    disabled={Boolean(submitDisabledReason)}
                    aria-describedby={submitDisabledReason ? `${editorId}-submit-hint` : undefined}
                    onClick={() => setConfirmSubmit(true)}
                  >
                    Nộp bài để chấm
                  </ClayButton>
                  {submitDisabledReason ? (
                    <span id={`${editorId}-submit-hint`} className={styles.submitHint} role="status">
                      {submitDisabledReason}
                    </span>
                  ) : null}
                </div>
              </>
            );
          })()}
        </div>
      </GlassSurface>

      <ConfirmDialog
        open={confirmSubmit}
        title="Nộp bài để chấm?"
        consequence={`Bài ${words} từ sẽ được khóa và gửi chấm; đồng hồ dừng tại ${formatElapsed(elapsedSeconds)}. Bài đã nộp không sửa được trong lượt chấm này.`}
        confirmLabel="Nộp bài"
        cancelLabel="Viết tiếp"
        tone="neutral"
        onCancel={() => setConfirmSubmit(false)}
        onConfirm={submit}
      />
      {exitDialog}
    </div>
  );
}
