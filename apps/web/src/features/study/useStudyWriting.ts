import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { studyApi, type LearningLesson } from "../../services/studyService";

/**
 * Kiểu cấu trúc tối thiểu tương thích với `WritingAssessment` khi module UC02 hoàn tất port,
 * tránh tạo file lấn sân `types/writing.ts` trong đợt UC05/UC06.
 */
export interface StudyWritingEvidence {
  start_char: number;
  end_char: number;
  quote: string;
}

export interface StudyWritingCriterion {
  criterion: string;
  band: number;
  descriptor_refs: string[];
  evidence: StudyWritingEvidence[];
}

export interface StudyWritingAssessment {
  status: "success";
  run_id: string;
  task_type: "task1" | "task2";
  word_count: number;
  overall_band: number;
  criteria: StudyWritingCriterion[];
  [key: string]: unknown;
}

const COMMON_CRITERIA = ["Coherence and Cohesion", "Lexical Resource", "Grammatical Range and Accuracy"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidBand(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 9;
}

function isStudyEvidence(value: unknown, essay: string): value is StudyWritingEvidence {
  return (
    isRecord(value) &&
    typeof value.start_char === "number" &&
    typeof value.end_char === "number" &&
    value.start_char >= 0 &&
    value.end_char <= essay.length &&
    typeof value.quote === "string" &&
    essay.slice(value.start_char, value.end_char) === value.quote &&
    essay.indexOf(value.quote) === value.start_char
  );
}

export function isStudyWritingAssessment(
  value: unknown,
  expectedTaskType: "task1" | "task2",
  submittedEssay: string,
): value is StudyWritingAssessment {
  if (!isRecord(value)) return false;
  const taskCriterion = expectedTaskType === "task1" ? "Task Achievement" : "Task Response";
  const requiredCriteria = [taskCriterion, ...COMMON_CRITERIA];
  const criterionCodes = [expectedTaskType === "task1" ? "TA" : "TR", "CC", "LR", "GRA"];
  const taskPrefix = expectedTaskType === "task1" ? "T1_" : "T2_";

  return (
    value.status === "success" &&
    typeof value.run_id === "string" &&
    value.run_id.trim().length > 0 &&
    value.task_type === expectedTaskType &&
    typeof value.word_count === "number" &&
    Number.isInteger(value.word_count) &&
    value.word_count >= 0 &&
    isValidBand(value.overall_band) &&
    Array.isArray(value.criteria) &&
    value.criteria.length === requiredCriteria.length &&
    value.criteria.every(
      (item, index) =>
        isRecord(item) &&
        item.criterion === requiredCriteria[index] &&
        isValidBand(item.band) &&
        Array.isArray(item.descriptor_refs) &&
        item.descriptor_refs.every(
          (ref) => typeof ref === "string" && ref.startsWith(`${taskPrefix}${criterionCodes[index]}_`),
        ) &&
        Array.isArray(item.evidence) &&
        item.evidence.every((ev) => isStudyEvidence(ev, submittedEssay)),
    )
  );
}

export function useStudyWriting(
  prompt: string,
  essay: string,
  setEssay: (value: string) => void,
  {
    activityId,
    busy,
    initialLesson,
    setResult,
    setSubmitted,
  }: {
    activityId?: string;
    busy: boolean;
    initialLesson?: LearningLesson;
    setResult?: (value: StudyWritingAssessment) => void;
    setSubmitted?: (value: string) => void;
  },
) {
  const practiceTurn = useRef<{ answer: string; id: string } | null>(null);
  const navigate = useNavigate();
  const [context, setContext] = useState<LearningLesson | null>(initialLesson ?? null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState("");
  const latest = useRef<LearningLesson | null>(initialLesson ?? null);
  const serial = useRef<Promise<void> | null>(null);
  const text = useRef(essay);
  text.current = essay;

  useEffect(() => {
    if (!activityId || initialLesson) return undefined;
    let alive = true;
    void studyApi<LearningLesson>("/learning/" + encodeURIComponent(activityId))
      .then((value) => {
        if (!alive) return;
        if (
          (value.format !== "essay" && value.format !== "practice") ||
          (value.format === "essay" && value.activity.prompt !== prompt) ||
          (!["active", "completed"].includes(value.status) && !(value.status === "planned" && !value.can_start))
        ) {
          throw new Error("Buổi học không khớp phòng Writing. Hãy mở từ lộ trình.");
        }
        latest.current = value;
        setContext(value);
        setEssay(value.draft);
        if (value.assessment && isStudyWritingAssessment(value.assessment, "task2", value.draft)) {
          setResult?.(value.assessment);
          setSubmitted?.(value.draft);
        }
      })
      .catch((e) => {
        if (alive) setError((e as Error).message);
      });
    return () => {
      alive = false;
    };
  }, [activityId, initialLesson, prompt, setEssay, setResult, setSubmitted]);

  async function flush() {
    while (serial.current) await serial.current;
    const value = latest.current;
    if (!activityId || !value || value.status !== "active" || text.current === value.draft) return;
    const draft = text.current;
    const task = (async () => {
      setSaving("Đang lưu bản nháp…");
      try {
        const result = await studyApi<LearningLesson>("/learning/" + encodeURIComponent(activityId) + "/draft", {
          version: value.version,
          answer: draft,
        });
        latest.current = result;
        setContext(result);
        setSaving("Đã lưu bản nháp");
        setError("");
      } catch (e) {
        const current = await studyApi<LearningLesson>("/learning/" + encodeURIComponent(activityId)).catch(() => null);
        if (current && current.draft === draft) {
          latest.current = current;
          setContext(current);
          setSaving("Đã lưu bản nháp");
          setError("");
          return;
        }
        setSaving("Chưa lưu bản nháp");
        setError((e as Error).message);
        throw e;
      }
    })();
    serial.current = task;
    try {
      await task;
    } finally {
      serial.current = null;
    }
  }

  useEffect(() => {
    if (!activityId || busy || !context || essay === context.draft || context.status === "completed") return undefined;
    const timer = window.setTimeout(() => {
      void flush().catch((e) => setError((e as Error).message));
    }, 1200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [essay, context?.version, busy, activityId]);

  useEffect(() => {
    if (!activityId) return undefined;
    const prevent = (event: BeforeUnloadEvent) => {
      if ((latest.current && text.current !== latest.current.draft) || busy) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const leave = (event: MouseEvent) => {
      if (
        busy ||
        !latest.current ||
        text.current === latest.current.draft ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey
      ) {
        return;
      }
      const link = (event.target as HTMLElement).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || new URL(link.href).origin !== window.location.origin) return;
      event.preventDefault();
      event.stopPropagation();
      const target = new URL(link.href);
      void flush()
        .then(() => navigate(target.pathname + target.search))
        .catch((e) => setError("Chưa lưu bản nháp: " + (e as Error).message));
    };
    window.addEventListener("beforeunload", prevent);
    document.addEventListener("click", leave, true);
    return () => {
      window.removeEventListener("beforeunload", prevent);
      document.removeEventListener("click", leave, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activityId, busy, navigate]);

  async function reconcile() {
    if (!activityId) return;
    const value = await studyApi<LearningLesson>("/learning/" + encodeURIComponent(activityId));
    latest.current = value;
    setContext(value);
  }

  async function submitPractice(allowIncompleteFocus = false) {
    await flush();
    const value = latest.current;
    if (!value || !activityId) throw new Error("Chưa tải buổi học.");
    const turnKey = `${allowIncompleteFocus ? 1 : 0}:${text.current}`;
    if (practiceTurn.current?.answer !== turnKey) {
      practiceTurn.current = { answer: turnKey, id: crypto.randomUUID() };
    }
    const result = await studyApi<LearningLesson>("/learning/" + encodeURIComponent(activityId) + "/submit", {
      version: value.version,
      answer: text.current,
      request_id: practiceTurn.current.id,
      allow_incomplete_focus: allowIncompleteFocus,
    });
    latest.current = result;
    setContext(result);
    practiceTurn.current = null;
    return result;
  }

  async function checkFocus() {
    if (!activityId || !latest.current?.focus) return;
    try {
      const value = await studyApi<LearningLesson>("/learning/" + encodeURIComponent(activityId) + "/check-focus", {});
      latest.current = value;
      setContext(value);
      setError("");
    } catch (e) {
      setError("Bài đã được chấm và lưu; chưa kiểm chứng được điểm đích: " + (e as Error).message);
    }
  }

  return { activityId, context, error, saving, flush, reconcile, submitPractice, checkFocus };
}
