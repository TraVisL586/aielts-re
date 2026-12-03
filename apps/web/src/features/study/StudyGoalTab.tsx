import { ArrowRight, CalendarDays, Lock, Pencil, Sparkles } from "lucide-react";
import { useEffect, useState, type RefObject } from "react";
import { Button, ClayButton, Field, GlassSurface, Input } from "../../design-system";
import type { Plan, StudySnapshot } from "../../services/studyService";
import styles from "./StudyGoalTab.module.css";
import { validateGoalSummary } from "./studyPresentation";

const DAYS = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ nhật"];

export interface StudyGoalFeedback {
  kind: "saving" | "success" | "error" | "info";
  text: string;
}

export interface StudyGoalTabProps {
  data: StudySnapshot;
  current: Plan | undefined;
  band: string;
  setBand: (v: string) => void;
  exam: string;
  setExam: (v: string) => void;
  minutes: string;
  setMinutes: (v: string) => void;
  timeBasis: "daily" | "weekly";
  setTimeBasis: (v: "daily" | "weekly") => void;
  dailyMinutes: string;
  setDailyMinutes: (v: string) => void;
  studyCue: string;
  setStudyCue: (v: string) => void;
  studyDays: number[];
  setStudyDays: (v: number[]) => void;
  sessionMinutes: string;
  setSessionMinutes: (v: string) => void;
  busy: boolean;
  goalFeedback: StudyGoalFeedback | null;
  setGoalFeedback: (v: StudyGoalFeedback | null) => void;
  goalFeedbackRef: RefObject<HTMLDivElement>;
  onSave: () => void;
  onResetForm: () => void;
  onReloadGoal: () => void;
  onViewPlan: () => void;
  onProposeFromGoal: () => void;
}

