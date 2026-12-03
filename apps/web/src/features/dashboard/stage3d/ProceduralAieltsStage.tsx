import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { AuthMode, MascotAnchor, MascotMood, ModuleId, SpatialStationId, StationAnchor } from "./types";
import {
  buildAmbientAtmosphere,
  buildCenterpiecePedestal,
  buildOrbitalStationSculpture,
  buildSculptedMascot,
  createSoftShadowTexture,
  type DisposableTracker,
  type StationRig,
} from "./sculptures";
import { stageColor } from "../../../design-system/tokens/stagePalette";

export interface ProceduralStageProps {
  mode: AuthMode;
  mascotMood: MascotMood;
  activeModule: ModuleId | null;
  /** Tạm dừng vòng render sau 300ms khi mở bất kỳ lớp phủ/sheet nào (kể cả sheet Tiếp tục). */
  paused?: boolean;
  highlightedStation: SpatialStationId | null;
  hoveredStation: SpatialStationId | null;
  weeklyProgressPercent: number;
  onSelectModule: (id: ModuleId) => void;
  onHoverStation: (id: SpatialStationId | null) => void;
  onHoverMascot?: (hovered: boolean) => void;
  onMascotClick: () => void;
  onAnchorsChange?: (anchors: StationAnchor[]) => void;
  onMascotAnchorChange?: (anchor: MascotAnchor) => void;
  onWebGLUnavailable: () => void;
}

interface StationPlacementSpec {
  id: SpatialStationId;
  x: number;
  y: number;
  z: number;
  rotY: number;
  phase: number;
}

interface ResponsiveFramingConfig {
  mascotScale: number;
  mascotY: number;
  stationScale: number;
  halfW: number;
  halfH: number;
  lookAtY: number;
  maxZ: number;
  stations: Record<SpatialStationId, Omit<StationPlacementSpec, "id" | "phase">>;
}

const STATION_ORDER: Array<{ id: SpatialStationId; phase: number }> = [
  { id: "vocabulary", phase: 0.2 },
  { id: "writing", phase: 1.5 },
  { id: "speaking", phase: 2.7 },
  { id: "study", phase: 4.0 },
];

const MAX_PIXEL_RATIO = 1.25;
const HIGH_REFRESH_PACE_MS = 14.8;
const DRAWER_PAUSE_DELAY_MS = 300;
const SLOW_RENDER_CPU_MS = 45;
const SOFTWARE_RENDERER_RE = /swiftshader|llvmpipe|software|microsoft basic render/i;

function getFramingConfig(aspect: number): ResponsiveFramingConfig {
  if (aspect < 0.9) {
    // Portrait (390x844, 768x1024): Mascot centered higher/smaller, 4 stations cleanly above & below
    return {
      mascotScale: 0.84,
      mascotY: -0.12,
      stationScale: 0.86,
      halfW: 2.2,
      halfH: 2.86,
      lookAtY: 0.22,
      maxZ: 0.35,
      stations: {
        vocabulary: { x: -1.52, y: 2.38, z: 0.2, rotY: 0.2 },
        writing: { x: 1.52, y: 2.38, z: 0.2, rotY: -0.2 },
        speaking: { x: -1.52, y: -1.68, z: 0.35, rotY: 0.18 },
        study: { x: 1.52, y: -1.68, z: 0.35, rotY: -0.18 },
      },
    };
  }

  if (aspect < 1.28) {
    // Square (800x800): balanced 4-quadrant orbit with zero mascot/pedestal overlap
    return {
      mascotScale: 0.95,
      mascotY: -0.42,
      stationScale: 0.94,
      halfW: 3.04,
      halfH: 2.24,
      lookAtY: 0.39,
      maxZ: 0.35,
      stations: {
        vocabulary: { x: -2.35, y: 1.92, z: 0.2, rotY: 0.24 },
        writing: { x: 2.35, y: 1.92, z: 0.2, rotY: -0.24 },
        speaking: { x: -2.35, y: -0.88, z: 0.35, rotY: 0.22 },
        study: { x: 2.35, y: -0.88, z: 0.35, rotY: -0.22 },
      },
    };
  }

  // Landscape (1280x720, 1440x900, short laptop screens)
  return {
    mascotScale: 1.0,
    mascotY: -0.66,
    stationScale: 1.0,
    halfW: 3.88,
    halfH: 2.02,
    lookAtY: 0.68,
    maxZ: 0.4,
    stations: {
      vocabulary: { x: -3.15, y: 1.46, z: 0.2, rotY: 0.24 },
      writing: { x: 3.15, y: 1.46, z: 0.2, rotY: -0.24 },
      speaking: { x: -3.15, y: -0.34, z: 0.4, rotY: 0.22 },
      study: { x: 3.15, y: -0.34, z: 0.4, rotY: -0.22 },
    },
  };
}

