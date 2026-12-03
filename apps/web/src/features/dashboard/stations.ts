/** Bốn trạm của Hub (docs/ux/sitemap.md). Chữ mô tả tính năng thật đã có, không chứa số liệu. */
export type StationId = "vocabulary" | "writing" | "speaking" | "study";

export interface Station {
  id: StationId;
  title: string;
  description: string;
  href: string;
  /** Khách dùng được ngay (tra từ, dùng thử chấm) hay phải đăng nhập. */
  guestAccess: "open" | "trial" | "login";
}

export const STATIONS: readonly Station[] = [
  {
    id: "writing",
    title: "Writing",
    description: "Task 1 và Task 2, nhận xét theo bốn tiêu chí chấm.",
    href: "/writing",
    guestAccess: "trial",
  },
  {
    id: "speaking",
    title: "Speaking",
    description: "Luyện từng Part hoặc thi thử với giám khảo AI.",
    href: "/speaking",
    guestAccess: "trial",
  },
  {
    id: "vocabulary",
    title: "Từ vựng",
    description: "Tra nghĩa theo ngữ cảnh, ôn đúng lúc sắp quên.",
    href: "/vocabulary",
    guestAccess: "open",
  },
  {
    id: "study",
    title: "Lộ trình học",
    description: "Kế hoạch tuần theo mục tiêu bạn tự đặt.",
    href: "/study",
    guestAccess: "login",
  },
];

export const GUEST_ACCESS_LABEL: Record<Station["guestAccess"], string> = {
  open: "Miễn phí",
  trial: "Dùng thử",
  login: "Cần tài khoản",
};

/** Câu nhắc của ACE cho khách (ace-mascot.md: 4 câu cố định theo 4 chức năng). */
export const ACE_INTRO =
  "Chào bạn, mình là ACE, bạn đồng hành luyện IELTS Academic. Bấm vào mình bất cứ lúc nào để nghe gợi ý nhé.";

export const ACE_GUEST_PROMPTS: readonly string[] = [
  "Writing: chọn một đề Task 1 hoặc Task 2, viết xong là có nhận xét theo bốn tiêu chí. Số từ do hệ thống đếm, không để AI tự khai.",
  "Speaking: luyện từng Part hoặc thi thử đủ ba phần với giám khảo AI, nghe lại bản ghi trước khi chấm.",
  "Từ vựng: tra nghĩa ngay không cần tài khoản; đăng nhập để lưu thẻ và ôn ngắt quãng theo SM-2.",
  "Lộ trình: đặt mục tiêu band, mình gợi ý kế hoạch tuần và bạn duyệt trước khi áp dụng.",
];

export const ACE_INTRO_STORAGE_KEY = "aielts_ace_introduced_v1";
