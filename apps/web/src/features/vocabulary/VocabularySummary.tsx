import { ArrowRight, CalendarDays } from "lucide-react";
import { useEffect, useState } from "react";
import { Mascot, useMascotPhase } from "../../brand";
import { Button, Chip, ClayButton, compliance, GlassSurface, StatusBadge } from "../../design-system";
import { vocabApi, type Session, type Stats } from "../../services/vocabularyService";
import { StudyVocabCompletion } from "../study";
import { VOCABULARY_MASCOT_MAP } from "./mascotPhase";
import { useFocusStablePrimary } from "./useFocusStablePrimary";
import styles from "./VocabularySummary.module.css";
import { day, labels } from "./vocabularyPresentation";

export interface VocabularySummaryProps {
  session: Session;
  busy: boolean;
  studyActivityId?: string | null;
  onHome: () => void;
  onStart: () => void;
  onResume: () => void;
  onDetail: (senseId: string) => void;
}

export function VocabularySummary({
  session,
  busy,
  studyActivityId,
  onHome,
  onStart,
  onResume,
  onDetail,
}: VocabularySummaryProps) {
  const [confirmed, setConfirmed] = useState<{ session: Session; due: number } | null>(null);

  useEffect(() => {
    if (session.status === "active") return;
    const controller = new AbortController();
    // Chỉ dùng số thẻ đến hạn lấy sau khi đã có kết quả phiên này.
    void vocabApi<Stats>("/stats", undefined, { signal: controller.signal })
      .then(({ due }) => {
        if (!controller.signal.aborted) setConfirmed({ session, due });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [session]);

  const results = session.results;
  const independent = results.filter((r) => r.automatic && r.label === "correct").length;
  const supported = results.filter((r) => r.automatic && ["typo", "assisted", "usage_minor"].includes(r.label)).length;
  const needsWork = results.filter((r) => r.automatic && r.grade < 3).length;
  const self = results.filter((r) => !r.automatic).length;
  const skipped = session.skipped || 0;
  const unfinished = Math.max(0, session.total - results.length - skipped);

  const countOf = (...names: string[]) => results.filter((r) => names.includes(r.label)).length;
  const breakdown: [string, number][] = [
    ["Cần chú ý chính tả", countOf("typo")],
    ["Cần đổi dạng từ", countOf("word_form")],
    ["Cần xem lại nghĩa", countOf("wrong")],
    ["Có dùng gợi ý", countOf("assisted")],
    ["Cần sửa câu", countOf("usage_minor")],
    ["Tự đánh giá", self],
  ];
  const next = results.map((r) => r.due_date).sort()[0];

  const mascot = useMascotPhase(
    VOCABULARY_MASCOT_MAP,
    results.length > 0 ? "complete" : "encourage",
    session.session_id,
  );

  const eyebrow =
    session.status === "active"
      ? "BUỔI ÔN VẪN ĐANG MỞ · TIẾN ĐỘ ĐÃ GIỮ"
      : session.status !== "completed"
        ? "KẾT THÚC SỚM · TIẾN ĐỘ ĐÃ GIỮ"
        : skipped
          ? "HOÀN THÀNH · CÓ CÂU ĐÃ BỎ QUA"
          : "HOÀN THÀNH NHÓM ĐÃ CHỌN";
  const linkedCompletion = Boolean(studyActivityId && session.status === "completed");
  const canReviewMore = confirmed?.session === session && confirmed.due > 0;
  const { primary: preferReviewMore, focusProps } = useFocusStablePrimary(
    canReviewMore && !linkedCompletion && session.status === "completed",
  );
  const reviewMoreIsPrimary = canReviewMore && preferReviewMore;
  const homeIsPrimary = session.status !== "active" && !reviewMoreIsPrimary;
  const HomeAction = homeIsPrimary ? ClayButton : Button;
  const ReviewMoreAction = reviewMoreIsPrimary ? ClayButton : Button;

  return (
    <div className={styles.summary}>
      {studyActivityId && session.status === "completed" ? (
        <StudyVocabCompletion activityId={studyActivityId} sessionId={session.session_id} />
      ) : null}

      <GlassSurface as="section" tier="panel" padding="lg" radius="xl" className={styles.summary}>
        <div className={styles.header}>
          <Mascot state={mascot} size={64} decorative />
          <div className={styles.headerText}>
            <div>
              <StatusBadge tone={session.status === "completed" ? "success" : "info"}>{eyebrow}</StatusBadge>
            </div>
            <h2>
              Bạn đã ôn {results.length}/{session.total} nghĩa
            </h2>
            <p>
              {session.status === "active"
                ? "Buổi ôn vẫn đang mở. Bạn có thể tiếp tục đúng chỗ đã dừng."
                : session.status === "completed"
                  ? "Kết quả và lịch ôn tiếp theo đã được lưu."
                  : "Phần đã làm được giữ lại. Những câu chưa làm không bị tính sai."}
            </p>
          </div>
        </div>

        <div className={styles.actions} {...focusProps}>
          {session.status === "active" ? (
            <ClayButton onClick={onResume} iconEnd={<ArrowRight size={16} aria-hidden="true" />}>
              Tiếp tục buổi ôn
            </ClayButton>
          ) : null}
          <HomeAction onClick={onHome} iconEnd={homeIsPrimary ? <ArrowRight size={16} aria-hidden="true" /> : null}>
            Về ôn hôm nay
          </HomeAction>
          {canReviewMore ? (
            <ReviewMoreAction
              disabled={busy}
              onClick={onStart}
              iconEnd={reviewMoreIsPrimary ? <ArrowRight size={16} aria-hidden="true" /> : null}
            >
              Ôn thêm thẻ đến hạn
            </ReviewMoreAction>
          ) : null}
          <Button variant="ghost" to="/">
            Về Hub
          </Button>
        </div>

        <div className={styles.stats} role="group" aria-label="Kết quả buổi ôn">
          <div className={styles.statCard}>
            <strong>{independent}</strong>
            <span>Đúng độc lập</span>
          </div>
          <div className={styles.statCard}>
            <strong>{supported}</strong>
            <span>Có gợi ý / cần sửa nhẹ</span>
          </div>
          <div className={styles.statCard}>
            <strong>{needsWork}</strong>
            <span>Cần ôn lại</span>
          </div>
          <div className={styles.statCard}>
            <strong>{self}</strong>
            <span>Lượt tự đánh giá</span>
          </div>
        </div>

        <div className={styles.unfinished}>
          <span>
            <strong>{unfinished}</strong> Chưa làm, không tính sai
          </span>
          {skipped > 0 ? (
            <span>
              <strong>{skipped}</strong> Đã bỏ qua, không tính sai
            </span>
          ) : null}
        </div>

        {breakdown.some(([, n]) => n > 0) ? (
          <ul className={styles.breakdown} aria-label="Chi tiết kết quả">
            {breakdown
              .filter(([, n]) => n > 0)
              .map(([title, n]) => (
                <li key={title}>
                  <Chip tone="neutral">
                    {title}: {n}
                  </Chip>
                </li>
              ))}
          </ul>
        ) : null}

        {next ? (
          <p className={styles.nextReview}>
            <CalendarDays size={18} aria-hidden="true" />
            <span>
              Lịch ôn gần nhất của nhóm này: <strong>{day(next)}</strong>
            </span>
          </p>
        ) : null}

        {results.length > 0 ? (
          <>
            <h3>Các nghĩa vừa ôn</h3>
            <div className={styles.resultList}>
              {results.map((r) => (
                <div key={r.event_id} className={styles.resultRow}>
                  <span className={styles.resultMain}>
                    <strong lang="en">{r.word}</strong>
                    <small>
                      {r.definition_vi} · {labels[r.label] || r.label}
                      {!r.automatic ? " · không tính vào chấm tự động" : ""}
                    </small>
                  </span>
                  <span className={styles.resultDue}>
                    <span>Ôn {day(r.due_date)}</span>
                    {r.sense_id ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Xem chi tiết ${r.word}`}
                        iconEnd={<ArrowRight size={14} />}
                        onClick={() => onDetail(r.sense_id!)}
                      >
                        Xem
                      </Button>
                    ) : null}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className={styles.muted}>Bạn chưa nộp lượt ôn nào. Các thẻ vẫn giữ nguyên lịch.</p>
        )}

        <p className={styles.muted}>{compliance.SM2_DECOUPLE_NOTICE}</p>
      </GlassSurface>
    </div>
  );
}
