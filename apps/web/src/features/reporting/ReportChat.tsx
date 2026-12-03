import { MessageCircle, X } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { Button, Dialog, Field, IconButton, Input } from "../../design-system";
import { useSession } from "../auth";
import { ReportQuestionContent, useReportQuestion } from "./ReportQuestion";
import { mondayInReportZone, weekMonday } from "./shared";
import styles from "./reporting.module.css";

const title = "Hỏi trợ lý báo cáo";
const OpenChat = createContext<((week?: string) => void) | null>(null);

export function ReportChatLauncher({ week }: { week: string }) {
  const open = useContext(OpenChat);
  return (
    open && (
      <Button
        aria-haspopup="dialog"
        onClick={(event) => {
          event.currentTarget.focus();
          open(week);
        }}
      >
        Hỏi về báo cáo
      </Button>
    )
  );
}

export function ReportChatProvider({ children }: { children: ReactNode }) {
  const { status, identity } = useSession();
  if (status !== "learner" && status !== "teacher") return <>{children}</>;
  return (
    <SessionReportChat key={`${status}:${identity?.actorId ?? identity?.username}`} teacher={status === "teacher"}>
      {children}
    </SessionReportChat>
  );
}

function SessionReportChat({ children, teacher }: { children: ReactNode; teacher: boolean }) {
  const [open, setOpen] = useState(false);
  const [week, setWeek] = useState(mondayInReportZone);
  const location = useLocation();
  const [params] = useSearchParams();
  const viewport = useRef<HTMLDivElement>(null);
  const question = useReportQuestion(week);

  useEffect(() => {
    if (!open || !window.visualViewport) return;
    const visible = window.visualViewport;
    const node = viewport.current;
    const position = () => {
      node?.style.setProperty("--chat-visible-height", `${visible.height}px`);
      node?.style.setProperty(
        "--chat-bottom-inset",
        `${Math.max(0, window.innerHeight - visible.height - visible.offsetTop)}px`,
      );
    };
    position();
    visible.addEventListener("resize", position);
    visible.addEventListener("scroll", position);
    return () => {
      visible.removeEventListener("resize", position);
      visible.removeEventListener("scroll", position);
    };
  }, [open]);

  function openChat(selectedWeek?: string) {
    if (selectedWeek) setWeek(selectedWeek);
    setOpen(true);
  }

  function openFromShell(event: React.MouseEvent<HTMLButtonElement>) {
    event.currentTarget.focus();
    const isReportPage = location.pathname === "/reports" || location.pathname === "/teacher/approval";
    const selected = params.get("week");
    const routeWeek =
      selected && /^\d{4}-\d{2}-\d{2}$/.test(selected) && Number.isFinite(Date.parse(selected))
        ? weekMonday(selected)
        : mondayInReportZone();
    openChat(isReportPage ? routeWeek : undefined);
  }

  const close = () => setOpen(false);
  return (
    <OpenChat.Provider value={openChat}>
      {children}
      <div ref={viewport}>
        <IconButton
          className={styles.chatLauncher}
          label={title}
          icon={<MessageCircle />}
          variant="secondary"
          size="lg"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={openFromShell}
        />
        <Dialog open={open} onClose={close} className={styles.chatDialog} title={title}>
          <IconButton className={styles.chatClose} label="Đóng trợ lý báo cáo" icon={<X />} onClick={close} />
          <div
            className={styles.chatPanel}
            onClick={(event) => {
              if (event.target instanceof Element && event.target.closest("a[href]")) close();
            }}
          >
            <Field label="Tuần dùng cho câu hỏi báo cáo">
              <Input
                type="date"
                value={week}
                onChange={(event) => {
                  if (event.target.value && Number.isFinite(Date.parse(event.target.value))) {
                    setWeek(weekMonday(event.target.value));
                  }
                }}
              />
            </Field>
            <ReportQuestionContent state={question} teacher={teacher} compact />
          </div>
        </Dialog>
      </div>
    </OpenChat.Provider>
  );
}
