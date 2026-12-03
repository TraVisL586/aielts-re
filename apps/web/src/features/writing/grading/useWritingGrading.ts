import { useCallback, useEffect, useRef, useState } from "react";
import { compliance } from "../../../design-system";
import { ApiError, GUEST_TRIAL_EXHAUSTED_CODE } from "../../../services/http";
import { getTask1Preset } from "../../../services/writingService";
import type { WritingAssessment, WritingRequest } from "../../../types/writing";
import { usePanelRun, type PanelTransport } from "../../panel";
import { useWritingRun, type WritingRunTransport } from "../useWritingRun";
import type { WritingRoom } from "../writingRooms";
import { gradingErrorMessage } from "./gradingFacts";

/** "panel": bài đang/đã chấm qua UC07 (chấm đơn A, có thể nâng lên hội đồng); trạng thái chi tiết nằm ở `panel`. */
export type GradingPhase = "writing" | "grading" | "result" | "error" | "panel";

export interface Submission {
  /** Bản bài đúng như lúc nộp: offset dẫn chứng tính trên bản này, không phải bản đang sửa. */
  essay: string;
  prompt: string;
  timeSpentSeconds: number;
}

export interface GradingState {
  phase: GradingPhase;
  submission: Submission | null;
  result: WritingAssessment | null;
  error: string | null;
  /** Khách đã dùng hết lượt chấm Writing trên thiết bị này (429 guest_trial_exhausted từ backend). */
  trialExhausted?: boolean;
}

const IDLE: GradingState = { phase: "writing", submission: null, result: null, error: null };

function isTrialExhausted(error: unknown): boolean {
  return error instanceof ApiError && error.status === 429 && error.code.toLowerCase() === GUEST_TRIAL_EXHAUSTED_CODE;
}

const PRESET_ERROR = "Chưa dùng được dữ kiện từ ngân hàng đề. Bài viết của bạn vẫn được giữ. Hãy thử gửi chấm lại.";
const BUSY = ["submitting", "queued", "observing", "reconnecting"];

export interface GradingDeps {
  studyActivityId?: string;
  transport?: WritingRunTransport;
  panelTransport?: PanelTransport;
  loadPreset?: typeof getTask1Preset;
}

/**
 * Nộp bài theo hai đường:
 * - Chưa kết nối hội đồng: UC02 /api/v1/writing/runs (useWritingRun: idempotency, polling, reconnect).
 * - Đã kết nối hội đồng: UC07 chấm đơn A (usePanelRun.startSingle) để sau đó nâng lên hội đồng dùng lại A.
 * Đề Task 1 có sẵn gửi kèm context đã duyệt của nhóm (qua đúng API sẽ chấm); không khớp đề thì dừng, không chấm text-only.
 */
export function useWritingGrading(room: WritingRoom, deps: GradingDeps = {}) {
  const { progress, execute } = useWritingRun(deps.transport);
  const panel = usePanelRun(deps.panelTransport);
  const loadPreset = deps.loadPreset ?? getTask1Preset;
  const [state, setState] = useState<GradingState>(IDLE);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const { reset: resetPanel, startSingle } = panel;

  const submit = useCallback(
    async (essay: string, elapsedSeconds: number, viaPanel = false) => {
      active.current?.abort();
      resetPanel();
      const controller = new AbortController();
      active.current = controller;
      const submission: Submission = {
        essay,
        prompt: room.promptText,
        timeSpentSeconds: Math.min(86400, Math.max(0, Math.floor(elapsedSeconds))),
      };
      setState({ phase: "grading", submission, result: null, error: null });
      let loadingPreset = Boolean(room.presetId && room.taskType === "Task 1");
      try {
        let context: Pick<WritingRequest, "context_id" | "context_revision"> = {};
        if (room.confirmedContext) {
          // Đề tự soạn Task 1: context do người học đã xác nhận, tạo trên đúng API sẽ chấm.
          context = { context_id: room.confirmedContext.contextId, context_revision: room.confirmedContext.revision };
        } else if (loadingPreset && room.presetId) {
          const preset = await loadPreset(room.presetId, controller.signal, viaPanel);
          if (
            preset.source !== "preset" ||
            preset.preset_id !== room.presetId ||
            preset.status !== "confirmed" ||
            (preset.confirmation_kind !== "server_validated" && preset.confirmation_kind !== "group_reviewed") ||
            preset.validation_issues.length > 0 ||
            preset.prompt !== submission.prompt
          ) {
            throw new Error("Dữ kiện từ ngân hàng không khớp với đề bài.");
          }
          context = { context_id: preset.context_id, context_revision: preset.revision };
        }
        loadingPreset = false;
        const input: WritingRequest = {
          ...(deps.studyActivityId ? { study_activity_id: deps.studyActivityId } : {}),
          task_type: room.taskType === "Task 1" ? "task1" : "task2",
          prompt: submission.prompt,
          essay: submission.essay,
          time_spent_seconds: submission.timeSpentSeconds,
          ...context,
        };
        if (viaPanel) {
          if (active.current !== controller) return;
          active.current = null;
          setState({ phase: "panel", submission, result: null, error: null });
          // Tiến độ, lỗi, thử lại và nâng cấp do usePanelRun giữ theo lượt; trang không tự nộp lại.
          void startSingle(input);
          return;
        }
        const result = await execute(input, undefined, controller.signal);
        if (active.current !== controller) return;
        setState({ phase: "result", submission, result, error: null });
      } catch (error) {
        if (active.current !== controller) return;
        if (!controller.signal.aborted && isTrialExhausted(error)) {
          setState({
            phase: "error",
            submission,
            result: null,
            error: compliance.GUEST_TRIAL_EXHAUSTED,
            trialExhausted: true,
          });
          return;
        }
        const message = controller.signal.aborted
          ? "Đã dừng theo dõi lượt chấm. Bài viết của bạn vẫn được giữ; hệ thống không tự nộp lại."
          : loadingPreset
            ? PRESET_ERROR
            : gradingErrorMessage(error);
        setState({ phase: "error", submission, result: null, error: message });
      } finally {
        if (active.current === controller) active.current = null;
      }
    },
    [
      deps.studyActivityId,
      execute,
      loadPreset,
      resetPanel,
      room.confirmedContext,
      room.presetId,
      room.promptText,
      room.taskType,
      startSingle,
    ],
  );

  /** Dừng theo dõi: job đã nhận vẫn chạy trên server, trang không tự nộp lại. */
  const stopFollowing = useCallback(() => active.current?.abort(), []);

  /** Quay lại viết tiếp/sửa bài: bỏ lượt đang theo dõi mà không báo lỗi. */
  const backToWriting = useCallback(() => {
    const controller = active.current;
    active.current = null;
    controller?.abort();
    resetPanel();
    setState(IDLE);
  }, [resetPanel]);

  const busy =
    state.phase === "grading" ||
    (state.phase === "panel" &&
      [panel.single?.phase, panel.panel?.phase].some((phase) => phase !== undefined && BUSY.includes(phase)));

  return { state, progress, panel, busy, submit, stopFollowing, backToWriting };
}
