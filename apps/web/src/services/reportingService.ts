import type { PanelRereviewStatus } from "../types/reporting";

import { ApiError, http, type HttpRequestOptions } from "./http";

export type Uc10RequestOptions = HttpRequestOptions & { method?: "GET" | "POST" };

export function requestUc10<T>(path: string, { method = "GET", ...options }: Uc10RequestOptions = {}) {
  return http.request<T>(method, "/api/v1" + path, options);
}

export async function requestPanelRereview(
  runId: string,
  reason: string,
  key: string,
  signal?: AbortSignal,
): Promise<void> {
  const receipt = await requestUc10<{ review_id?: string; status?: string }>("/reviews/requests", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": key },
    body: { assessment_id: runId, reason },
    signal,
  });
  if (
    typeof receipt.review_id !== "string" ||
    !receipt.review_id.trim() ||
    !["pending_review", "resume_pending"].includes(receipt.status ?? "")
  ) {
    throw new ApiError(0, "INVALID_RESPONSE", "Phản hồi không đúng định dạng.", false);
  }
}

export async function getPanelRereviewStatus(runId: string, signal: AbortSignal): Promise<PanelRereviewStatus> {
  const { review_id, status } = await requestUc10<{ review_id?: string | null; status?: PanelRereviewStatus }>(
    query("/reviews/requests", { assessment_id: runId }),
    { signal },
  );
  if (status === "not_requested" && review_id === null) return status;
  if (
    typeof review_id === "string" &&
    review_id.trim() &&
    (status === "pending_review" || status === "adjusted" || status === "kept_ai")
  )
    return status;
  throw new ApiError(0, "INVALID_RESPONSE", "Phản hồi không đúng định dạng.", false);
}

export function query(path: string, values: Record<string, string | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
  }
  return path + (params.size ? "?" + params.toString() : "");
}

export function parseJson<T>(value: string | null, fallback: T): T {
  try {
    return value === null ? fallback : ((JSON.parse(value) as T) ?? fallback);
  } catch {
    return fallback;
  }
}

