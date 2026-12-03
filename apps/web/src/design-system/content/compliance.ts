/**
 * Câu tuân thủ chuẩn (docs/design-system/content-and-compliance.md). Dùng hằng số này, không gõ lại câu chữ.
 * Đổi nội dung = PR của DS owner, cập nhật tài liệu cùng lúc.
 */
export const compliance = {
  AI_SCORE_DISCLAIMER: "Điểm ước lượng do AI chấm, chỉ dùng để luyện tập, không thay thế điểm thi chính thức.",
  TEACHER_APPROVED: "Giáo viên đã duyệt điểm này.",
  PENDING_TEACHER_REVIEW: "Điểm này đang chờ giáo viên duyệt. Kết quả sẽ hiển thị sau khi được duyệt.",
  SM2_DECOUPLE_NOTICE:
    "Kho từ vựng SM-2 đo mức độ ghi nhớ và thẻ đến hạn — không quy đổi số từ đã học thành Band điểm IELTS.",
  BRAND_DISCLAIMER: "AIELTS là sản phẩm luyện tập, không liên kết với các tổ chức sở hữu thương hiệu IELTS.",
  AI_DRAFT_UNREVIEWED: "Nội dung do AI soạn, chưa có người rà.",
  NOT_IMPLEMENTED: "501 · Chưa triển khai",
  DEMO_DATA: "Bạn đang xem dữ liệu mẫu. Thay đổi chỉ nằm trong kho thử nghiệm.",
  GUEST_TRIAL_EXHAUSTED:
    "Bạn đã dùng hết lượt thử trên thiết bị này. Đăng ký miễn phí để tiếp tục luyện và lưu kết quả.",
  GUEST_RESULT_NOT_SAVED: "Kết quả dùng thử không được lưu. Đăng ký để lưu lịch sử luyện tập.",
  PRONUNCIATION_NOT_ASSESSED: "Chưa đánh giá — chế độ văn bản không chấm phát âm.",
  SPEAKING_TEXT_OVERALL_NOTE: "Band tổng ở chế độ văn bản không tính tiêu chí Pronunciation.",
  WORD_COUNT_SOURCE: "Số từ do hệ thống đếm khi chấm; bộ đếm khi đang viết chỉ để tham khảo.",
  AUDIO_RETENTION_NOTICE: "Bản ghi âm sẽ bị xóa sau khi chuyển thành transcript, trừ khi bạn đồng ý giữ lại.",
  AUDIO_NOT_SHARED: "Học viên chưa đồng ý chia sẻ bản ghi âm gốc; chỉ hiển thị transcript.",
} as const;

/** Nhãn chữ cho cờ của kết quả chấm Writing (UC-02). Mỗi cờ luôn hiển thị bằng chữ, không chỉ bằng màu. */
export const FLAG_LABELS = {
  under_length: "Chưa đủ số từ tối thiểu (Task 1: 150 từ, Task 2: 250 từ)",
  off_topic: "Có dấu hiệu lạc đề",
  possible_plagiarism: "Có đoạn trùng nhiều với bài mẫu công khai",
  injection_detected:
    "Phát hiện câu chỉ dẫn chèn vào bài. Hệ thống đã bỏ qua câu này khi chấm và trừ 1 band ở TA/TR và CC (điểm tổng giảm 0,5) vì đây là nội dung không liên quan đến đề.",
} as const;

export type AssessmentFlag = keyof typeof FLAG_LABELS;

/** "Còn {remaining}/{limit} lượt dùng thử trên thiết bị này." — số lượt luôn lấy từ server. */
export function guestTrialRemaining(remaining: number, limit: number): string {
  return `Còn ${remaining}/${limit} lượt dùng thử trên thiết bị này.`;
}

/**
 * Định dạng band theo quy ước IELTS: một chữ số thập phân, dấu chấm (6.5).
 * KHÔNG làm tròn hay quy đổi: band do backend/harness tính (AGENTS.md §1), FE chỉ hiển thị.
 * Điểm tiêu chí của hội đồng UC07 là trung bình theo bước 0.25 (6.25, 6.75): giữ đủ hai chữ số,
 * vì toFixed(1) sẽ biến 6.25 thành "6.3".
 */
export function formatBand(value: number): string {
  return Number.isInteger(value * 10) ? value.toFixed(1) : String(value);
}
