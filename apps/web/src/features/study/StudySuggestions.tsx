import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, StatusBadge } from "../../design-system";
import { studyApi, type StudySnapshot, type StudySuggestion } from "../../services/studyService";
import styles from "./StudySuggestions.module.css";

export interface StudySuggestionsProps {
  onChanged: () => void;
  onNavigateLearning?: () => void;
  initiallyOpen?: boolean;
}

/** Danh sách bài đang làm dở hoặc bài gợi ý bổ sung; bài để dành chỉ vào lịch sau khi người học duyệt đề xuất. */
export function StudySuggestions({ onChanged, onNavigateLearning, initiallyOpen = false }: StudySuggestionsProps) {
  const [items, setItems] = useState<StudySuggestion[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const summary = useRef<HTMLElement>(null);
  const navigatedHere = useRef(false);
  const navigate = useNavigate();

  async function load() {
    try {
      const result = await studyApi<{ suggestions: StudySuggestion[] }>("/suggestions");
      setItems(Array.isArray(result.suggestions) ? result.suggestions : []);
    } catch {
      /* Gợi ý thất bại không được che khuất lộ trình đang áp dụng. */
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!initiallyOpen) {
      navigatedHere.current = false;
    } else if (summary.current && !navigatedHere.current) {
      navigatedHere.current = true;
      summary.current.focus({ preventScroll: true });
      summary.current.scrollIntoView?.({ block: "start" });
    }
  }, [initiallyOpen, items.length]);

  async function choose(item: StudySuggestion, launch: boolean) {
    if (busy) return;
    setBusy(item.id);
    setError("");
    try {
      const snapshot = await studyApi<StudySnapshot>();
      const result = await studyApi<{ activity_id: string; href: string }>(`/resources/${item.id}`, {
        revision: snapshot.revision,
        request_id: crypto.randomUUID(),
      });
      if (launch) {
        onNavigateLearning?.();
        navigate(result.href);
      } else {
        await load();
        onChanged();
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  if (!items.length && !initiallyOpen) return null;

  return (
    <details className={styles.root} open={initiallyOpen || undefined}>
      <summary ref={summary} className={styles.summary}>
        <span>Tiếp tục &amp; bài gợi ý</span>
        <StatusBadge tone="info">{items.length}</StatusBadge>
      </summary>
      <div className={styles.body}>
        <p>Giữ bản nháp, tránh chọn lại đề đã làm. Bài để dành chỉ vào lịch sau khi bạn áp dụng đề xuất phù hợp.</p>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        {initiallyOpen && !items.length ? (
          <Button variant="secondary" to="/writing">
            Mở thư viện đề Writing
          </Button>
        ) : null}
        <ul className={styles.list}>
          {items.map((item) => (
            <li key={item.id} className={styles.item}>
              <div className={styles.itemInfo}>
                <strong>{item.title}</strong>
                <p>{item.reason}</p>
              </div>
              <div className={styles.actions}>
                {item.kind === "resume" ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    to={item.href || "/study"}
                    iconEnd={<ArrowRight size={15} />}
                    onClick={() => onNavigateLearning?.()}
                  >
                    Tiếp tục học
                  </Button>
                ) : (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={Boolean(busy)}
                      onClick={() => void choose(item, true)}
                    >
                      Học bài này
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={Boolean(busy) || item.saved}
                      onClick={() => void choose(item, false)}
                    >
                      {item.saved ? "Đã để dành" : "Để dành cho kế hoạch"}
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
