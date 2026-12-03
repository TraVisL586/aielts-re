import { GlassSurface } from "../../design-system";
import { Clock3 } from "lucide-react";
import { LoadNotice } from "./shared";
import styles from "./reporting.module.css";

export type StudyTime = { days: { date: string; seconds: number }[]; measured: number; missing: number };

const weekdays = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ nhật"];
const formatHours = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 4 });

export function LearnerStudyTime({ state }: { state: Parameters<typeof LoadNotice>[0] & { data: StudyTime | null } }) {
  const data = state.data;
  const maxHours = Math.max(0, ...(data?.days ?? []).map((day) => day.seconds / 3600));
  const idealTick = maxHours > 0 ? maxHours / 4 : 0.25;
  const magnitude = 10 ** Math.floor(Math.log10(idealTick));
  const tick = ([1, 2, 5, 10].find((value) => value * magnitude >= idealTick) ?? 10) * magnitude;
  const ceiling = tick * 4;

  return (
    <GlassSurface
      as="section"
      tier="solid"
      padding="lg"
      radius="lg"
      className={styles.studyTime}
      aria-labelledby="uc10-study-time"
    >
      <h2 id="uc10-study-time">
        <Clock3 size={22} aria-hidden="true" /> Thời gian học trong tuần
      </h2>
      <LoadNotice {...state} />
      {data && data.days.length > 0 && (
        <>
          <figure className={styles.studyPlot} aria-label="Số giờ học từ Thứ Hai đến Chủ nhật">
            <figcaption>Giờ</figcaption>
            <div className={styles.studyTicks} aria-hidden="true">
              {[4, 3, 2, 1, 0].map((step) => (
                <span key={step}>{formatHours.format(step * tick)}</span>
              ))}
            </div>
            <ol className={styles.studyBars}>
              {data.days.map((day, index) => {
                const hours = day.seconds / 3600;
                const label = `${weekdays[index]} · ${formatHours.format(hours)} giờ`;
                return (
                  <li key={day.date} aria-label={label} title={label}>
                    <div className={styles.studyColumn}>
                      <div className={styles.studyBar} style={{ height: `${(100 * hours) / ceiling}%` }} />
                    </div>
                    <span aria-hidden="true">{["T2", "T3", "T4", "T5", "T6", "T7", "CN"][index]}</span>
                  </li>
                );
              })}
            </ol>
          </figure>
          <p className={styles.studyCoverage}>
            {data.measured
              ? `${data.measured} bài có thời lượng ghi nhận.`
              : "Tuần này chưa có bài ghi nhận thời lượng."}
            {data.missing > 0 && ` ${data.missing} bài thiếu thời lượng.`}
          </p>
        </>
      )}
    </GlassSurface>
  );
}
