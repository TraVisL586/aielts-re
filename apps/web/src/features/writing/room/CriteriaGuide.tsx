import { ChevronDown, ChevronUp } from "lucide-react";
import { useId, useState } from "react";
import { Button, Chip } from "../../../design-system";
import styles from "./WritingRoom.module.css";

const COMMON = [
  {
    code: "CC",
    title: "Coherence & Cohesion",
    desc: "Chia đoạn hợp lý, ý nối tiếp nhau, từ nối và phép thay thế dùng đúng chỗ.",
  },
  { code: "LR", title: "Lexical Resource", desc: "Vốn từ đủ rộng, dùng đúng nghĩa, đúng collocation, đúng chính tả." },
  {
    code: "GRA",
    title: "Grammatical Range & Accuracy",
    desc: "Có cả câu đơn và câu phức, ngữ pháp và dấu câu chính xác.",
  },
];

/** Bốn tiêu chí chấm, mở sẵn; người học có thể thu gọn để dành chỗ cho đề. */
export function CriteriaGuide({ taskType }: { taskType: "Task 1" | "Task 2" }) {
  const [open, setOpen] = useState(true);
  const bodyId = useId();
  const first =
    taskType === "Task 1"
      ? {
          code: "TA",
          title: "Task Achievement",
          desc: "Mô tả đầy đủ các ý chính, so sánh dữ liệu logic và có tổng quan rõ ràng.",
        }
      : {
          code: "TR",
          title: "Task Response",
          desc: "Trả lời đủ các phần của đề, quan điểm rõ, ý được giải thích và có dẫn chứng.",
        };

  return (
    <section className={styles.criteria} aria-label="Cách chấm">
      <div className={styles.criteriaHead}>
        <div>
          <p className={styles.kicker}>Cách chấm</p>
          <h3 className={styles.criteriaTitle}>Bốn tiêu chí</h3>
          <p className={styles.muted}>Mỗi tiêu chí chiếm 25% điểm {taskType}</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((value) => !value)}
          iconEnd={open ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
        >
          {open ? "Thu gọn" : "Xem tiêu chí"}
        </Button>
      </div>
      {/* Không dùng thuộc tính hidden: display của .criteriaList sẽ ghi đè nó và danh sách không ẩn. */}
      {open ? (
        <ul id={bodyId} className={styles.criteriaList}>
          {[first, ...COMMON].map((item) => (
            <li key={item.code}>
              <Chip tone="info">{item.code}</Chip>
              <div>
                <strong>{item.title}</strong>
                <p className={styles.muted}>{item.desc}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
