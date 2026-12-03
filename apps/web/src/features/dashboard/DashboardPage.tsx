import { useCallback, useEffect, useState } from "react";
import { useMotion } from "../../design-system";
import { useSession } from "../auth";
import { useHubLearnerViewModel } from "./adapters/hubViewModel";
import styles from "./DashboardPage.module.css";
import { TodayDock } from "./dock/TodayDock";
import { HubStage } from "./HubStage";
import { ModulePreviewSheet } from "./preview/ModulePreviewSheet";
import type { ModuleId, SpatialStationId } from "./stage3d/types";
import {
  ACE_GUEST_PROMPTS,
  ACE_INTRO,
  ACE_INTRO_STORAGE_KEY,
  GUEST_ACCESS_LABEL,
  STATIONS,
  type Station,
} from "./stations";

function readIntroduced(): boolean {
  try {
    return window.localStorage.getItem(ACE_INTRO_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function markIntroduced() {
  try {
    window.localStorage.setItem(ACE_INTRO_STORAGE_KEY, "1");
  } catch {
    // Bộ nhớ trình duyệt bị chặn: lần sau ACE giới thiệu lại, không ảnh hưởng chức năng.
  }
}

/**
 * ACE Hub (trang chủ `/`): stage Three.js toàn khung (hoặc bản lite khi không có WebGL / giảm chuyển động)
 * với ACE ở giữa và 4 trạm quanh, chữ chạy nền, dock "Hôm nay" ở đáy và sheet xem trước module từ dữ liệu thật.
 */
export function DashboardPage() {
  const session = useSession();
  const { reduced } = useMotion();
  const [introduced, setIntroduced] = useState(readIntroduced);
  const [previewModule, setPreviewModule] = useState<ModuleId | null>(null);
  const [continueOpen, setContinueOpen] = useState(false);

  const learner = session.status === "learner";
  const teacher = session.status === "teacher";
  const signedIn = learner || teacher;

  useEffect(() => {
    if (!learner) setContinueOpen(false);
  }, [learner]);

  const { status: vmStatus, data: vm } = useHubLearnerViewModel(learner, session.identity?.actorId);

  const onIntroduced = useCallback(() => {
    markIntroduced();
    setIntroduced(true);
  }, []);

  const describe = useCallback(
    (station: Station) => {
      if (learner) {
        return vm?.stationStatus[station.id] ?? station.description;
      }
      return signedIn ? station.description : `${station.description} ${GUEST_ACCESS_LABEL[station.guestAccess]}.`;
    },
    [learner, signedIn, vm],
  );

  const priorityStation: SpatialStationId | null = learner ? (vm?.priorityStation ?? null) : teacher ? null : "writing";
  const prompts = learner && vm && vm.acePrompts.length > 0 ? vm.acePrompts : ACE_GUEST_PROMPTS;
  const stageMode = learner && vm && vm.weeklyProgressPercent !== null ? "auth" : "unauth";
  const weeklyProgressPercent = learner ? (vm?.weeklyProgressPercent ?? 0) : 0;
  const overlayOpen = previewModule !== null || (learner && continueOpen);

  return (
    <div className={styles.hub} data-reduced={reduced || undefined}>
      <h1 className="ds-visually-hidden">AIELTS — luyện thi IELTS Academic cùng ACE</h1>

      <div className={styles.marquee} aria-hidden="true">
        <div className={styles.marqueeTrack}>
          <span>AIELTS · Writing · Speaking · Từ vựng · Lộ trình ·</span>
          <span>AIELTS · Writing · Speaking · Từ vựng · Lộ trình ·</span>
        </div>
      </div>

      <div className={styles.stage}>
        <HubStage
          reduced={reduced}
          mode={stageMode}
          weeklyProgressPercent={weeklyProgressPercent}
          activeModule={previewModule}
          overlayOpen={overlayOpen}
          priorityStation={priorityStation}
          describe={describe}
          prompts={prompts}
          intro={introduced ? null : ACE_INTRO}
          onIntroduced={onIntroduced}
          onSelectStation={(station) => {
            setContinueOpen(false);
            setPreviewModule(station.id);
          }}
        />
      </div>

      <TodayDock
        sessionStatus={session.status}
        displayName={session.identity?.displayName}
        viewModel={vm}
        viewModelStatus={vmStatus}
        reduced={reduced}
        continueOpen={continueOpen}
        onOpenContinue={() => {
          setPreviewModule(null);
          setContinueOpen(true);
        }}
        onCloseContinue={() => setContinueOpen(false)}
      />

      <ModulePreviewSheet
        moduleId={previewModule}
        sessionStatus={session.status}
        viewModel={vm}
        viewModelStatus={vmStatus}
        onChangeModule={setPreviewModule}
        onClose={() => setPreviewModule(null)}
      />

      {/* Danh sách trạm dạng chữ cho trình đọc màn hình khi canvas không mang nghĩa. */}
      <ul className="ds-visually-hidden">
        {STATIONS.map((station) => (
          <li key={station.id}>
            {station.title}: {describe(station)}
          </li>
        ))}
      </ul>
    </div>
  );
}
