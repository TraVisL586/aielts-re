import { ArrowRight, BookOpen, CalendarDays, Check, SlidersHorizontal } from "lucide-react";
import { Mascot, useMascotPhase } from "../../../brand";
import { Button, ClayButton, Field, GlassSurface, Select, StatusBadge, WorkspaceScroll } from "../../../design-system";
import type { Card, Privacy, Session, Stats } from "../../../services/vocabularyService";
import { VOCABULARY_MASCOT_MAP, type VocabularyPhase } from "../mascotPhase";
import { buildForecast7Days, day, localDay, modeNames } from "../vocabularyPresentation";
import styles from "./VocabularyHome.module.css";

export interface LearnerHomeProps {
  cards: Card[];
  stats: Stats | null;
  activeSession: Session | null;
  privacy: Privacy | null;
  isDemo?: boolean;
  limit: number;
  mode: string;
  busy: boolean;
  onLimit: (value: number) => void;
  onMode: (value: string) => void;
  onStart: () => void;
  onResume: () => void;
  onSelectDetail: (senseId: string) => void;
  onOpenExplore: () => void;
  onOpenNotebook: () => void;
  onEraseClick: () => void;
}

/** Bảng điều khiển Hôm nay cho học viên: phiên ôn ưu tiên, thống kê, dự báo 7 ngày và quyền riêng tư. */
export function LearnerHome({
  cards,
  stats,
  activeSession,
  privacy,
  isDemo = false,
  limit,
  mode,
  busy,
  onLimit,
  onMode,
  onStart,
  onResume,
  onSelectDetail,
  onOpenExplore,
  onOpenNotebook,
  onEraseClick,
}: LearnerHomeProps) {
  const active = activeSession?.status === "active";
  const due = stats?.due || 0;
  const activeCards = cards.filter((card) => !card.paused);
  const next = activeCards
    .filter((card) => card.due_date > localDay())
    .map((card) => card.due_date)
    .sort()[0];

  const title = active
    ? `Buổi ôn đang dở · ${activeSession.results.length}/${activeSession.total} lượt`
    : due
      ? `${due} thẻ đến hạn hôm nay`
      : !cards.length
        ? "Chưa có từ để ôn"
        : next
          ? "Hôm nay chưa có thẻ đến hạn"
          : "Các thẻ đang tạm ngưng";

  const description = active
    ? `Đã lưu ${activeSession.results.length}/${activeSession.total} lượt. Tiếp tục đúng chỗ bạn dừng.`
    : due
      ? mode === "auto"
        ? "Bấm bắt đầu để vào câu đầu tiên. Hệ thống sẽ chọn dạng bài phù hợp."
        : `Bấm bắt đầu để ôn dạng ${modeNames[mode] || mode}.`
      : !cards.length
        ? "Thêm một nghĩa vào sổ tay, rồi quay lại đây để bắt đầu ôn."
        : next
          ? `Lần ôn tiếp theo: ${day(next)}. Bạn có thể tìm thêm từ trong lúc chờ.`
          : "Mở sổ tay và bật lại thẻ bạn muốn tiếp tục học.";

  const phase: VocabularyPhase = !cards.length ? "welcome" : active || due ? "ready" : "complete";
  const mascotState = useMascotPhase(VOCABULARY_MASCOT_MAP, phase, title);

  const prioritizedCards = cards
    .filter((card) => !card.paused && (due ? card.due_date <= localDay() : card.due_date > localDay()))
    .sort(
      (a, b) =>
        Number(Boolean(b.is_leech)) - Number(Boolean(a.is_leech)) ||
        Number(Boolean(b.issue_type)) - Number(Boolean(a.issue_type)) ||
        a.due_date.localeCompare(b.due_date),
    )
    .slice(0, 5);

  const forecast = buildForecast7Days(cards);
  const maxForecast = Math.max(1, ...forecast.map((item) => item.count));
  const highLoadDays = forecast.filter((item) => item.highLoad);

  const retentionPercent =
    stats && typeof stats.retention === "number" && (stats.total_reviews || 0) > 0
      ? `${Math.round(stats.retention * 100)}%`
      : "—";

  return (
    <div className={styles.learnerStack}>
      <GlassSurface
        as="section"
        tier="card"
        radius="xl"
        padding="lg"
        className={styles.practiceCard}
        aria-label="Bắt đầu hoặc tiếp tục ôn tập"
      >
        <div className={styles.practiceMain}>
          <div className={styles.practiceMascot}>
            <Mascot state={mascotState} size={64} decorative />
          </div>
          <div className={styles.practiceBody}>
            <h2>{title}</h2>
            <p id="practice-description">{description}</p>
          </div>
          <div className={styles.practiceActions}>
            {active ? (
              <ClayButton
                tone="primary"
                disabled={busy}
                loading={busy}
                aria-describedby="practice-description"
                iconEnd={<ArrowRight size={17} />}
                onClick={onResume}
              >
                {busy ? "Đang chuẩn bị…" : "Tiếp tục buổi ôn đang dở"}
              </ClayButton>
            ) : due > 0 ? (
              <ClayButton
                tone="primary"
                disabled={busy}
                loading={busy}
                aria-describedby="practice-description"
                iconEnd={<ArrowRight size={17} />}
                onClick={onStart}
              >
                {busy ? "Đang chuẩn bị…" : `Bắt đầu ôn ${Math.min(limit, due)} thẻ`}
              </ClayButton>
            ) : (
              <ClayButton
                disabled={busy}
                aria-describedby="practice-description"
                iconEnd={<ArrowRight size={17} />}
                onClick={cards.length && !next ? onOpenNotebook : onOpenExplore}
              >
                {!cards.length ? "Chọn từ đầu tiên" : next ? "Khám phá thêm từ" : "Mở sổ tay"}
              </ClayButton>
            )}

            {!active && due > 0 ? (
              <details className={styles.practiceOptions}>
                <summary>
                  <span>Tùy chỉnh buổi ôn</span>
                  <SlidersHorizontal size={16} aria-hidden="true" />
                </summary>
                <div className={styles.practiceOptionsBody}>
                  <Field label="Số thẻ tối đa">
                    <Select
                      aria-label="Số thẻ tối đa"
                      value={String(limit)}
                      disabled={busy}
                      onChange={(event) => onLimit(Number(event.target.value))}
                    >
                      {[5, 10, 20].map((n) => (
                        <option key={n} value={n}>
                          {n} thẻ
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Dạng bài">
                    <Select
                      aria-label="Dạng bài"
                      value={mode}
                      disabled={busy}
                      onChange={(event) => onMode(event.target.value)}
                    >
                      <option value="auto">Để hệ thống đề xuất</option>
                      {Object.entries(modeNames).map(([value, name]) => (
                        <option key={value} value={value}>
                          {name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  {mode === "sentence" ? (
                    <small className={styles.aiHint}>Câu bạn viết được gửi tới dịch vụ AI để kiểm tra cách dùng.</small>
                  ) : null}
                </div>
              </details>
            ) : null}
          </div>
        </div>

        <dl className={styles.statsStrip} aria-label="Tóm tắt từ vựng">
          <div className={styles.statCell}>
            <dt>Đến hạn hôm nay</dt>
            <dd>{due}</dd>
          </div>
          <div className={styles.statCell}>
            <dt>Tỉ lệ nhớ</dt>
            <dd>{retentionPercent}</dd>
          </div>
          <div className={styles.statCell}>
            <dt>Thẻ đã lưu</dt>
            <dd>{stats?.total ?? cards.length}</dd>
          </div>
          {(stats?.streak_days || 0) > 0 ? (
            <div className={styles.statCell}>
              <dt>Chuỗi ngày ôn</dt>
              <dd>{stats?.streak_days} ngày</dd>
            </div>
          ) : null}
        </dl>
        <p className={styles.complianceNote}>
          Chỉ số SM-2 phản ánh lịch ôn và trí nhớ thẻ từ; không tự quy đổi thành band điểm IELTS.
        </p>
      </GlassSurface>

      {!cards.length ? (
        <ol className={styles.firstSteps} aria-label="Ba bước bắt đầu">
          <li>
            <span>01</span>
            <strong>Chọn nghĩa phù hợp</strong>
            <p>Một thẻ học một nghĩa trong ngữ cảnh.</p>
          </li>
          <li>
            <span>02</span>
            <strong>Lưu vào sổ tay</strong>
            <p>Bạn quyết định điều mình muốn học.</p>
          </li>
          <li>
            <span>03</span>
            <strong>Ôn khi đến hạn</strong>
            <p>Thử nhớ và nhận phản hồi từng câu.</p>
          </li>
        </ol>
      ) : (
        <div className={styles.todayGrid}>
          <GlassSurface
            as="section"
            tier="panel"
            radius="xl"
            padding="lg"
            className={styles.duePanel}
            aria-labelledby="due-list-title"
          >
            <div className={styles.sectionHeading}>
              <h2 id="due-list-title">{due ? "Đang chờ bạn ôn" : "Lịch sắp tới"}</h2>
              <CalendarDays size={20} aria-hidden="true" />
            </div>

            {prioritizedCards.length > 0 ? (
              <WorkspaceScroll label="Thẻ ưu tiên hôm nay" scrollKey="vocab-today" className={styles.dueScroll}>
                <div className={styles.dueList}>
                  {prioritizedCards.map((card) => (
                    <button
                      type="button"
                      key={card.card_id}
                      className={styles.row}
                      onClick={() => onSelectDetail(card.sense_id)}
                    >
                      <span className={styles.wordIcon} aria-hidden="true">
                        <BookOpen size={18} />
                      </span>
                      <span className={styles.grow}>
                        <strong lang="en">{card.sense.word}</strong>
                        <span>{card.sense.definition_vi}</span>
                      </span>
                      <span className={styles.rowBadges}>
                        {card.is_leech ? <StatusBadge tone="warning">Hay nhầm</StatusBadge> : null}
                        <StatusBadge tone={card.due_date <= localDay() ? "info" : "neutral"}>
                          {card.due_date <= localDay() ? "Đến hạn" : day(card.due_date)}
                        </StatusBadge>
                        <ArrowRight size={16} aria-hidden="true" />
                      </span>
                    </button>
                  ))}
                </div>
              </WorkspaceScroll>
            ) : !due && !next ? (
              <p className={styles.muted}>Các thẻ đang tạm ngưng. Mở Sổ tay để chọn thẻ muốn ôn tiếp.</p>
            ) : null}
          </GlassSurface>

          <div className={styles.sideColumn}>
            {activeCards.length > 0 ? (
              <GlassSurface
                as="section"
                tier="panel"
                radius="xl"
                padding="lg"
                className={styles.forecastSection}
                aria-label="Dự báo lịch ôn 7 ngày tới"
              >
                <div className={styles.forecastHead}>
                  <strong>Dự báo lịch ôn 7 ngày tới</strong>
                  <span>{activeCards.length} thẻ đang theo dõi</span>
                </div>
                <ol className={styles.forecastBars}>
                  {forecast.map((item) => (
                    <li
                      key={item.date}
                      className={styles.forecastItem}
                      aria-label={`${item.label}: ${item.count} thẻ đến hạn`}
                    >
                      <span className={styles.forecastDayCount}>{item.count}</span>
                      <span className={styles.forecastBarTrack} aria-hidden="true">
                        <span
                          className={styles.forecastBarFill}
                          data-high={item.highLoad ? "true" : undefined}
                          style={{
                            height: `${item.count > 0 ? Math.max(8, Math.round((item.count / maxForecast) * 44)) : 4}px`,
                          }}
                        />
                      </span>
                      <span className={styles.forecastDayLabel}>{item.label}</span>
                    </li>
                  ))}
                </ol>
                {highLoadDays.length > 0 ? (
                  <p className={styles.forecastAlert} role="status">
                    Có {highLoadDays.length} ngày dự kiến ≥ 8 thẻ đến hạn ({highLoadDays.map((d) => d.label).join(", ")}
                    ).
                  </p>
                ) : null}
              </GlassSurface>
            ) : null}

            <details className={styles.progressPanel} aria-labelledby="notebook-progress">
              <summary>
                <Check size={16} aria-hidden="true" />
                <span>Tiến độ học của bạn</span>
              </summary>
              <div className={styles.progressBody}>
                <h3 id="notebook-progress">Từng lượt ôn đều được giữ</h3>
                <dl className={styles.compactStats}>
                  <div>
                    <dt>Nghĩa đã lưu</dt>
                    <dd>{stats?.total || 0}</dd>
                  </div>
                  <div>
                    <dt>Lượt chấm tự động</dt>
                    <dd>{stats?.total_reviews || 0}</dd>
                  </div>
                  <div>
                    <dt>Lượt tự đánh giá</dt>
                    <dd>{stats?.self_assessed || 0}</dd>
                  </div>
                  {(stats?.leeches || 0) > 0 ? (
                    <div>
                      <dt>Thẻ hay nhầm</dt>
                      <dd>{stats?.leeches}</dd>
                    </div>
                  ) : null}
                </dl>
                <p className={styles.muted}>
                  Mỗi nét nghĩa có lịch riêng. Tự đánh giá được tính riêng với kết quả chấm tự động.
                </p>
                <p className={styles.muted}>
                  {Object.keys(stats?.by_mode || {}).some((name) => modeNames[name]) ? (
                    <>
                      Kết quả chấm tự động:{" "}
                      {Object.entries(stats?.by_mode || {})
                        .filter(([name]) => modeNames[name])
                        .map(([name, record]) => `${modeNames[name]} ${record.remembered}/${record.reviews}`)
                        .join(" · ")}
                      . Các lượt có trợ giúp có thể được tính vào kết quả này.
                    </>
                  ) : (
                    "Kết quả theo dạng bài: chưa có dữ liệu."
                  )}
                </p>
              </div>
            </details>
          </div>
        </div>
      )}

      <details className={styles.dataSettings}>
        <summary>Dữ liệu và quyền riêng tư</summary>
        <section className={styles.privacy} aria-label="Dữ liệu của bạn">
          <p>
            {privacy
              ? `${privacy.scope} được giữ tối đa ${privacy.retention_days} ngày kể từ lần hoạt động cuối. ${privacy.location}. `
              : ""}
            {isDemo
              ? "Chế độ học thử dùng hồ sơ và kho dữ liệu demo riêng."
              : "Dữ liệu từ vựng được lưu riêng theo tài khoản đăng nhập."}
          </p>
          <div>
            <Button variant="danger" size="sm" disabled={busy} onClick={onEraseClick}>
              Xóa toàn bộ dữ liệu từ vựng
            </Button>
          </div>
        </section>
      </details>
    </div>
  );
}
