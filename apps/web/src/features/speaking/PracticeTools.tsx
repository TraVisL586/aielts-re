import styles from "./Media.module.css";
import { Lightbulb, NotebookPen } from "lucide-react";
import type { Part } from "../../services/speakingService";

export const PART_GUIDANCE: Record<Part, { seconds: number; title: string; hint: string }> = {
  1: {
    seconds: 45,
    title: "Trả lời tự nhiên",
    hint: "Nêu câu trả lời trực tiếp, giải thích một lý do rồi thêm ví dụ từ cuộc sống của bạn.",
  },
  2: {
    seconds: 120,
    title: "Kể một câu chuyện",
    hint: "Ghi vài từ khóa theo cue card. Mở bằng bối cảnh, kể chi tiết chính rồi giải thích điều khiến trải nghiệm đó đáng nhớ.",
  },
  3: {
    seconds: 90,
    title: "Phát triển quan điểm",
    hint: "Nêu quan điểm, giải thích nguyên nhân, đưa ví dụ rồi cân nhắc một góc nhìn khác hoặc hệ quả.",
  },
};

export function PartTwoNotes({ defaultOpen = false }: { defaultOpen?: boolean }) {
  return (
    <details className={styles.notesCard} open={defaultOpen || undefined}>
      <summary>
        <NotebookPen size={17} aria-hidden="true" /> Ghi chú chuẩn bị (Part 2)
      </summary>
      <label>
        <span className={styles.srOnly}>Ghi chú chuẩn bị cho Part 2</span>
        <textarea rows={3} maxLength={1000} placeholder="Từ khóa, ý chính theo cue card, một ví dụ ngắn…" />
      </label>
    </details>
  );
}

export function PracticeTools({ part }: { part: Part }) {
  return (
    <div className={styles.practiceTools}>
      <details>
        <summary>
          <Lightbulb size={17} aria-hidden="true" /> Gợi ý triển khai
        </summary>
        <p>{PART_GUIDANCE[part].hint}</p>
      </details>
      {part === 2 && <PartTwoNotes />}
    </div>
  );
}
