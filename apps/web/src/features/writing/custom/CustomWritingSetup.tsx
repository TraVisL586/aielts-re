import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useFocusMode } from "../../../app/providers";
import {
  Button,
  ClayButton,
  ConfirmDialog,
  EstimateNotice,
  Field,
  GlassSurface,
  Input,
  SegmentedControl,
  Textarea,
} from "../../../design-system";
import { confirmTask1Context, uploadTask1Context } from "../../../services/writingService";
import type { Task1ContextResponse, Task1VisualData } from "../../../types/writing";
import { PanelConnectionNotice, usePanelSession } from "../../panel";
import { gradingErrorMessage } from "../grading/gradingFacts";
import { WritingAce } from "../WritingAce";
import styles from "./CustomWriting.module.css";
import { Task1ContextReview } from "./Task1ContextReview";

export interface CustomPrompt {
  taskType: "Task 1" | "Task 2";
  promptText: string;
  image?: File;
  context?: { contextId: string; revision: number };
}

/** Giới hạn của backend (vision/image_limits.py, WritingRequest.prompt). */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_PROMPT_CHARS = 10000;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

export interface CustomWritingServices {
  upload?: typeof uploadTask1Context;
  confirm?: typeof confirmTask1Context;
}

export interface CustomWritingSetupProps {
  onStart: (prompt: CustomPrompt) => void;
  services?: CustomWritingServices;
}

/**
 * Soạn đề tự chọn. Task 1 phải có ảnh đề; máy đọc dữ kiện từ ảnh và người học xác nhận trước khi viết.
 * Context được tạo trên đúng API sẽ chấm (hội đồng nếu môi trường có hội đồng), nên phải chờ kết nối xong.
 */