export function reportingMessage(error: unknown) {
  if (!(error instanceof ApiError)) return "Không tải được dữ liệu UC10.";
  const messages: Record<number, string> = {
    0: "Không nhận được phản hồi từ backend UC10. Kiểm tra kết nối và thử lại.",
    401: "Phiên đã hết hiệu lực. Hãy đăng nhập lại.",
    403: "Tài khoản hiện tại không có quyền truy cập dữ liệu này.",
    404: "Không tìm thấy dữ liệu trong phạm vi của tài khoản này.",
    409: "Bài duyệt đã thay đổi. Hãy kiểm tra lại trạng thái mới nhất.",
    410: "Lượt chấm UC07 đã hết hạn. Hãy làm mới hàng đợi duyệt.",
    422: "Dữ liệu không hợp lệ. Hãy kiểm tra lại các trường đã nhập.",
    429: "Bạn đã thử quá nhiều lần. Vui lòng đợi rồi thử lại.",
    501: "Tính năng này chưa khả dụng trên môi trường hiện tại.",
    502: "Phản hồi từ trợ lý chưa đạt kiểm tra dữ liệu. Vui lòng thử lại.",
    503: "Backend UC10 tạm thời chưa sẵn sàng.",
    504: "Yêu cầu quá thời gian chờ. Vui lòng thử lại.",
  };
  if (error.code === "REPORT_PLAN_WEEK_UNAVAILABLE")
    return "Tuần đề xuất đã qua hoặc còn quá xa. Hãy mở báo cáo tuần hiện tại.";
  if (error.code === "REPORT_PLAN_REQUIRES_POSTGRES" || error.code === "REPORT_PLAN_SOURCE_UNAVAILABLE")
    return "Tạo đề xuất từ báo cáo chưa khả dụng trên môi trường hiện tại.";
  if (error.code === "REPORT_PLAN_EVIDENCE_UNAVAILABLE")
    return "Điểm nguồn đã thay đổi hoặc không còn khả dụng. Hãy làm mới báo cáo.";
  if (error.code === "REPORT_PLAN_SUGGESTION_UNAVAILABLE")
    return "Đề xuất không còn khả dụng trong phiên này. Hãy hỏi lại trợ lý báo cáo.";
  if (error.code === "INVALID_DEADLINE") return "Hãy cập nhật ngày thi trong Kế hoạch để có thể xếp lịch buổi luyện.";
  if (error.code === "GOAL_REQUIRED") return "Hãy bổ sung mục tiêu, ngày thi và quỹ thời gian trong Kế hoạch.";
  if (error.code === "STALE_PROPOSAL") return "Đề xuất hiện có cần được cập nhật trong Kế hoạch.";
  if (error.code === "REPORT_PLAN_NO_CAPACITY")
    return "Tuần đề xuất chưa có chỗ cho buổi luyện. Hãy kiểm tra ngày thi, ngày học và quỹ thời gian.";
  if (error.code === "STALE_REVISION") return "Lộ trình vừa thay đổi. Hãy thử lại với dữ liệu mới nhất.";
  if (error.code === "INVALID_CREDENTIALS") return "Tên đăng nhập hoặc mật khẩu chưa đúng.";
  if (error.code === "REPORT_QUESTION_SCOPE_FORBIDDEN")
    return "Hãy hỏi về báo cáo trong phạm vi của tài khoản hiện tại.";
  if (error.code === "REPORT_CHAT_MODEL_NOT_CONFIGURED") return "Trợ lý hỏi đáp báo cáo chưa được cấu hình model.";
  if (error.code === "REPORT_CHAT_MODEL_UNAVAILABLE")
    return "Trợ lý hỏi đáp tạm thời không kết nối được model. Vui lòng thử lại sau.";
  if (error.code === "REPORT_CHAT_TIMEOUT") return "Trợ lý hỏi đáp phản hồi quá thời gian cho phép. Vui lòng thử lại.";
  if (error.code === "REPORT_CHAT_INVALID_OUTPUT")
    return "Phản hồi từ trợ lý chưa đạt kiểm tra dữ liệu. Vui lòng thử lại.";
  if (error.code === "REPORT_CHAT_RATE_LIMITED")
    return "Bạn đã hỏi nhiều câu trong một phút. Hãy đợi một chút rồi hỏi tiếp.";
  if (error.code === "REPORT_CHAT_TOOL_LIMIT")
    return "Trợ lý hỏi đáp vượt giới hạn xử lý cho lượt này. Vui lòng đặt câu hỏi ngắn gọn hơn.";
  if (error.code === "USERNAME_TAKEN") return "Tên đăng nhập đã được sử dụng.";
  if (error.code === "INVALID_CURRENT_PASSWORD") return "Mật khẩu hiện tại chưa đúng.";
  if (error.code === "LEARNING_OPERATION_IN_PROGRESS")
    return "Hãy đợi thao tác học tập hiện tại hoàn tất rồi gửi lại yêu cầu.";
  if (error.code === "PASSWORD_UNCHANGED") return "Mật khẩu mới phải khác mật khẩu hiện tại.";
  if (error.code === "EDIT_POLICY_NOT_CONFIGURED") return "Bản chấm này chưa hỗ trợ sửa điểm.";
  if (error.code === "TEACHER_CRITERIA_MUST_BE_WHOLE") return "Điền điểm nguyên từ 0 đến 9 cho từng tiêu chí.";
  if (error.code === "DIRECT_WRITING_REQUIRES_POSTGRES")
    return "Gửi bài thẳng cho giáo viên cần chế độ tài khoản PostgreSQL.";
  if (error.code === "REVIEW_TEACHER_NOT_CONFIGURED")
    return "Hệ thống chưa cấu hình được giáo viên phụ trách duyệt điểm.";
  if (error.code === "REVIEW_FORBIDDEN") return "Tài khoản này không được phân công duyệt điểm.";
  if (error.code === "DIRECT_WRITING_SCORE_REQUIRED") return "Bài nộp trực tiếp cần giáo viên nhập điểm.";
  if (error.code === "LEARNING_ERASURE_PENDING") return "Đợi yêu cầu xóa lịch sử học tập hoàn tất trước khi gửi bài.";
  if (error.code === "PANEL_EVIDENCE_REQUIRED") return "Hồ sơ UC07 cần đủ điểm của cả giám khảo A và B.";
  if (error.code === "PANEL_CANDIDATE_REQUIRED")
    return "Moderator chưa có điểm đề xuất để duyệt. Hãy sửa điểm hoặc từ chối.";
  if (error.code === "UC07_REREVIEW_UNAVAILABLE") return "Lượt hội đồng này chưa hỗ trợ gửi giáo viên duyệt lại.";
  return (
    (messages[error.status] ?? "Yêu cầu UC10 không thành công.") +
    (error.requestId ? " Mã hỗ trợ: " + error.requestId : "")
  );
}
