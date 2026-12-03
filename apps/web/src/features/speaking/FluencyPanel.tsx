import styles from "./Media.module.css";
import type { FluencyMetrics } from "../../services/speakingService";

export function FluencyPanel({ metrics }: { metrics: FluencyMetrics }) {
  return (
    <section className={styles.fluency} aria-label="Phân tích độ lưu loát">
      <h4>Nhịp nói & khoảng ngập ngừng</h4>
      <dl>
        <div>
          <dt>Nhịp toàn bài</dt>
          <dd>
            {metrics.speaking_wpm} <small>từ/phút</small>
          </dd>
        </div>
        <div>
          <dt>Khi đang nói</dt>
          <dd>
            {metrics.articulation_wpm} <small>từ/phút</small>
          </dd>
        </div>
        <div>
          <dt>Khoảng nghỉ ≥ 0,25 giây</dt>
          <dd>{metrics.pause_count}</dd>
        </div>
        <div>
          <dt>Nghỉ dài nhất</dt>
          <dd>
            {metrics.longest_pause_seconds} <small>giây</small>
          </dd>
        </div>
        <div>
          <dt>Âm đệm trong transcript</dt>
          <dd>
            {metrics.filler_count} <small>um / uh / erm…</small>
          </dd>
        </div>
        <div>
          <dt>Từ lặp liền nhau</dt>
          <dd>{metrics.repeated_word_count}</dd>
        </div>
      </dl>
      {!!metrics.pauses.length && (
        <details>
          <summary>Vị trí các khoảng nghỉ nổi bật</summary>
          <p>
            {metrics.pauses
              .map((pause) => `${pause.start_seconds.toFixed(1)}–${pause.end_seconds.toFixed(1)}s`)
              .join(" · ")}
          </p>
        </details>
      )}
      <p className={styles.muted}>
        {metrics.method === "unavailable"
          ? "Chưa có đủ tín hiệu để đo thời gian nói đáng tin cậy"
          : `Chỉ báo ước tính từ ${metrics.method === "energy-vad-v1" ? "năng lượng âm thanh" : "mốc thời gian STT"}`}
        . STT có thể bỏ âm đệm. Nhận xét FC đối chiếu audio để đánh giá kéo âm, nhịp nói và ngập ngừng; tốc độ không tự
        quyết định band.
      </p>
    </section>
  );
}