export function CustomWritingSetup({ onStart, services = {} }: CustomWritingSetupProps) {
  const upload = services.upload ?? uploadTask1Context;
  const confirm = services.confirm ?? confirmTask1Context;
  const navigate = useNavigate();
  const { enter, exit } = useFocusMode();
  const session = usePanelSession();
  const [taskType, setTaskType] = useState<CustomPrompt["taskType"]>("Task 2");
  const [promptText, setPromptText] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [context, setContext] = useState<Task1ContextResponse | null>(null);
  const [draft, setDraft] = useState<Task1VisualData | null>(null);
  const [busy, setBusy] = useState<"upload" | "confirm" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const active = useRef<AbortController | null>(null);
  const dirty = useRef(false);
  dirty.current = Boolean(promptText.trim() || image);
  useEffect(() => () => active.current?.abort(), []);

  useEffect(() => {
    enter({
      title: "Đề tự soạn",
      onExitRequest: () => (dirty.current ? setConfirmExit(true) : navigate("/writing")),
    });
    return () => exit();
  }, [enter, exit, navigate]);

  const trimmed = promptText.trim();
  const promptError = promptText.length > MAX_PROMPT_CHARS ? `Đề dài quá ${MAX_PROMPT_CHARS} ký tự.` : null;
  const panelReady = !session.expected || session.connected;
  const contextConfirmed = context?.status === "confirmed";
  const canStart = Boolean(trimmed) && !promptError && !busy && (taskType === "Task 2" || contextConfirmed);

  // Đổi đề hay ảnh thì dữ kiện cũ không còn khớp: bỏ để đọc lại.
  const resetContext = () => {
    active.current?.abort();
    active.current = null;
    setContext(null);
    setDraft(null);
    setBusy(null);
    setError(null);
  };

  const pickImage = (file: File | null) => {
    resetContext();
    setImage(null);
    setImageError(null);
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) setImageError("Chỉ nhận ảnh PNG, JPEG hoặc WebP.");
    else if (file.size > MAX_IMAGE_BYTES) setImageError("Ảnh lớn hơn 5 MB. Hãy chọn ảnh nhỏ hơn.");
    else setImage(file);
  };

  const run = async (kind: "upload" | "confirm", work: (signal: AbortSignal) => Promise<Task1ContextResponse>) => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setBusy(kind);
    setError(null);
    try {
      const next = await work(controller.signal);
      if (active.current !== controller) return;
      setContext(next);
      setDraft(next.data);
    } catch (failure) {
      if (active.current !== controller) return;
      setError(
        kind === "upload"
          ? `Chưa đọc được dữ kiện từ ảnh. ${gradingErrorMessage(failure)}`
          : `Chưa xác nhận được dữ kiện. ${gradingErrorMessage(failure)}`,
      );
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(null);
      }
    }
  };

  const readImage = () => {
    if (!image || !trimmed) return;
    void run("upload", (signal) => upload(trimmed, image, signal, session.expected));
  };

  const confirmContext = () => {
    if (!context || !draft) return;
    void run("confirm", (signal) => confirm(context.context_id, context.revision, draft, signal, session.expected));
  };

  const start = () => {
    if (!canStart) return;
    if (taskType === "Task 1" && context && image) {
      // Bài chấm dùng đúng đề đã gắn với dữ kiện ảnh.
      onStart({
        taskType,
        promptText: context.prompt,
        image,
        context: { contextId: context.context_id, revision: context.revision },
      });
      return;
    }
    onStart({ taskType, promptText: trimmed });
  };

  return (
    <div className={styles.setup}>
      <PanelConnectionNotice struggling={session.struggling} onRetry={session.retry} />
      <GlassSurface
        as="section"
        tier="solid"
        padding="lg"
        radius="lg"
        className={styles.form}
        aria-labelledby="custom-title"
      >
        <WritingAce phase="resting">ACE giúp bạn kiểm tra đề trước khi vào phòng viết.</WritingAce>
        <div>
          <h1 id="custom-title" className={styles.title}>
            Soạn đề của bạn
          </h1>
          <p className={styles.muted}>
            Dán đề Writing Academic bạn muốn luyện. Đề và ảnh chỉ dùng cho lượt này, không được lưu.
          </p>
        </div>

        <SegmentedControl
          label="Loại đề"
          options={[
            { value: "Task 1", label: "Task 1" },
            { value: "Task 2", label: "Task 2" },
          ]}
          value={taskType}
          onChange={(value) => {
            resetContext();
            setTaskType(value);
          }}
        />

        <Field
          label="Đề bài"
          required
          error={promptError}
          hint={taskType === "Task 1" ? "Chép đúng câu lệnh đi kèm ảnh." : "Chép đúng câu lệnh Task 2."}
        >
          <Textarea
            autoResize
            rows={5}
            lang="en"
            value={promptText}
            onChange={(event) => {
              if (context) resetContext();
              setPromptText(event.target.value);
            }}
          />
        </Field>

        {taskType === "Task 1" ? (
          <div className={styles.imageStep}>
            <Field
              label="Ảnh đề Task 1"
              required
              error={imageError}
              hint="PNG, JPEG hoặc WebP, tối đa 5 MB. Ảnh và đề được gửi tới nhà cung cấp model đã cấu hình để đọc dữ kiện."
            >
              <Input
                type="file"
                accept={IMAGE_TYPES.join(",")}
                onChange={(event) => pickImage(event.target.files?.[0] ?? null)}
              />
            </Field>
            {!context ? (
              <div className={styles.actionRow}>
                <Button disabled={!image || !trimmed || Boolean(busy) || !panelReady} onClick={readImage}>
                  {busy === "upload" ? "Đang đọc dữ kiện…" : "Đọc dữ kiện từ ảnh"}
                </Button>
                {!panelReady ? (
                  <span className={styles.muted} role="status">
                    Đang kết nối hội đồng…
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </GlassSurface>

      {taskType === "Task 1" && context && draft ? (
        <Task1ContextReview
          context={context}
          draft={draft}
          busy={busy === "confirm"}
          onChange={setDraft}
          onConfirm={confirmContext}
        />
      ) : null}

      <GlassSurface as="footer" tier="panel" padding="md" radius="lg" className={styles.dock}>
        <EstimateNotice variant="compact" />
        <div className={styles.actionRow}>
          {taskType === "Task 1" && !contextConfirmed ? (
            <span className={styles.muted}>Xác nhận dữ kiện ảnh trước khi viết.</span>
          ) : null}
          <ClayButton disabled={!canStart} onClick={start}>
            Bắt đầu viết
          </ClayButton>
        </div>
      </GlassSurface>

      <ConfirmDialog
        open={confirmExit}
        title="Rời trang soạn đề?"
        consequence="Đề và ảnh bạn vừa nhập chưa được lưu. Rời trang sẽ xóa và không thể khôi phục."
        confirmLabel="Rời trang"
        cancelLabel="Ở lại"
        onCancel={() => setConfirmExit(false)}
        onConfirm={() => {
          setConfirmExit(false);
          exit();
          navigate("/writing");
        }}
      />
    </div>
  );
}
