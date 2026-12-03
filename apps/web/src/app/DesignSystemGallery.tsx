import { Mic, Plus } from "lucide-react";
import { useState } from "react";
import { Mascot, type MascotState } from "../brand";
import {
  AgentProgress,
  Button,
  Chip,
  ChoiceChip,
  ClayButton,
  ConfirmDialog,
  DemoDataNotice,
  EmptyState,
  ErrorState,
  EstimateLabel,
  EstimateNotice,
  Field,
  GlassSurface,
  IconButton,
  Input,
  LoadingState,
  NotImplemented,
  PageHeader,
  PendingReviewNotice,
  ProgressBar,
  SegmentedControl,
  Select,
  Sheet,
  SourceAttribution,
  StatusBadge,
  Tabs,
  Textarea,
  Toast,
  WorkspaceScroll,
  type Tone,
} from "../design-system";
import styles from "./DesignSystemGallery.module.css";

const TONES: Tone[] = ["neutral", "info", "success", "warning", "danger", "ai"];
const MASCOT_STATES: MascotState[] = [
  "static",
  "idle",
  "thinking",
  "searching",
  "listening",
  "speaking",
  "celebrate",
  "encourage",
  "error",
];

/** Route /__ds (chỉ khi vite dev). Hiển thị primitive ở các biến thể; DS owner bổ sung khi thêm component. */
export function DesignSystemGallery() {
  const [tab, setTab] = useState<"a" | "b" | "c">("a");
  const [mode, setMode] = useState<"review" | "mock">("review");
  const [chip, setChip] = useState(true);
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState(false);

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="DEV · Design System"
        title="Gallery primitive"
        description="Khung API cho các module."
        bottom={
          <SegmentedControl
            label="Chế độ xem"
            value={mode}
            onChange={setMode}
            options={[
              { value: "review", label: "Tất cả" },
              { value: "mock", label: "Chỉ token" },
            ]}
          />
        }
      />

      <GlassSurface tier="panel" padding="lg" className={styles.section}>
        <h2>Nút</h2>
        <div className={styles.row}>
          <ClayButton>Nộp bài</ClayButton>
          <ClayButton tone="coral">Đăng ký miễn phí</ClayButton>
          <ClayButton loading>Đang chấm</ClayButton>
          <Button>Phụ</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Xóa</Button>
          <IconButton label="Thêm" icon={<Plus size={18} />} variant="secondary" />
          <IconButton label="Ghi âm" icon={<Mic size={18} />} />
        </div>
      </GlassSurface>

      <GlassSurface tier="panel" padding="lg" className={styles.section}>
        <h2>Form</h2>
        <div className={styles.grid}>
          <Field label="Tên đăng nhập" hint="Chữ thường, không dấu" required>
            <Input placeholder="vd: hocvien01" />
          </Field>
          <Field label="Mật khẩu" error="Mật khẩu chưa đúng.">
            <Input type="password" />
          </Field>
          <Field label="Band mục tiêu">
            <Select defaultValue="6.5">
              <option>6.0</option>
              <option>6.5</option>
              <option>7.0</option>
            </Select>
          </Field>
          <Field label="Ghi chú">
            <Textarea autoResize />
          </Field>
        </div>
      </GlassSurface>

      <GlassSurface tier="panel" padding="lg" className={styles.section}>
        <h2>Chọn và điều hướng</h2>
        <Tabs
          label="Ví dụ tab"
          value={tab}
          onChange={setTab}
          items={[
            { value: "a", label: "Sổ tay" },
            { value: "b", label: "Ôn tập" },
            { value: "c", label: "Khám phá", disabled: true },
          ]}
        />
        <div className={styles.row}>
          <SegmentedControl
            label="Chế độ Speaking"
            value={mode}
            onChange={setMode}
            options={[
              { value: "review", label: "Ôn tập" },
              { value: "mock", label: "Thi thử" },
            ]}
          />
          <div role="group" aria-label="Lọc tiêu chí" className={styles.row}>
            <ChoiceChip pressed={chip} onClick={() => setChip((v) => !v)}>
              Coherence
            </ChoiceChip>
            <Chip tone="info">Task 2</Chip>
          </div>
        </div>
      </GlassSurface>

      <GlassSurface tier="panel" padding="lg" className={styles.section}>
        <h2>Trạng thái và tuân thủ</h2>
        <div className={styles.row}>
          {TONES.map((tone) => (
            <StatusBadge key={tone} tone={tone}>
              {tone}
            </StatusBadge>
          ))}
        </div>
        <div className={styles.row}>
          <EstimateLabel value={6.5} kind="ai" caption="Band tổng" size="lg" />
          <EstimateLabel value={7} kind="teacher-approved" caption="Band tổng" />
          <NotImplemented inline label="Xuất PDF" />
        </div>
        <EstimateNotice />
        <PendingReviewNotice />
        <DemoDataNotice scope="Lộ trình" />
        <SourceAttribution source="Ví dụ nguồn mở" author="Nhóm 11" license="CC BY 4.0" />
        <ProgressBar value={42} label="Tiến độ tuần" />
        <NotImplemented label="Danh sách học viên" />
      </GlassSurface>

      <GlassSurface tier="panel" padding="lg" className={styles.section}>
        <h2>Lớp phủ &amp; Thông báo</h2>
        <div className={styles.row}>
          <Button onClick={() => setSheet(true)}>Mở Sheet</Button>
          <Button variant="danger" onClick={() => setConfirm(true)}>
            Xóa lịch sử học
          </Button>
        </div>
        <Toast
          tone="success"
          message="Đã lưu mục vào sổ tay."
          action={{ label: "Hoàn tác", onClick: () => undefined }}
          onDismiss={() => undefined}
        />
        <Sheet open={sheet} onClose={() => setSheet(false)} title="Writing" description="Xem trước module">
          <p>Nội dung sheet.</p>
        </Sheet>
        <ConfirmDialog
          open={confirm}
          onCancel={() => setConfirm(false)}
          onConfirm={() => setConfirm(false)}
          title="Xóa toàn bộ lịch sử học?"
          consequence="Bài làm, kết quả chấm và lộ trình sẽ bị xóa vĩnh viễn. Không thể hoàn tác."
          confirmLabel="Xóa vĩnh viễn"
          requireText="XOA"
        />
      </GlassSurface>

      <GlassSurface tier="panel" padding="lg" className={styles.section}>
        <h2>Trạng thái &amp; Vùng cuộn</h2>
        <div className={styles.grid}>
          <LoadingState delayMs={0} />
          <LoadingState delayMs={0} layout="cards" label="Khung xương thẻ…" />
          <AgentProgress
            title="Đang chấm bài"
            status="Đang đối chiếu dẫn chứng…"
            steps={[
              { id: "count", label: "Đếm từ", status: "done" },
              { id: "grade", label: "Chấm tiêu chí", status: "running" },
            ]}
          />
          <EmptyState
            title="Chưa có thẻ đến hạn"
            description="Bạn đã hoàn thành các thẻ cần ôn hôm nay."
            action={<Button>Khám phá chủ đề</Button>}
            illustration={<Mascot state="idle" size={56} decorative />}
          />
          <ErrorState
            message="Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại."
            onRetry={() => undefined}
            illustration={<Mascot state="error" size={56} decorative />}
          />
        </div>
        <WorkspaceScroll label="Vùng danh sách mẫu" scrollKey="ds-gallery">
          <p>Nội dung cuộn độc lập nhận focus bằng bàn phím (Tab).</p>
        </WorkspaceScroll>
      </GlassSurface>

      <GlassSurface tier="solid" padding="lg" className={styles.section}>
        <h2>Mascot ACE</h2>
        <div className={styles.row}>
          {MASCOT_STATES.map((state) => (
            <figure key={state} className={styles.mascot}>
              <Mascot state={state} size={88} decorative />
              <figcaption>{state}</figcaption>
            </figure>
          ))}
          <figure className={styles.mascot}>
            <Mascot variant="examiner" size={120} decorative />
            <figcaption>examiner</figcaption>
          </figure>
          <figure className={styles.mascot}>
            <Mascot state="idle" gaze="look-mid" size={88} decorative />
            <figcaption>gaze: look-mid</figcaption>
          </figure>
          <figure className={styles.mascot}>
            <Mascot state="static" gaze="cover" size={88} decorative />
            <figcaption>gaze: cover</figcaption>
          </figure>
        </div>
      </GlassSurface>
    </div>
  );
}
