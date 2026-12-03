import { Headphones } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  Button,
  clearWorkspaceScrollPositions,
  ConfirmDialog,
  DemoDataNotice,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  GlassSurface,
  LoadingState,
  PageHeader,
  tabId,
  tabPanelId,
  Tabs,
  Textarea,
  Toast,
} from "../../design-system";
import { onSessionExpired } from "../../services/http";
import {
  isDemoDataEnabled,
  vocabApi,
  VocabularyError,
  type Card,
  type DictionaryLookup,
  type InstantResult,
  type Privacy,
  type Sense,
  type Session,
  type Stats,
} from "../../services/vocabularyService";
import { loginHref, useSession } from "../auth";
import { clearAllContextHandoffs, consumeContextHandoff } from "./contextHandoff";
import { ExploreView } from "./ExploreView";
import { GuestHome } from "./home/GuestHome";
import { LearnerHome } from "./home/LearnerHome";
import type { VocabularyHomeView } from "./home/types";
import { NotebookView } from "./NotebookView";
import { clearAllReviewDrafts, clearReviewDraft, type PendingVocabularyRequest } from "./reviewDraft";
import { useVocabularyAudio } from "./useVocabularyAudio";
import { VocabularyDetail } from "./VocabularyDetail";
import styles from "./VocabularyRoute.module.css";
import { VocabularySummary } from "./VocabularySummary";
import { dueLabel } from "./vocabularyPresentation";

const newRequestId = () => crypto.randomUUID();
const VALID_SCREENS = new Set(["home", "detail", "review", "summary"]);
const VALID_VIEWS = new Set(["today", "saved", "explore"]);

