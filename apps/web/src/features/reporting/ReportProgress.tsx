import type { WeeklyReport } from "../../types/reporting";

const sourceMessage = {
  connected: "Đã kết nối",
  not_connected: "Chưa kết nối nguồn",
  unavailable: "Tạm thời không đọc được nguồn",
};

export function ReportProgress({
  report,
}: {
  report: Pick<WeeklyReport, "activity_count" | "plan_completion" | "progress_sources">;
}) {
  const plan = report.plan_completion;
  const sources = report.progress_sources;
  return (
    <>
      <h3>{sources ? "Ôn từ vựng" : "Hoạt động"}</h3>
      <p>
        {report.activity_count === null
          ? "Chưa xác định số lượt ôn."
          : `${report.activity_count} ${sources ? "lượt ôn" : "hoạt động"}`}
        {sources && ` · ${sourceMessage[sources.activity]}`}
      </p>
      <h3>{sources ? "Hoàn thành kế hoạch" : "Hoàn thành kế hoạch"}</h3>
      <p>
        {plan.reason === "unknown_completion_time"
          ? `${plan.due} mục đến hạn · Thiếu thời điểm hoàn thành`
          : plan.completion_ratio !== null
            ? `${Math.round(plan.completion_ratio * 100)}% · ${plan.completed}/${plan.due} mục`
            : plan.due === 0
              ? "0 mục đến hạn"
              : "Chưa xác định tiến độ kế hoạch."}
        {sources && ` · ${sourceMessage[sources.plan]}`}
      </p>
    </>
  );
}