export function ProceduralAieltsStage({
  mode,
  mascotMood,
  activeModule,
  paused = false,
  highlightedStation,
  hoveredStation,
  weeklyProgressPercent,
  onSelectModule,
  onHoverStation,
  onHoverMascot,
  onMascotClick,
  onAnchorsChange,
  onMascotAnchorChange,
  onWebGLUnavailable,
}: ProceduralStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    mode,
    mascotMood,
    activeModule,
    paused,
    highlightedStation,
    hoveredStation,
    weeklyProgressPercent,
  });
  const callbacksRef = useRef({
    onSelectModule,
    onHoverStation,
    onHoverMascot,
    onMascotClick,
    onAnchorsChange,
    onMascotAnchorChange,
    onWebGLUnavailable,
  });

  stateRef.current = {
    mode,
    mascotMood,
    activeModule,
    paused,
    highlightedStation,
    hoveredStation,
    weeklyProgressPercent,
  };
  callbacksRef.current = {
    onSelectModule,
    onHoverStation,
    onHoverMascot,
    onMascotClick,
    onAnchorsChange,
    onMascotAnchorChange,
    onWebGLUnavailable,
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      callbacksRef.current.onWebGLUnavailable();
      return;
    }

    // Fallback sang bản lite nếu trình duyệt chỉ có software rasterizer (SwiftShader/llvmpipe).
    try {
      const gl = renderer.getContext();
      const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
      if (debugInfo) {
        const unmaskedRenderer = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? "");
        if (SOFTWARE_RENDERER_RE.test(unmaskedRenderer)) {
          renderer.dispose();
          callbacksRef.current.onWebGLUnavailable();
          return;
        }
      }
    } catch {
      // Bỏ qua nếu môi trường không cho truy vấn debug renderer info
    }

    let activePixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    const width = container.clientWidth || window.innerWidth || 1280;
    const height = container.clientHeight || window.innerHeight || 720;
    renderer.setPixelRatio(activePixelRatio);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    // Mất ngữ cảnh WebGL giữa chừng (driver reset, hết bộ nhớ GPU) → chuyển sang bản lite.
    const handleContextLost = (event: Event) => {
      event.preventDefault();
      callbacksRef.current.onWebGLUnavailable();
    };
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);

    const disposables: Array<{ dispose: () => void }> = [];
    const track: DisposableTracker = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    const scene = new THREE.Scene();

    // Soft PBR Studio Reflections via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();
    track(envTarget);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 45);

    // Three-Point Studio Lighting with Subtle Warm Coral/Amber Key Accent
    const hemiLight = new THREE.HemisphereLight(stageColor.white, stageColor.blue, 1.0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(stageColor.lightWarm, 1.55);
    keyLight.position.set(4.8, 7.6, 5.8);
    scene.add(keyLight);

    const cyanRimLight = new THREE.DirectionalLight(stageColor.cyan, 1.15);
    cyanRimLight.position.set(-5.2, 3.6, -3.2);
    scene.add(cyanRimLight);

    const warmRimLight = new THREE.DirectionalLight(stageColor.rimWarm, 0.85);
    warmRimLight.position.set(4.5, 2.2, 3.8);
    scene.add(warmRimLight);

    // Shared Studio Clay & Gloss PBR Materials (Physical clearcoat only on hero surfaces)
    const materials = {
      plinth: track(
        new THREE.MeshStandardMaterial({
          color: stageColor.pearl,
          roughness: 0.34,
          metalness: 0.03,
        }),
      ),
      blue: track(
        new THREE.MeshPhysicalMaterial({
          color: stageColor.azure,
          roughness: 0.26,
          metalness: 0.04,
          clearcoat: 0.65,
          clearcoatRoughness: 0.12,
        }),
      ),
      cobaltDark: track(
        new THREE.MeshStandardMaterial({
          color: stageColor.chevron,
          roughness: 0.2,
          metalness: 0.08,
        }),
      ),
      cobaltLight: track(
        new THREE.MeshStandardMaterial({
          color: stageColor.periwinkleSoft,
          roughness: 0.26,
          metalness: 0.05,
        }),
      ),
      navy: track(
        new THREE.MeshStandardMaterial({
          color: stageColor.visorDeep,
          roughness: 0.18,
          metalness: 0.12,
        }),
      ),
      visorGlass: track(
        new THREE.MeshPhysicalMaterial({
          color: stageColor.visorShadow,
          roughness: 0.06,
          metalness: 0.08,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          envMapIntensity: 1.2,
        }),
      ),
      white: track(
        new THREE.MeshPhysicalMaterial({
          color: stageColor.helmetWhite,
          roughness: 0.2,
          metalness: 0.02,
          clearcoat: 0.72,
          clearcoatRoughness: 0.1,
        }),
      ),
      cyanGlow: track(
        new THREE.MeshStandardMaterial({
          color: stageColor.eyeGlow,
          emissive: stageColor.eyeGlow,
          emissiveIntensity: 1.5,
          roughness: 0.16,
        }),
      ),
      cyanGlass: track(
        new THREE.MeshStandardMaterial({
          color: stageColor.cyanSoft,
          roughness: 0.08,
          transparent: true,
          opacity: 0.36,
        }),
      ),
      coral: track(
        new THREE.MeshStandardMaterial({
          color: stageColor.coralGlow,
          roughness: 0.2,
          metalness: 0.05,
        }),
      ),
      emerald: track(
        new THREE.MeshStandardMaterial({
          color: stageColor.emerald,
          roughness: 0.24,
          metalness: 0.04,
        }),
      ),
      amber: track(
        new THREE.MeshStandardMaterial({
          color: stageColor.amber,
          roughness: 0.2,
          metalness: 0.06,
        }),
      ),
    };

    const dioramaRoot = new THREE.Group();
    scene.add(dioramaRoot);

    const atmosphere = buildAmbientAtmosphere(track);
    dioramaRoot.add(atmosphere.root);

    // 1. Central 3D Pedestal + Logo-Exact Mascot
    const centerAssembly = new THREE.Group();
    centerAssembly.position.set(0, -0.58, 0.2);
    dioramaRoot.add(centerAssembly);

    const pedestal = buildCenterpiecePedestal(materials, track);
    centerAssembly.add(pedestal.root);

    const shadowTex = createSoftShadowTexture(track);
    const mascotShadow = new THREE.Mesh(
      track(new THREE.PlaneGeometry(2.1, 1.7)),
      track(
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
        }),
      ),
    );
    mascotShadow.rotation.x = -Math.PI / 2;
    mascotShadow.position.set(0, 0.056, 0.02);
    centerAssembly.add(mascotShadow);

    const mascot = buildSculptedMascot(materials, track);
    mascot.root.scale.setScalar(1.08);
    mascot.root.position.set(0, 0.055, 0.05);
    centerAssembly.add(mascot.root);

    // 2. 4 Articulated Orbital Functional Sculptures + Mathematical Hit-Spheres
    const stations: Array<{
      id: SpatialStationId;
      rig: StationRig;
      basePos: THREE.Vector3;
      baseScale: number;
      baseRotY: number;
      phase: number;
      hoverWeight: number;
      hitRadius: number;
    }> = [];

    STATION_ORDER.forEach(({ id, phase }) => {
      const rig = buildOrbitalStationSculpture(id, materials, track);
      dioramaRoot.add(rig.root);
      stations.push({
        id,
        rig,
        basePos: new THREE.Vector3(),
        baseScale: 1,
        baseRotY: 0,
        phase,
        hoverWeight: 0,
        hitRadius: 0.72,
      });
    });

    let activeMascotY = -0.58;
    let activeMascotScale = 1.08;
    let canvasRect = { left: 0, top: 0, width, height };

    const centerProjVec = new THREE.Vector3();
    const labelProjVec = new THREE.Vector3();
    const edgeProjVec = new THREE.Vector3();

    // Responsive mathematical camera framing + aspect-aware layout + exact anchor projection
    const syncLayoutAndAnchors = () => {
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const w = Math.round(rect.width) || container.clientWidth || window.innerWidth || 1280;
      const h = Math.round(rect.height) || container.clientHeight || window.innerHeight || 720;
      canvasRect = { left: rect.left, top: rect.top, width: w, height: h };

      const aspect = Math.max(0.35, w / h);
      const framing = getFramingConfig(aspect);

      activeMascotY = framing.mascotY;
      activeMascotScale = framing.mascotScale;

      centerAssembly.position.set(0, framing.mascotY, 0.2);
      mascot.root.scale.setScalar(framing.mascotScale);
      const pedestalScale = framing.mascotScale / 1.08;
      pedestal.root.scale.setScalar(pedestalScale);
      mascotShadow.scale.setScalar(pedestalScale);

      // Fit required halfW & halfH cleanly inside [0.12..0.88] of canvas (0.76 half-span budget)
      const fovRad = THREE.MathUtils.degToRad(camera.fov);
      const tanHalfFov = Math.tan(fovRad * 0.5);
      const fitFraction = 0.76;
      const distForH = framing.halfH / (fitFraction * tanHalfFov);
      const distForW = framing.halfW / (fitFraction * aspect * tanHalfFov);
      const cameraZ = Math.max(distForH, distForW) + framing.maxZ;

      camera.aspect = w / h;
      camera.position.set(0, framing.lookAtY + 0.36, cameraZ);
      camera.lookAt(0, framing.lookAtY, 0);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      renderer.setPixelRatio(activePixelRatio);
      renderer.setSize(w, h);

      const anchors: StationAnchor[] = [];
      const worldRadius = 0.62 * framing.stationScale;

      stations.forEach((st) => {
        const placement = framing.stations[st.id];
        st.basePos.set(placement.x, placement.y, placement.z);
        st.baseRotY = placement.rotY;
        st.baseScale = framing.stationScale;
        st.hitRadius = 0.72 * framing.stationScale;

        st.rig.root.position.copy(st.basePos);
        st.rig.root.rotation.y = st.baseRotY;
        st.rig.root.scale.setScalar(st.baseScale);

        centerProjVec.set(st.basePos.x, st.basePos.y, st.basePos.z).project(camera);
        labelProjVec.set(st.basePos.x, st.basePos.y - 0.62, st.basePos.z).project(camera);
        edgeProjVec.set(st.basePos.x + worldRadius, st.basePos.y, st.basePos.z).project(camera);

        const centerX = (centerProjVec.x * 0.5 + 0.5) * w;
        const centerY = (-centerProjVec.y * 0.5 + 0.5) * h;
        const labelY = (-labelProjVec.y * 0.5 + 0.5) * h;
        const radiusPx = Math.max(28, Math.round(Math.abs(edgeProjVec.x - centerProjVec.x) * 0.5 * w));

        anchors.push({
          id: st.id,
          centerX,
          centerY,
          labelY,
          radiusPx,
        });
      });

      callbacksRef.current.onAnchorsChange?.(anchors);

      centerProjVec.set(0, framing.mascotY + 2.52 * framing.mascotScale, 0.25).project(camera);
      labelProjVec.set(0, framing.mascotY - 0.36 * framing.mascotScale, 0.25).project(camera);
      callbacksRef.current.onMascotAnchorChange?.({
        centerX: (centerProjVec.x * 0.5 + 0.5) * w,
        topY: (-centerProjVec.y * 0.5 + 0.5) * h,
        bottomY: (-labelProjVec.y * 0.5 + 0.5) * h,
      });

      renderer.render(scene, camera);
    };

    syncLayoutAndAnchors();
    const resizeObserver = new ResizeObserver(syncLayoutAndAnchors);
    resizeObserver.observe(container);

    // Analytical Sphere Hit-Testing (zero triangle raycasting; pointermove batched 1x/frame)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(0, 0);
    const scratchSphere = new THREE.Sphere();
    const scratchHitPoint = new THREE.Vector3();
    let targetMouseX = 0;
    let targetMouseY = 0;
    let raycastHovered: SpatialStationId | null = null;
    let raycastMascotHovered = false;
    let pendingPointer: { nx: number; ny: number; onCanvas: boolean } | null = null;

    const emitRaycastHover = (next: SpatialStationId | null) => {
      if (next === raycastHovered) return;
      raycastHovered = next;
      callbacksRef.current.onHoverStation(next);
    };

    const emitRaycastMascotHover = (next: boolean) => {
      if (next === raycastMascotHovered) return;
      raycastMascotHovered = next;
      callbacksRef.current.onHoverMascot?.(next);
    };

    const hitTestTarget = (nx: number, ny: number): { action: "mascot" } | { stationId: SpatialStationId } | null => {
      pointerNdc.set(nx, ny);
      raycaster.setFromCamera(pointerNdc, camera);
      dioramaRoot.updateMatrixWorld();

      let closestDistSq = Infinity;
      let winner: { action: "mascot" } | { stationId: SpatialStationId } | null = null;

      // Test ACE mascot body + head hit spheres
      const mascotWorldZ = 0.25;
      const mascotCentersY = [activeMascotY + 0.65 * activeMascotScale, activeMascotY + 1.56 * activeMascotScale];
      const mascotRadii = [0.96 * activeMascotScale, 0.98 * activeMascotScale];
      for (let i = 0; i < 2; i++) {
        scratchSphere.center.set(0, mascotCentersY[i], mascotWorldZ).applyMatrix4(dioramaRoot.matrixWorld);
        scratchSphere.radius = mascotRadii[i];
        if (raycaster.ray.intersectSphere(scratchSphere, scratchHitPoint)) {
          const distSq = camera.position.distanceToSquared(scratchHitPoint);
          if (distSq < closestDistSq) {
            closestDistSq = distSq;
            winner = { action: "mascot" };
          }
        }
      }

      // Test 4 orbital station hit spheres
      for (const st of stations) {
        scratchSphere.center.copy(st.rig.root.position).applyMatrix4(dioramaRoot.matrixWorld);
        scratchSphere.radius = st.hitRadius;
        if (raycaster.ray.intersectSphere(scratchSphere, scratchHitPoint)) {
          const distSq = camera.position.distanceToSquared(scratchHitPoint);
          if (distSq < closestDistSq) {
            closestDistSq = distSq;
            winner = { stationId: st.id };
          }
        }
      }

      return winner;
    };

    const applyCanvasHoverTest = (nx: number, ny: number) => {
      const hit = hitTestTarget(nx, ny);
      if (hit) {
        renderer.domElement.style.cursor = "pointer";
        if ("action" in hit) {
          emitRaycastMascotHover(true);
          emitRaycastHover(null);
        } else {
          emitRaycastMascotHover(false);
          emitRaycastHover(hit.stationId);
        }
      } else {
        renderer.domElement.style.cursor = "default";
        emitRaycastMascotHover(false);
        emitRaycastHover(null);
      }
    };

    const handleWindowPointerMove = (e: PointerEvent) => {
      if (canvasRect.width <= 0 || canvasRect.height <= 0) return;

      const nx = THREE.MathUtils.clamp(((e.clientX - canvasRect.left) / canvasRect.width) * 2 - 1, -1, 1);
      const ny = THREE.MathUtils.clamp(-(((e.clientY - canvasRect.top) / canvasRect.height) * 2 - 1), -1, 1);
      targetMouseX = nx;
      targetMouseY = ny;

      if (e.target !== renderer.domElement) {
        pendingPointer = null;
        emitRaycastMascotHover(false);
        return;
      }

      pendingPointer = { nx, ny, onCanvas: true };
    };

    const handleCanvasPointerLeave = (e: PointerEvent) => {
      pendingPointer = null;
      renderer.domElement.style.cursor = "default";
      emitRaycastMascotHover(false);
      const related = e.relatedTarget as HTMLElement | null;
      // Do not clear hover if pointer moved directly onto a DOM hotspot overlay button
      if (related?.closest?.("[data-hub-overlay]")) {
        raycastHovered = null;
        return;
      }
      emitRaycastHover(null);
    };

    const handleClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      canvasRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };

      const nx = THREE.MathUtils.clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      const ny = THREE.MathUtils.clamp(-(((e.clientY - rect.top) / rect.height) * 2 - 1), -1, 1);
      const hit = hitTestTarget(nx, ny);
      if (!hit) return;

      if ("action" in hit) {
        callbacksRef.current.onMascotClick();
      } else {
        callbacksRef.current.onSelectModule(hit.stationId);
      }
    };

    window.addEventListener("pointermove", handleWindowPointerMove, {
      passive: true,
    });
    renderer.domElement.addEventListener("pointerleave", handleCanvasPointerLeave);
    renderer.domElement.addEventListener("click", handleClick);

    let isVisible = true;
    const io = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    io.observe(container);

    let isTabHidden = document.hidden;
    const handleVisibility = () => {
      isTabHidden = document.hidden;
    };
    document.addEventListener("visibilitychange", handleVisibility);

    // Mascot spring state (head tracking, springy antenna lag, squash-and-stretch impulse)
    let headYaw = 0;
    let headPitch = 0;
    let antAngleZ = 0;
    let antVelZ = 0;
    let antAngleX = 0;
    let antVelX = 0;
    let lastMood: MascotMood = stateRef.current.mascotMood;
    let moodPulseTimer = 0;

    let rafId = 0;
    const clock = new THREE.Clock();
    let prevRafMs = performance.now();
    let rafIntervalEwmaMs = 16.6;
    let lastRenderAtMs = 0;
    let drawerPauseSinceMs: number | null = null;
    let warmupFramesLeft = 4;
    let slowFrameStreak = 0;
    let hasDownscaledPixelRatio = false;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const now = performance.now();
      const rawRafDelta = now - prevRafMs;
      prevRafMs = now;
      if (rawRafDelta > 1 && rawRafDelta < 100) {
        rafIntervalEwmaMs = rafIntervalEwmaMs * 0.85 + rawRafDelta * 0.15;
      }

      const {
        mode: authMode,
        mascotMood: mood,
        activeModule: activeMod,
        paused: isPaused,
        highlightedStation: hotStation,
        hoveredStation: externalHover,
        weeklyProgressPercent: weeklyPct,
      } = stateRef.current;

      if (activeMod !== null || isPaused) {
        if (drawerPauseSinceMs === null) drawerPauseSinceMs = now;
        if (now - drawerPauseSinceMs > DRAWER_PAUSE_DELAY_MS) {
          clock.getDelta();
          return;
        }
      } else {
        drawerPauseSinceMs = null;
      }

      if (!isVisible || isTabHidden) {
        clock.getDelta();
        return;
      }

      // On >90Hz displays (120Hz/165Hz), pace WebGL renders to ~60fps without losing 60Hz responsiveness
      if (rafIntervalEwmaMs < 11 && lastRenderAtMs > 0 && now - lastRenderAtMs < HIGH_REFRESH_PACE_MS) {
        return;
      }
      lastRenderAtMs = now;

      if (pendingPointer?.onCanvas) {
        applyCanvasHoverTest(pendingPointer.nx, pendingPointer.ny);
        pendingPointer = null;
      }

      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const activeHover = externalHover ?? raycastHovered;

      // Subtle diorama parallax responding to mouse
      const parallaxAlpha = 1 - Math.exp(-dt * 4.5);
      dioramaRoot.rotation.y = THREE.MathUtils.lerp(dioramaRoot.rotation.y, targetMouseX * 0.085, parallaxAlpha);
      dioramaRoot.rotation.x = THREE.MathUtils.lerp(dioramaRoot.rotation.x, -targetMouseY * 0.038, parallaxAlpha);

      // Centerpiece ribbons, gliding energy beads & weekly progress halo
      pedestal.animate(dt, elapsed, authMode, weeklyPct);

      // Ambient floating 3D micro-particles
      atmosphere.animate(dt, elapsed);

      // Detect mood change -> trigger volume-preserving squash-and-stretch reaction
      if (mood !== lastMood) {
        lastMood = mood;
        moodPulseTimer = 0.0001;
      }

      let stretchY = 1;
      let squashXZ = 1;
      if (moodPulseTimer > 0) {
        moodPulseTimer += dt;
        const decay = Math.exp(-moodPulseTimer * 6.5);
        const wave = -Math.sin(moodPulseTimer * 17.0) * decay;
        stretchY = 1 + wave * 0.2;
        squashXZ = 1 / Math.sqrt(Math.max(0.65, stretchY));
        if (moodPulseTimer > 0.75) {
          moodPulseTimer = 0;
        }
      }

      // Compute head & eye tracking toward hovered station (or pointer fallback)
      const hoveredSt = activeHover ? stations.find((s) => s.id === activeHover) : undefined;

      let targetHeadYaw = targetMouseX * 0.18;
      let targetHeadPitch = -targetMouseY * 0.08;
      let targetEyeX = targetMouseX * 0.06;
      let targetEyeY = -0.01 + targetMouseY * 0.035;

      if (hoveredSt) {
        const headWorldY = activeMascotY + 1.48 * activeMascotScale;
        const dx = hoveredSt.basePos.x;
        const dy = hoveredSt.basePos.y - headWorldY;
        targetHeadYaw = THREE.MathUtils.clamp(Math.atan2(dx, 4.8), -0.46, 0.46);
        targetHeadPitch = THREE.MathUtils.clamp(-Math.atan2(dy, 5.4), -0.26, 0.24);
        targetEyeX = THREE.MathUtils.clamp(dx * 0.025, -0.074, 0.074);
        targetEyeY = -0.01 + THREE.MathUtils.clamp(dy * 0.018, -0.04, 0.042);
      } else if (raycastMascotHovered) {
        targetHeadYaw = targetMouseX * 0.12;
        targetHeadPitch = -0.07;
        targetEyeX = targetMouseX * 0.04;
        targetEyeY = 0.008;
      } else if (mood === "thinking") {
        targetHeadYaw = Math.sin(elapsed * 2.4) * 0.16;
      }

      const prevHeadYaw = headYaw;
      const prevHeadPitch = headPitch;
      const headAlpha = 1 - Math.exp(-dt * 8.5);
      headYaw = THREE.MathUtils.lerp(headYaw, targetHeadYaw, headAlpha);
      headPitch = THREE.MathUtils.lerp(headPitch, targetHeadPitch, headAlpha);

      const safeDt = Math.max(dt, 0.001);
      const headVelY = (headYaw - prevHeadYaw) / safeDt;
      const headVelX = (headPitch - prevHeadPitch) / safeDt;

      mascot.headGroup.rotation.y = headYaw;
      mascot.headGroup.rotation.x = headPitch;

      // Expressive Mascot Eyes tracking + natural blink
      const eyeAlpha = 1 - Math.exp(-dt * 11);
      mascot.eyesGroup.position.x = THREE.MathUtils.lerp(mascot.eyesGroup.position.x, targetEyeX, eyeAlpha);
      mascot.eyesGroup.position.y = THREE.MathUtils.lerp(mascot.eyesGroup.position.y, targetEyeY, eyeAlpha);
      const blinkCycle = elapsed % 4.4;
      const isBlinking = blinkCycle > 4.24;
      mascot.eyesGroup.scale.y = THREE.MathUtils.lerp(
        mascot.eyesGroup.scale.y,
        isBlinking ? 0.12 : 1,
        1 - Math.exp(-dt * 24),
      );

      // Springy antenna lag driven by head motion + gentle glow pulse
      mascot.antennaLight.intensity = (raycastMascotHovered ? 1.55 : 0.95) + Math.sin(elapsed * 4.2) * 0.35;
      const targetAntZ = THREE.MathUtils.clamp(
        -headVelY * 0.16 + Math.sin(elapsed * 2.8) * 0.045 - targetMouseX * 0.04,
        -0.36,
        0.36,
      );
      const targetAntX = THREE.MathUtils.clamp(headVelX * 0.16 + Math.cos(elapsed * 2.3) * 0.03, -0.25, 0.25);
      antVelZ += ((targetAntZ - antAngleZ) * 85 - antVelZ * 9.2) * dt;
      antAngleZ += antVelZ * dt;
      antVelX += ((targetAntX - antAngleX) * 85 - antVelX * 9.2) * dt;
      antAngleX += antVelX * dt;
      mascot.antennaPivot.rotation.set(antAngleX, 0, antAngleZ);

      // Mascot Mood Choreography layered with squash-and-stretch impulse
      mascot.clipboardProp.visible = mood === "thinking";
      mascot.scanLaser.visible = mood === "thinking";
      mascot.sparklesGroup.visible = mood === "celebrate";

      if (mood === "celebrate") {
        const jump = Math.abs(Math.sin(elapsed * 4.6)) * 0.22;
        mascot.bodyBounce.position.y = jump;
        mascot.bodyBounce.scale.set(
          (1 - jump * 0.14) * squashXZ,
          (1 + jump * 0.16) * stretchY,
          (1 - jump * 0.14) * squashXZ,
        );
        mascot.headGroup.rotation.z = Math.sin(elapsed * 5.2) * 0.08;
        mascot.sparklesGroup.rotation.y = elapsed * 1.4;
      } else if (mood === "thinking") {
        mascot.bodyBounce.position.y = Math.sin(elapsed * 2.2) * 0.025;
        mascot.bodyBounce.scale.set(squashXZ, stretchY, squashXZ);
        mascot.headGroup.rotation.z = THREE.MathUtils.lerp(
          mascot.headGroup.rotation.z,
          hoveredSt ? 0 : -0.09,
          1 - Math.exp(-dt * 6),
        );
        mascot.scanLaser.position.y = -0.01 + Math.sin(elapsed * 5.4) * 0.14;
        mascot.clipboardProp.position.y = 1.18 + Math.sin(elapsed * 3.1) * 0.05;
      } else if (mood === "encourage") {
        const bounce = Math.abs(Math.sin(elapsed * 3.4)) * 0.1;
        mascot.bodyBounce.position.y = bounce;
        mascot.bodyBounce.scale.set(
          (1 + Math.sin(elapsed * 6.8) * 0.03) * squashXZ,
          (1 - Math.sin(elapsed * 6.8) * 0.03) * stretchY,
          squashXZ,
        );
        mascot.headGroup.rotation.z = Math.sin(elapsed * 3.8) * 0.06;
      } else {
        mascot.bodyBounce.position.y = Math.sin(elapsed * 2.1) * 0.025;
        mascot.bodyBounce.scale.set(
          (1 + Math.sin(elapsed * 2.1) * 0.014) * squashXZ,
          (1 - Math.sin(elapsed * 2.1) * 0.01) * stretchY,
          squashXZ,
        );
        mascot.headGroup.rotation.z = THREE.MathUtils.lerp(mascot.headGroup.rotation.z, 0, 1 - Math.exp(-dt * 6));
      }

      // 4 Articulated Orbital Sculptures
      const hoverSmooth = 1 - Math.exp(-dt * 9.0);
      stations.forEach((st) => {
        const isHovered = activeHover === st.id;
        const isSelected = activeMod === st.id || (activeMod === "reports" && st.id === "study");
        const isPriority = hotStation === st.id;

        const targetHover = isHovered ? 1 : isSelected ? 0.85 : 0;
        st.hoverWeight = THREE.MathUtils.lerp(st.hoverWeight, targetHover, hoverSmooth);

        const bob = Math.sin(elapsed * 1.7 + st.phase) * 0.085;
        st.rig.root.position.y = st.basePos.y + bob + st.hoverWeight * 0.11 + (isPriority ? 0.03 : 0);
        st.rig.root.rotation.y =
          st.baseRotY + Math.sin(elapsed * 0.95 + st.phase) * (0.14 * (1 - st.hoverWeight * 0.65));

        const targetScale = st.baseScale * (1 + st.hoverWeight * 0.16);
        st.rig.root.scale.setScalar(THREE.MathUtils.lerp(st.rig.root.scale.x, targetScale, hoverSmooth));

        st.rig.animate(dt, elapsed, st.hoverWeight, isPriority);
      });

      const renderStartMs = performance.now();
      renderer.render(scene, camera);
      const renderCpuMs = performance.now() - renderStartMs;

      if (warmupFramesLeft > 0) {
        warmupFramesLeft -= 1;
      } else if (renderCpuMs > SLOW_RENDER_CPU_MS) {
        slowFrameStreak += 1;
        if (!hasDownscaledPixelRatio && slowFrameStreak >= 6) {
          hasDownscaledPixelRatio = true;
          slowFrameStreak = 0;
          activePixelRatio = Math.min(activePixelRatio, 1.0);
          renderer.setPixelRatio(activePixelRatio);
          renderer.setSize(canvasRect.width, canvasRect.height, false);
        } else if (hasDownscaledPixelRatio && slowFrameStreak >= 12) {
          callbacksRef.current.onWebGLUnavailable();
        }
      } else if (slowFrameStreak > 0) {
        slowFrameStreak -= 1;
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pointermove", handleWindowPointerMove);
      renderer.domElement.removeEventListener("pointerleave", handleCanvasPointerLeave);
      renderer.domElement.removeEventListener("click", handleClick);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      disposables.forEach((item) => item.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      style={{ position: "absolute", inset: 0 }}
      // Canvas chỉ để nhìn; trạm và ACE có nút DOM tương ứng chồng lên trên (HubStage).
      aria-hidden="true"
    />
  );
}