function VocabularyWorkspace({ ownerKey }: { ownerKey: string }) {
  const [params, setParams] = useSearchParams();
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const navigate = useNavigate();

  const rawScreen = params.get("screen") || "";
  const screen = VALID_SCREENS.has(rawScreen) ? rawScreen : "home";
  const senseId = params.get("sense");
  const query = params.get("q") || "";
  const topic = params.get("topic") || "";
  const cardFilter = params.get("filter") || "";
  const rawView = params.get("view") || "";
  const homeView: VocabularyHomeView = VALID_VIEWS.has(rawView)
    ? (rawView as VocabularyHomeView)
    : query
      ? "explore"
      : "today";

  const [senses, setSenses] = useState<Sense[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [privacy, setPrivacy] = useState<Privacy | null>(null);
  const [topicWords, setTopicWords] = useState<{ word: string; topic: string }[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [pickedWord, setPickedWord] = useState("");
  const [limit, setLimit] = useState(5);
  const [mode, setMode] = useState("auto");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const [notice, setNotice] = useState("");
  const [justSavedNotice, setJustSavedNotice] = useState(false);

  const [dictionary, setDictionary] = useState<DictionaryLookup | null>(null);
  const [accent, setAccent] = useState("en-GB");
  const [instant, setInstant] = useState(false);
  const [instantAnswer, setInstantAnswer] = useState("");
  const [instantResult, setInstantResult] = useState<InstantResult | null>(null);
  const [note, setNote] = useState("");
  const [justSaved, setJustSaved] = useState<Card | null>(null);

  const [deleteCard, setDeleteCard] = useState<Card | null>(null);
  const [eraseOpen, setEraseOpen] = useState(false);
  const [report, setReport] = useState<{ sense_id: string; event_id?: string } | null>(null);
  const [reportNote, setReportNote] = useState("");

  const pending = useRef<PendingVocabularyRequest | null>(null);
  const working = useRef(false);

  const sense = senses.find((item) => item.sense_id === senseId);
  const saved =
    cards.find((card) => card.sense_id === senseId) || (justSaved?.sense_id === senseId ? justSaved : undefined);
  const sourceContext = useMemo(() => consumeContextHandoff(params, ownerKey), [ownerKey, params]);
  const returnTo = params.get("returnTo");
  const safeReturn = returnTo?.startsWith("/writing") || returnTo?.startsWith("/speaking") ? returnTo : null;
  const fromSummary = params.get("from") === "summary";
  const audio = useVocabularyAudio(`${screen}:${senseId || ""}`, accent, setNotice);

  const updateParams = useCallback(
    (values: Record<string, string>) => {
      const next = new URLSearchParams(params);
      Object.entries(values).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
      setParams(next, { replace: true });
    },
    [params, setParams],
  );

  const refresh = useCallback(async () => {
    const [cardsRes, statsRes] = await Promise.all([vocabApi<{ cards: Card[] }>("/cards"), vocabApi<Stats>("/stats")]);
    setCards(cardsRes.cards);
    setStats(statsRes);
    return statsRes;
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError("");
    setErrorCode("");
    try {
      const [catalogRes, latestStats] = await Promise.all([
        vocabApi<{ senses: Sense[] }>("/catalog/search", { q: "", context: sourceContext }),
        refresh(),
      ]);
      setSenses(catalogRes.senses);
      vocabApi<Privacy>("/privacy")
        .then(setPrivacy)
        .catch(() => setPrivacy(null));
      vocabApi<{ words: { word: string; topic: string }[] }>("/topic-words")
        .then((res) => setTopicWords(res?.words || []))
        .catch(() => setTopicWords([]));

      let cachedSession: string | null = null;
      try {
        cachedSession = localStorage.getItem("uc06-session");
      } catch {
        /* Optional fallback. */
      }
      const currentParams = paramsRef.current;
      const sid =
        currentParams.get("session") ||
        (latestStats.active_session_id !== undefined ? latestStats.active_session_id : cachedSession);
      if (!sid) {
        setSession(null);
      } else {
        try {
          const loadedSession = await vocabApi<Session>(`/sessions/${encodeURIComponent(sid)}`);
          setSession(loadedSession);
          try {
            localStorage.setItem("uc06-session", sid);
          } catch {
            /* Optional cache. */
          }
        } catch (err) {
          if (currentParams.get("study_activity") && currentParams.get("session")) throw err;
          if (err instanceof VocabularyError && err.code === "SESSION_NOT_FOUND") {
            setSession(null);
            clearReviewDraft(sid, ownerKey);
            try {
              localStorage.removeItem("uc06-session");
            } catch {
              /* Optional cache. */
            }
          } else {
            throw err;
          }
        }
      }
    } catch (err) {
      setError((err as Error).message);
      setErrorCode(err instanceof VocabularyError ? err.code : "");
    } finally {
      setLoading(false);
    }
  }, [ownerKey, refresh, sourceContext]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    let current = true;
    setDictionary(null);
    if (sense) {
      vocabApi<DictionaryLookup>(`/dictionary?q=${encodeURIComponent(sense.word)}`)
        .then((res) => {
          if (current) setDictionary(res?.entries ? res : null);
        })
        .catch(() => {
          if (current) setDictionary(null);
        });
    }
    return () => {
      current = false;
    };
  }, [sense]);

  useEffect(() => {
    setNote(saved?.note || "");
    setInstant(false);
    setInstantResult(null);
    setInstantAnswer("");
  }, [senseId, saved?.note]);

  function go(next: string, id?: string, sid?: string, from?: string) {
    if (next === "review" && sid) {
      const studyActivity = params.get("study_activity");
      navigate(
        `/vocabulary/review/${encodeURIComponent(sid)}${
          studyActivity ? `?study_activity=${encodeURIComponent(studyActivity)}` : ""
        }`,
      );
      return;
    }
    setError("");
    setErrorCode("");
    setNotice("");
    setJustSavedNotice(false);
    setCustomOpen(false);
    const nextParams = new URLSearchParams(params);
    if (screen === "home" && !nextParams.has("view")) nextParams.set("view", homeView);
    ["screen", "sense", "session", "from", "context"].forEach((key) => nextParams.delete(key));
    if (next === "home") {
      nextParams.delete("study_activity");
      nextParams.delete("ctx");
    }
    if (next !== "home") nextParams.set("screen", next);
    if (id) nextParams.set("sense", id);
    if (sid) nextParams.set("session", sid);
    if (from) nextParams.set("from", from);
    if (safeReturn) nextParams.set("returnTo", safeReturn);
    setParams(nextParams);
  }

  function goHomeToday() {
    const nextParams = new URLSearchParams(params);
    ["screen", "sense", "session", "from", "study_activity", "ctx", "context"].forEach((key) => nextParams.delete(key));
    nextParams.set("view", "today");
    setParams(nextParams);
    setError("");
    setErrorCode("");
    setNotice("");
    setJustSavedNotice(false);
  }

  function makeRequest(kind: string, data: Record<string, unknown>) {
    if (pending.current?.kind !== kind) {
      pending.current = { kind, payload: { ...data, request_id: newRequestId() } };
    }
    return pending.current.payload;
  }

  async function runAction(operation: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError("");
    setErrorCode("");
    setNotice("");
    setJustSavedNotice(false);
    try {
      await operation();
    } catch (err) {
      if (
        err instanceof VocabularyError &&
        !["CONNECTION_ERROR", "STORAGE_BUSY", "STORAGE_UNAVAILABLE", "AUTH_REQUIRED"].includes(err.code)
      ) {
        pending.current = null;
      }
      setError((err as Error).message);
      setErrorCode(err instanceof VocabularyError ? err.code : "");
      setDeleteCard(null);
      setEraseOpen(false);
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  async function startSession() {
    await runAction(async () => {
      const created = await vocabApi<Session>("/sessions", makeRequest("start", { limit, mode }));
      pending.current = null;
      setSession(created);
      try {
        localStorage.setItem("uc06-session", created.session_id);
      } catch {
        /* Optional cache. */
      }
      const studyActivity = params.get("study_activity");
      navigate(
        `/vocabulary/review/${encodeURIComponent(created.session_id)}${
          studyActivity ? `?study_activity=${encodeURIComponent(studyActivity)}` : ""
        }`,
      );
    });
  }

  async function saveDetailSense() {
    if (!sense) return;
    await runAction(async () => {
      let message = "Nghĩa này đã có trong sổ tay nên không tạo thêm thẻ.";
      try {
        const card = await vocabApi<Card>(
          "/add",
          makeRequest(`add:${sense.sense_id}`, {
            sense_id: sense.sense_id,
            source_context: sourceContext,
          }),
        );
        setJustSaved(card);
        message = `Đã lưu nghĩa “${sense.definition_vi}”. Lần ôn đầu: ${dueLabel(card.due_date)}.`;
      } catch (err) {
        if (!(err instanceof VocabularyError) || err.code !== "DUPLICATE_CARD") throw err;
      }
      pending.current = null;
      try {
        await refresh();
      } catch {
        message += " Chưa cập nhật được danh sách; hãy tải lại để đối chiếu.";
      }
      setNotice(message);
    });
  }

  async function manageCard(card: Card, action: string) {
    await runAction(async () => {
      await vocabApi(`/cards/${encodeURIComponent(card.card_id)}/manage`, {
        action,
        note,
        expected_version: card.version,
      });
      setJustSaved(null);
      await refresh();
      setDeleteCard(null);
      setNotice(action === "delete" ? "Đã xóa thẻ và tiến độ của nghĩa này." : "Đã cập nhật sổ tay.");
    });
  }

  async function instantCheck() {
    if (!sense) return;
    await runAction(async () => {
      setInstantResult(
        await vocabApi<InstantResult>("/instant", {
          sense_id: sense.sense_id,
          answer: instantAnswer,
        }),
      );
    });
  }

  async function eraseAll() {
    await runAction(async () => {
      const result = await vocabApi<{ cards: number; reviews: number }>("/learner-data/erase", {
        confirm: "XOA",
      });
      try {
        localStorage.removeItem("uc06-session");
      } catch {
        /* Server erasure completed. */
      }
      clearAllReviewDrafts();
      clearAllContextHandoffs();
      setJustSaved(null);
      setSession(null);
      setEraseOpen(false);
      await refresh();
      setNotice(`Đã xóa ${result.cards} thẻ và ${result.reviews} lượt ôn của bạn.`);
    });
  }

  async function sendReport() {
    if (!report) return;
    await runAction(async () => {
      await vocabApi(
        "/reports",
        makeRequest(`report:${report.sense_id}:${reportNote}`, {
          ...report,
          note: reportNote,
        }),
      );
      pending.current = null;
      setReport(null);
      setReportNote("");
      setNotice("Đã ghi nhận vấn đề để nhóm rà soát. Lịch ôn của bạn không đổi.");
    });
  }

  function showCreated(item: Sense) {
    setSenses((current) => [...current.filter((s) => s.sense_id !== item.sense_id), item]);
    setCustomOpen(false);
    go("detail", item.sense_id);
  }

  // Giữ tương thích đường dẫn cũ ?screen=review&session=... -> chuyển thẳng sang /vocabulary/review/:sessionId.
  const reviewTargetSession = params.get("session") || session?.session_id;
  if (screen === "review" && !loading && reviewTargetSession) {
    const studyActivity = params.get("study_activity");
    return (
      <Navigate
        to={`/vocabulary/review/${encodeURIComponent(reviewTargetSession)}${
          studyActivity ? `?study_activity=${encodeURIComponent(studyActivity)}` : ""
        }`}
        replace
      />
    );
  }

  const demoMode = isDemoDataEnabled();
  const titleByScreen: Record<string, string> = {
    home: "Từ vựng",
    detail: "Hiểu từ trong ngữ cảnh",
    summary: "Tổng kết buổi ôn",
    review: "Buổi ôn từ vựng",
  };

  return (
    <div className={styles.page} data-screen={screen} data-home-view={homeView}>
      <PageHeader
        title={titleByScreen[screen] || "Từ vựng"}
        description={screen === "home" ? "Ôn ngắt quãng theo từng nghĩa trong ngữ cảnh câu của bạn." : undefined}
        back={screen === "detail" ? { to: "/vocabulary", label: "Về Từ vựng" } : undefined}
      />

      {demoMode ? <DemoDataNotice scope="Từ vựng" /> : null}

      <Toast
        open={Boolean(notice)}
        tone="info"
        message={notice}
        action={screen === "home" && justSavedNotice ? { label: "Về ôn hôm nay", onClick: goHomeToday } : undefined}
        onDismiss={() => {
          setNotice("");
          setJustSavedNotice(false);
        }}
      />

      {loading ? (
        <LoadingState label="Đang mở sổ tay từ vựng của bạn…" />
      ) : error && !senses.length && !cards.length && !report ? (
        <ErrorState
          title={errorCode === "PENDING_ERASURE" ? "Tài khoản đang chờ xóa dữ liệu" : undefined}
          message={error}
          onRetry={errorCode === "PENDING_ERASURE" ? undefined : () => void loadWorkspace()}
          secondaryAction={
            errorCode === "PENDING_ERASURE" ? (
              <Button variant="secondary" to="/account">
                Kiểm tra tài khoản
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {error && !report ? (
            <div className={styles.inlineAlert} role="alert">
              <p>{error}</p>
            </div>
          ) : null}

          {screen === "review" ? (
            <EmptyState
              title="Không có phiên đang mở"
              description="Chọn bắt đầu một buổi ôn từ màn Ôn hôm nay."
              action={
                <Button variant="secondary" onClick={goHomeToday}>
                  Về Ôn hôm nay
                </Button>
              }
            />
          ) : null}

          {screen === "detail" ? (
            <div className={styles.detailStack}>
              <VocabularyDetail
                sense={sense}
                senses={senses}
                saved={saved}
                justSaved={justSaved}
                sourceContext={sourceContext}
                safeReturn={safeReturn}
                fromSummary={fromSummary}
                sessionId={session?.session_id}
                homeView={homeView}
                dictionary={dictionary}
                audioStatus={audio.status}
                accent={accent}
                busy={busy}
                savingPending={Boolean(busy && pending.current?.kind.startsWith("add:"))}
                instant={instant}
                instantAnswer={instantAnswer}
                instantResult={instantResult}
                note={note}
                onGo={go}
                onGoHomeToday={goHomeToday}
                onSpeak={(word) => void audio.speak(word)}
                onAccentChange={setAccent}
                onSave={() => void saveDetailSense()}
                onToggleInstant={() => setInstant((value) => !value)}
                onInstantAnswerChange={setInstantAnswer}
                onInstantCheck={() => void instantCheck()}
                onNoteChange={setNote}
                onManage={(card, action) => void manageCard(card, action)}
                onRequestDelete={setDeleteCard}
                onOpenReport={(id) => setReport({ sense_id: id })}
                onNotice={setNotice}
              />
            </div>
          ) : null}

          {screen === "summary" ? (
            session ? (
              <VocabularySummary
                session={session}
                busy={busy}
                studyActivityId={params.get("study_activity")}
                onHome={goHomeToday}
                onStart={() => void startSession()}
                onResume={() => navigate(`/vocabulary/review/${encodeURIComponent(session.session_id)}`)}
                onDetail={(id) => go("detail", id, session.session_id, "summary")}
              />
            ) : (
              <EmptyState
                title="Chưa có kết quả buổi ôn"
                description="Hãy mở Ôn hôm nay để bắt đầu một phiên ôn tập."
                action={
                  <Button variant="secondary" onClick={goHomeToday}>
                    Về Ôn hôm nay
                  </Button>
                }
              />
            )
          ) : null}

          {screen === "home" ? (
            <>
              <div className={styles.tabBarWrap}>
                <Tabs
                  idBase="vocab-home"
                  label="Không gian từ vựng"
                  value={homeView}
                  onChange={(nextView) => {
                    setCustomOpen(false);
                    updateParams({ view: nextView });
                  }}
                  items={[
                    {
                      value: "today",
                      label: (
                        <>
                          <span>Ôn hôm nay</span>
                          {stats?.due ? <span className={styles.tabBadge}>{stats.due}</span> : null}
                        </>
                      ),
                    },
                    {
                      value: "saved",
                      label: (
                        <>
                          <span>Sổ tay của tôi</span>
                          <span className={styles.tabBadge}>{cards.length}</span>
                        </>
                      ),
                    },
                    { value: "explore", label: "Khám phá" },
                  ]}
                />
              </div>

              <div
                role="tabpanel"
                id={tabPanelId("vocab-home", homeView)}
                aria-labelledby={tabId("vocab-home", homeView)}
              >
                {homeView === "today" ? (
                  <LearnerHome
                    cards={cards}
                    stats={stats}
                    activeSession={session}
                    privacy={privacy}
                    isDemo={demoMode}
                    limit={limit}
                    mode={mode}
                    busy={busy}
                    onLimit={(value) => {
                      setLimit(value);
                      pending.current = null;
                    }}
                    onMode={(value) => {
                      setMode(value);
                      pending.current = null;
                    }}
                    onStart={() => void startSession()}
                    onResume={() => {
                      if (session) navigate(`/vocabulary/review/${encodeURIComponent(session.session_id)}`);
                    }}
                    onSelectDetail={(id) => go("detail", id)}
                    onOpenExplore={() => updateParams({ view: "explore" })}
                    onOpenNotebook={() => updateParams({ view: "saved" })}
                    onEraseClick={() => setEraseOpen(true)}
                  />
                ) : null}

                {homeView === "saved" ? (
                  <NotebookView
                    cards={cards}
                    query={query}
                    topic={topic}
                    cardFilter={cardFilter}
                    sourceContext={sourceContext}
                    customOpen={customOpen}
                    busy={busy}
                    onQueryChange={(value) => {
                      setPickedWord("");
                      updateParams({ q: value });
                    }}
                    onTopicChange={(value) => {
                      setPickedWord("");
                      updateParams({ topic: value });
                    }}
                    onFilterChange={(value) => updateParams({ filter: value })}
                    onToggleCustom={() => setCustomOpen((value) => !value)}
                    onSenseCreated={showCreated}
                    onSelectDetail={(id) => go("detail", id)}
                    onManageCard={(card, action) => void manageCard(card, action)}
                    onRequestDelete={setDeleteCard}
                    onOpenExplore={(word) =>
                      updateParams(
                        word
                          ? { view: "explore", q: word, filter: "" }
                          : { view: "explore", q: "", topic: "", filter: "" },
                      )
                    }
                    onClearFilters={() => updateParams({ q: "", topic: "", filter: "" })}
                  />
                ) : null}

                {homeView === "explore" ? (
                  <ExploreView
                    query={query}
                    topic={topic}
                    pickedWord={pickedWord}
                    sourceContext={sourceContext}
                    senses={senses}
                    cards={cards}
                    topicWords={topicWords}
                    customOpen={customOpen}
                    onQueryChange={(value) => updateParams({ q: value })}
                    onTopicChange={(value) => updateParams({ topic: value })}
                    onPickWord={setPickedWord}
                    onToggleCustom={() => setCustomOpen((value) => !value)}
                    onSenseCreated={showCreated}
                    onCoachFinished={async () => {
                      await refresh();
                    }}
                    onSenseSaved={async (item, outcome) => {
                      const result = await vocabApi<{ senses: Sense[] }>("/catalog/search", {
                        q: "",
                        context: sourceContext,
                      });
                      setSenses(result.senses);
                      await refresh();
                      setJustSavedNotice(outcome !== "duplicate");
                      setNotice(
                        outcome === "duplicate"
                          ? `Nghĩa của “${item.word}” đã có trong sổ tay nên không tạo thêm thẻ.`
                          : `Đã lưu “${item.word}” vào sổ tay. Mở Ôn hôm nay để xem lịch và bắt đầu khi đến hạn.`,
                      );
                    }}
                    onSelectDetail={(id) => go("detail", id)}
                    onContinueToday={goHomeToday}
                  />
                ) : null}
              </div>
            </>
          ) : null}

          <footer className={styles.footer}>
            <Headphones size={15} aria-hidden="true" />
            <span>Học theo ngữ cảnh · Lịch ôn theo từng nghĩa · Vừa sức mỗi ngày</span>
          </footer>
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteCard)}
        tone="danger"
        title="Xóa nghĩa này khỏi sổ tay?"
        consequence={
          deleteCard
            ? `Thẻ “${deleteCard.sense.word} — ${deleteCard.sense.definition_vi}” và tiến độ riêng của nghĩa này sẽ bị xóa vĩnh viễn.`
            : ""
        }
        cancelLabel="Giữ lại"
        confirmLabel="Xóa thẻ và tiến độ"
        busy={busy}
        onCancel={() => setDeleteCard(null)}
        onConfirm={() => {
          if (deleteCard) void manageCard(deleteCard, "delete");
        }}
      />

      <ConfirmDialog
        open={eraseOpen}
        tone="danger"
        title="Xóa toàn bộ dữ liệu từ vựng?"
        consequence="Mọi thẻ, lịch sử ôn, nghĩa tự soạn, báo vấn đề và phiên coach của bạn sẽ bị xóa vĩnh viễn, không khôi phục được."
        requireText="XOA"
        cancelLabel="Giữ lại"
        confirmLabel="Xóa vĩnh viễn"
        busy={busy}
        onCancel={() => setEraseOpen(false)}
        onConfirm={() => void eraseAll()}
      />

      <Dialog
        open={Boolean(report)}
        onClose={() => {
          if (!busy) setReport(null);
        }}
        title="Báo vấn đề với nội dung này"
        description="Nội dung được lưu để nhóm rà soát, không đổi lịch ôn. Đừng ghi thông tin riêng tư."
        actions={
          <>
            <Button variant="ghost" disabled={busy} onClick={() => setReport(null)}>
              Hủy
            </Button>
            <Button variant="secondary" disabled={busy || !reportNote.trim()} onClick={() => void sendReport()}>
              Gửi báo vấn đề
            </Button>
          </>
        }
      >
        {error && report ? (
          <p className={styles.inlineAlert} role="alert">
            {error}
          </p>
        ) : null}
        <Field label="Mô tả vấn đề">
          <Textarea
            aria-label="Nội dung báo vấn đề"
            value={reportNote}
            onChange={(event) => setReportNote(event.target.value)}
            maxLength={2000}
            autoResize
          />
        </Field>
      </Dialog>
    </div>
  );
}

/** Trang đầu mối của UC06: tra cứu công khai cho khách và workspace 3 tab cho học viên. */
export function VocabularyRoute() {
  const { status, identity } = useSession();
  const [params, setParams] = useSearchParams();
  const location = useLocation();

  const ownerKey =
    status === "learner" || status === "teacher"
      ? identity?.actorId || identity?.username || identity?.displayName || status
      : "guest";

  useEffect(
    () =>
      onSessionExpired(() => {
        clearAllReviewDrafts();
        clearAllContextHandoffs();
        clearWorkspaceScrollPositions();
      }),
    [],
  );

  // Xóa toàn bộ cache/draft cục bộ khi đổi tài khoản hoặc đăng xuất về khách.
  const prevOwnerRef = useRef<string | null>(null);
  useEffect(() => {
    if (status === "loading") return;
    if (prevOwnerRef.current !== null && prevOwnerRef.current !== ownerKey) {
      clearAllReviewDrafts();
      clearAllContextHandoffs();
      clearWorkspaceScrollPositions();
      try {
        localStorage.removeItem("uc06-session");
      } catch {
        /* Optional storage cleanup. */
      }
    }
    prevOwnerRef.current = ownerKey;
  }, [ownerKey, status]);

  if (status === "loading") {
    return <LoadingState label="Đang kiểm tra phiên đăng nhập…" />;
  }

  if (status === "guest" || status === "teacher") {
    const needsLearnerAuth = Boolean(params.get("screen") || params.get("session") || params.get("study_activity"));
    if (status === "guest" && needsLearnerAuth) {
      return <Navigate to={loginHref(`${location.pathname}${location.search}`)} replace />;
    }
    return (
      <div className={styles.page}>
        <PageHeader
          title="Từ vựng"
          description="Tra nghĩa tiếng Anh công khai ngay trên trang; đăng nhập bằng tài khoản học viên để lưu thẻ và ôn SM-2."
        />
        {status === "teacher" ? (
          <GlassSurface as="section" tier="panel" padding="md" radius="lg" role="status">
            <p>
              Sổ tay cá nhân và phiên ôn SM-2 dành cho tài khoản học viên. Bạn vẫn có thể tra từ điển tiếng Anh công
              khai bên dưới.
            </p>
          </GlassSurface>
        ) : null}
        <GuestHome
          initialQuery={params.get("q") || ""}
          onQuerySubmitted={(word) => {
            const next = new URLSearchParams(params);
            next.set("q", word);
            setParams(next, { replace: true });
          }}
        />
      </div>
    );
  }

  return <VocabularyWorkspace key={ownerKey} ownerKey={ownerKey} />;
}