/** Tab thiết lập mục tiêu do người học tự đặt (ngày thi, quỹ giờ, ngày học và độ dài buổi). */
export function StudyGoalTab({
  data,
  current,
  band,
  setBand,
  exam,
  setExam,
  minutes,
  setMinutes,
  timeBasis,
  setTimeBasis,
  dailyMinutes,
  setDailyMinutes,
  studyCue,
  setStudyCue,
  studyDays,
  setStudyDays,
  sessionMinutes,
  setSessionMinutes,
  busy,
  goalFeedback,
  setGoalFeedback,
  goalFeedbackRef,
  onSave,
  onResetForm,
  onReloadGoal,
  onViewPlan,
  onProposeFromGoal,
}: StudyGoalTabProps) {
  const savedGoalStatus = validateGoalSummary(data.goal, data.today);
  const hasLockedGoal = Boolean(data.goal && savedGoalStatus.valid);
  const [editing, setEditing] = useState(() => !hasLockedGoal);

  useEffect(() => {
    if (!hasLockedGoal) setEditing(true);
  }, [hasLockedGoal]);

  useEffect(() => {
    if (goalFeedback?.kind === "success" && hasLockedGoal) {
      setEditing(false);
    }
  }, [goalFeedback?.kind, hasLockedGoal]);

  return (
    <div className={styles.goalLayout}>
      <GlassSurface as="section" tier="panel" radius="xl" padding="lg" className={styles.panel}>
        <div>
          <span className={styles.eyebrow}>MỤC TIÊU BẠN ĐẶT</span>
          <h2>Đặt mục tiêu vừa với thời gian của bạn</h2>
          <p className={styles.muted}>
            Ngày thi và quỹ giờ giúp giới hạn kế hoạch thực tế. Band mục tiêu là thông tin bạn đặt để định hướng lộ
            trình, không phải ước lượng hay cam kết điểm thi.
          </p>
        </div>

        <form
          aria-label="Thiết lập mục tiêu học tập"
          aria-busy={goalFeedback?.kind === "saving"}
          className={styles.form}
          onInvalidCapture={(e) => {
            const input = e.target as HTMLInputElement;
            const details = input.closest("details");
            if (details) details.open = true;
            setGoalFeedback({
              kind: "error",
              text: `Chưa lưu mục tiêu. Vui lòng kiểm tra ${
                input.labels?.[0]?.firstChild?.textContent || "trường nhập"
              }: ${input.validationMessage}`,
            });
          }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!editing) return;
            onSave();
          }}
        >
          <fieldset className={styles.goalFieldset} disabled={!editing || busy}>
            <div className={styles.formRowTwo}>
              <Field label="Mục tiêu bạn đặt (Band)" required>
                <Input
                  type="number"
                  min="0"
                  max="9"
                  step="0.5"
                  required
                  value={band}
                  onChange={(e) => {
                    setBand(e.target.value);
                    setGoalFeedback(null);
                  }}
                />
              </Field>
              <Field label="Ngày thi">
                <Input
                  type="date"
                  value={exam}
                  onChange={(e) => {
                    setExam(e.target.value);
                    setGoalFeedback(null);
                  }}
                />
              </Field>
            </div>

            <fieldset className={styles.basis}>
              <legend>Bạn muốn tính thời gian theo</legend>
              <label className={styles.checkOption}>
                <input
                  type="radio"
                  name="study-time-basis"
                  checked={timeBasis === "daily"}
                  onChange={() => {
                    setTimeBasis("daily");
                    setGoalFeedback(null);
                  }}
                />
                <span>Mỗi ngày học</span>
              </label>
              <label className={styles.checkOption}>
                <input
                  type="radio"
                  name="study-time-basis"
                  checked={timeBasis === "weekly"}
                  onChange={() => {
                    setTimeBasis("weekly");
                    setGoalFeedback(null);
                  }}
                />
                <span>Mỗi tuần</span>
              </label>
            </fieldset>

            {timeBasis === "daily" ? (
              <Field
                label="Quỹ học mỗi ngày đã chọn (phút)"
                hint={`${dailyMinutes || 0} phút × ${studyDays.length} ngày = ${Number(dailyMinutes) * studyDays.length} phút/tuần. Đây là giới hạn trần, không bắt buộc học đủ mỗi ngày.`}
                required
              >
                <Input
                  type="number"
                  min="0"
                  max="1440"
                  required
                  value={dailyMinutes}
                  onChange={(e) => {
                    setDailyMinutes(e.target.value);
                    setGoalFeedback(null);
                  }}
                />
              </Field>
            ) : (
              <Field
                label="Quỹ học mỗi tuần (phút)"
                hint="Phù hợp khi mỗi ngày rảnh khác nhau. Không bắt buộc dùng hết quỹ giờ."
                required
              >
                <Input
                  type="number"
                  min="0"
                  max="10080"
                  required
                  value={minutes}
                  onChange={(e) => {
                    setMinutes(e.target.value);
                    setGoalFeedback(null);
                  }}
                />
              </Field>
            )}

            <fieldset className={styles.days}>
              <legend>Ngày có thể học</legend>
              {DAYS.map((day, i) => (
                <label key={day} className={styles.checkOption}>
                  <input
                    type="checkbox"
                    checked={studyDays.includes(i)}
                    onChange={(e) => {
                      setStudyDays(e.target.checked ? [...studyDays, i].sort() : studyDays.filter((d) => d !== i));
                      setGoalFeedback(null);
                    }}
                  />
                  <span>{day}</span>
                </label>
              ))}
            </fieldset>

            {!studyDays.length ? (
              <p className={styles.errorBox} role="alert">
                Chọn ít nhất một ngày học.
              </p>
            ) : null}

            <details className={styles.optionalGroup}>
              <summary>Ngày học và độ dài buổi học (tuỳ chọn)</summary>
              <div className={styles.optionalFields}>
                <Field label="Thời lượng buổi học ưu tiên (phút)" required>
                  <Input
                    type="number"
                    min="5"
                    max="90"
                    required
                    value={sessionMinutes}
                    onChange={(e) => {
                      setSessionMinutes(e.target.value);
                      setGoalFeedback(null);
                    }}
                  />
                </Field>
                <Field
                  label="Điểm tựa cho thói quen (tuỳ chọn)"
                  hint="Một tình huống dễ nhớ để bắt đầu. Bạn không bị khoá vào giờ cố định."
                >
                  <Input
                    maxLength={120}
                    placeholder="Ví dụ: sau bữa tối, tại bàn học"
                    value={studyCue}
                    onChange={(e) => {
                      setStudyCue(e.target.value);
                      setGoalFeedback(null);
                    }}
                  />
                </Field>
                <small className={styles.muted}>
                  Tuần thiếu ngày sẽ tự giảm tải; tối đa hai buổi/ngày. Mọi thay đổi lịch đều chờ bạn áp dụng.
                </small>
              </div>
            </details>
          </fieldset>

          {!editing && hasLockedGoal ? (
            <div key="goal-lock-row" className={styles.goalLockRow}>
              <Button
                variant="secondary"
                disabled={busy}
                iconStart={<Pencil size={16} aria-hidden="true" />}
                onClick={(e) => {
                  e.preventDefault();
                  setEditing(true);
                  setGoalFeedback(null);
                }}
              >
                Thay đổi mục tiêu
              </Button>
              <span className={styles.muted}>
                <Lock size={14} aria-hidden="true" /> Đang giữ nguyên thông tin đã lưu; bấm “Thay đổi mục tiêu” để chỉnh
                sửa.
              </span>
            </div>
          ) : (
            <div key="goal-actions-row" className={styles.actions}>
              <ClayButton
                type="submit"
                tone="primary"
                disabled={busy || !studyDays.length}
                loading={goalFeedback?.kind === "saving"}
              >
                {goalFeedback?.kind === "saving"
                  ? "Đang lưu…"
                  : goalFeedback?.kind === "success"
                    ? "Đã lưu mục tiêu"
                    : "Lưu mục tiêu"}
              </ClayButton>
              {hasLockedGoal ? (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    onResetForm();
                    setEditing(false);
                    setGoalFeedback(null);
                  }}
                >
                  Hủy thay đổi
                </Button>
              ) : null}
            </div>
          )}

          {goalFeedback ? (
            <div
              ref={goalFeedbackRef}
              className={goalFeedback.kind === "error" ? styles.errorBox : styles.goalFeedback}
              role={goalFeedback.kind === "error" ? "alert" : "status"}
            >
              <p>{goalFeedback.text}</p>
              <div className={styles.actions}>
                {goalFeedback.kind === "success" ? (
                  <>
                    {savedGoalStatus.valid ? (
                      <Button
                        variant="secondary"
                        disabled={busy}
                        iconStart={<Sparkles size={16} />}
                        onClick={onProposeFromGoal}
                      >
                        Chuẩn bị đề xuất ngay
                      </Button>
                    ) : null}
                    <Button variant="ghost" iconEnd={<ArrowRight size={16} />} onClick={onViewPlan}>
                      Xem kế hoạch tuần
                    </Button>
                  </>
                ) : null}
                {goalFeedback.kind === "error" ? (
                  <Button variant="secondary" disabled={busy} onClick={onReloadGoal}>
                    Tải lại trạng thái
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
        </form>
      </GlassSurface>

      <aside className={styles.goalAside} aria-label="Tác động và trạng thái">
        <GlassSurface as="section" tier="panel" radius="xl" padding="lg" className={styles.softPanel}>
          <span className={styles.eyebrow}>TRẠNG THÁI HIỆN TẠI</span>
          <h3>
            <CalendarDays size={18} aria-hidden="true" />{" "}
            {savedGoalStatus.valid
              ? "Mục tiêu đã sẵn sàng xếp lịch"
              : savedGoalStatus.configured
                ? "Mục tiêu chưa đủ để xếp lịch"
                : "Chưa lưu mục tiêu"}
          </h3>
          <p className={styles.muted}>
            {savedGoalStatus.summaryText
              ? savedGoalStatus.summaryText
              : "Bạn có thể lưu từng phần đã nhập rồi bổ sung ngày thi hoặc quỹ thời gian sau."}
          </p>
          {!savedGoalStatus.valid && savedGoalStatus.configured ? (
            <p className={styles.warnInline}>
              {savedGoalStatus.expiredDeadline
                ? "Ngày thi đã qua hoặc trùng hôm nay; cần chọn ngày sau hôm nay để tạo lịch mới."
                : `Cần bổ sung: ${savedGoalStatus.missing.join(", ")}.`}
            </p>
          ) : null}
        </GlassSurface>

        {current ? (
          <GlassSurface as="section" tier="panel" radius="xl" padding="lg" className={styles.panel}>
            <span className={styles.eyebrow}>KHI THAY ĐỔI MỤC TIÊU</span>
            <h3>Ảnh hưởng tới kế hoạch đang áp dụng</h3>
            <ul className={styles.impactList}>
              <li>Các buổi đã hoàn thành và đang làm dở được giữ nguyên trong lịch sử.</li>
              <li>Nếu ngày thi hoặc quỹ giờ đổi, kế hoạch cũ chuyển sang trạng thái cần xem lại.</li>
              <li>Đề xuất mới luôn chờ bạn xem và bấm áp dụng; hệ thống không tự thay đổi lịch đang dùng.</li>
            </ul>
          </GlassSurface>
        ) : null}
      </aside>
    </div>
  );
}
