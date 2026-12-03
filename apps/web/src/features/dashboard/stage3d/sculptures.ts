import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { AuthMode, SpatialStationId } from "./types";
import { stageColor, stageCss } from "../../../design-system/tokens/stagePalette";

export type DisposableTracker = <T extends { dispose: () => void }>(item: T) => T;

export interface MascotRig {
  root: THREE.Group;
  bodyBounce: THREE.Group;
  headGroup: THREE.Group;
  eyesGroup: THREE.Group;
  scanLaser: THREE.Mesh;
  antennaPivot: THREE.Group;
  antennaLight: THREE.PointLight;
  clipboardProp: THREE.Group;
  sparklesGroup: THREE.Group;
}

export interface CenterpieceRig {
  root: THREE.Group;
  animate: (dt: number, elapsed: number, mode: AuthMode, weeklyProgressPercent: number) => void;
}

export interface AtmosphereRig {
  root: THREE.Group;
  animate: (dt: number, elapsed: number) => void;
}

export interface StationRig {
  root: THREE.Group;
  animate: (dt: number, elapsed: number, hoverWeight: number, isPriority: boolean) => void;
}

export interface SharedStageMaterials {
  plinth: THREE.MeshStandardMaterial;
  blue: THREE.MeshPhysicalMaterial;
  cobaltDark: THREE.MeshStandardMaterial;
  cobaltLight: THREE.MeshStandardMaterial;
  navy: THREE.MeshStandardMaterial;
  visorGlass: THREE.MeshPhysicalMaterial;
  white: THREE.MeshPhysicalMaterial;
  cyanGlow: THREE.MeshStandardMaterial;
  cyanGlass: THREE.MeshStandardMaterial;
  amber: THREE.MeshStandardMaterial;
  coral: THREE.MeshStandardMaterial;
  emerald: THREE.MeshStandardMaterial;
}

export function createSoftShadowTexture(track: DisposableTracker): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
    grad.addColorStop(0, "rgba(11, 37, 72, 0.28)");
    grad.addColorStop(0.5, "rgba(15, 45, 91, 0.12)");
    grad.addColorStop(1, "rgba(15, 45, 91, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Creates a smooth 4-pointed 3D star for celebratory sparkles & warm focal accents. */
export function createStar4Geometry(
  outerR: number,
  innerR: number,
  depth: number,
  track: DisposableTracker,
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, outerR);
  s.quadraticCurveTo(innerR, innerR, outerR, 0);
  s.quadraticCurveTo(innerR, -innerR, 0, -outerR);
  s.quadraticCurveTo(-innerR, -innerR, -outerR, 0);
  s.quadraticCurveTo(-innerR, innerR, 0, outerR);

  const geo = track(
    new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: true,
      bevelThickness: depth * 0.45,
      bevelSize: outerR * 0.16,
      bevelSegments: 4,
      curveSegments: 12,
    }),
  );
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates the signature pearlescent-white-to-azure-cobalt gradient texture
 * matching the mascot on aielts-logo-still.png.
 */
function createLogoBodyGradientTexture(track: DisposableTracker): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const baseGrad = ctx.createLinearGradient(0, 0, 0, 512);
    baseGrad.addColorStop(0.0, stageCss.white);
    baseGrad.addColorStop(0.28, stageCss.bodyPearl);
    baseGrad.addColorStop(0.54, stageCss.bodyAzure);
    baseGrad.addColorStop(0.78, stageCss.bodyBlue);
    baseGrad.addColorStop(1.0, stageCss.bodyCobalt);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, 512, 512);

    const chestGlow = ctx.createRadialGradient(256, 128, 16, 256, 140, 235);
    chestGlow.addColorStop(0.0, "rgba(255, 255, 255, 1)");
    chestGlow.addColorStop(0.48, "rgba(241, 248, 255, 0.92)");
    chestGlow.addColorStop(0.82, "rgba(72, 167, 255, 0.2)");
    chestGlow.addColorStop(1.0, "rgba(14, 124, 248, 0)");
    ctx.fillStyle = chestGlow;
    ctx.fillRect(0, 0, 512, 512);

    const leftRim = ctx.createLinearGradient(0, 160, 180, 440);
    leftRim.addColorStop(0.0, "rgba(95, 213, 255, 0.72)");
    leftRim.addColorStop(0.6, "rgba(26, 174, 255, 0.3)");
    leftRim.addColorStop(1.0, "rgba(3, 72, 226, 0)");
    ctx.fillStyle = leftRim;
    ctx.fillRect(0, 140, 220, 372);

    const archShade = ctx.createRadialGradient(256, 440, 10, 256, 420, 145);
    archShade.addColorStop(0.0, "rgba(4, 47, 191, 0.7)");
    archShade.addColorStop(1.0, "rgba(4, 47, 191, 0)");
    ctx.fillStyle = archShade;
    ctx.fillRect(100, 280, 312, 232);
  }
  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Traces the exact one-piece rounded 'A' body & flared legs from aielts-logo-still.png. */
function createLogoExactABodyGeometry(track: DisposableTracker): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.32, 0.36);
  s.quadraticCurveTo(0, 0.42, 0.32, 0.36);
  s.quadraticCurveTo(0.47, 0.32, 0.56, 0.14);
  s.lineTo(0.77, -0.24);
  s.quadraticCurveTo(0.84, -0.37, 0.73, -0.43);
  s.quadraticCurveTo(0.66, -0.46, 0.52, -0.46);
  s.lineTo(0.41, -0.46);
  s.quadraticCurveTo(0.28, -0.46, 0.22, -0.34);
  s.lineTo(0.14, -0.2);
  s.quadraticCurveTo(0.07, -0.09, 0, -0.09);
  s.quadraticCurveTo(-0.07, -0.09, -0.14, -0.2);
  s.lineTo(-0.22, -0.34);
  s.quadraticCurveTo(-0.28, -0.46, -0.41, -0.46);
  s.lineTo(-0.52, -0.46);
  s.quadraticCurveTo(-0.66, -0.46, -0.73, -0.43);
  s.quadraticCurveTo(-0.84, -0.37, -0.77, -0.24);
  s.lineTo(-0.56, 0.14);
  s.quadraticCurveTo(-0.47, 0.32, -0.32, 0.36);

  const geo = track(
    new THREE.ExtrudeGeometry(s, {
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.22,
      bevelSize: 0.11,
      bevelSegments: 10,
      curveSegments: 22,
    }),
  );
  geo.center();
  geo.computeBoundingBox();

  const bbox = geo.boundingBox!;
  const sizeX = bbox.max.x - bbox.min.x || 1;
  const sizeY = bbox.max.y - bbox.min.y || 1;

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const yNorm = (v.y - bbox.min.y) / sizeY;
    const xNormAbs = Math.min(1, Math.abs(v.x) / (sizeX * 0.5));
    const puff = Math.max(0, 1 - xNormAbs * xNormAbs) * 0.065;
    const neckTaper = 1.04 - Math.max(0, yNorm - 0.65) * 0.25;
    v.z = v.z * neckTaper + (v.z >= 0 ? puff : -puff * 0.7);
    pos.setXYZ(i, v.x, v.y, v.z);

    const uCoord = THREE.MathUtils.clamp((v.x - bbox.min.x) / sizeX, 0, 1);
    const vCoord = THREE.MathUtils.clamp((v.y - bbox.min.y) / sizeY, 0, 1);
    uv.setXY(i, uCoord, vCoord);
  }
  geo.computeVertexNormals();
  return geo;
}

function createLogoStadiumHelmetGeometry(track: DisposableTracker): THREE.BufferGeometry {
  const geo = track(new THREE.SphereGeometry(0.68, 36, 26));
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x / 0.68;
    const ny = v.y / 0.68;

    const stadiumFactor = 1 + 0.09 * (1 - Math.abs(ny)) - 0.03 * Math.abs(ny);
    v.x *= 1.15 * stadiumFactor;
    v.y *= 0.77;
    v.z *= v.z > 0 ? 0.78 : 0.85;

    if (v.z > 0.22 && Math.abs(nx) < 0.78 && Math.abs(ny) < 0.66) {
      const pocket = (1 - Math.pow(nx / 0.78, 2)) * (1 - Math.pow(ny / 0.66, 2));
      v.z -= pocket * 0.05;
    }

    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createLogoEarPodGeometry(side: "left" | "right", track: DisposableTracker): THREE.BufferGeometry {
  const dir = side === "left" ? -1 : 1;
  const geo = track(new THREE.SphereGeometry(0.24, 24, 18));
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (v.x * dir < -0.02) {
      v.x = dir * -0.02 + (v.x - dir * -0.02) * 0.25;
    } else {
      v.x *= 0.72;
    }
    v.y *= 1.24;
    v.z *= 0.88;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Builds the Logo-Exact sculpted 3D Mascot matching aielts-logo-still.png. */
export function buildSculptedMascot(
  materials: Pick<
    SharedStageMaterials,
    "blue" | "cobaltDark" | "navy" | "visorGlass" | "white" | "cyanGlow" | "cyanGlass" | "amber" | "coral"
  >,
  track: DisposableTracker,
): MascotRig {
  const root = new THREE.Group();
  const bodyBounce = new THREE.Group();
  root.add(bodyBounce);

  const bodyGradientTex = createLogoBodyGradientTexture(track);
  const bodyMaterial = track(
    new THREE.MeshPhysicalMaterial({
      map: bodyGradientTex,
      roughness: 0.24,
      metalness: 0.04,
      clearcoat: 0.72,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.05,
    }),
  );

  const aBodyMesh = new THREE.Mesh(createLogoExactABodyGeometry(track), bodyMaterial);
  aBodyMesh.position.set(0, 0.57, 0);
  bodyBounce.add(aBodyMesh);

  // Iconic Rounded Royal-Blue '^' Chevron protruding cleanly on upper white chest
  const chevronCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.145, 0.62, 0.405),
    new THREE.Vector3(0, 0.785, 0.425),
    new THREE.Vector3(0.145, 0.62, 0.405),
  ]);
  const chevronMesh = new THREE.Mesh(
    track(new THREE.TubeGeometry(chevronCurve, 18, 0.036, 10, false)),
    materials.cobaltDark,
  );
  bodyBounce.add(chevronMesh);

  const chevronCapGeo = track(new THREE.SphereGeometry(0.036, 10, 10));
  for (const cx of [-0.145, 0.145]) {
    const cap = new THREE.Mesh(chevronCapGeo, materials.cobaltDark);
    cap.position.set(cx, 0.62, 0.405);
    bodyBounce.add(cap);
  }

  const neckShadow = new THREE.Mesh(track(new THREE.TorusGeometry(0.32, 0.03, 10, 28)), materials.navy);
  neckShadow.position.set(0, 1.05, 0.02);
  neckShadow.rotation.x = Math.PI / 2;
  bodyBounce.add(neckShadow);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.48, 0.02);
  bodyBounce.add(headGroup);

  const helmetMat = track(
    new THREE.MeshPhysicalMaterial({
      color: stageColor.helmetWhite,
      roughness: 0.2,
      metalness: 0.02,
      clearcoat: 0.8,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.05,
    }),
  );
  const helmetMesh = new THREE.Mesh(createLogoStadiumHelmetGeometry(track), helmetMat);
  headGroup.add(helmetMesh);

  const visorRimCurve = new THREE.EllipseCurve(0, -0.01, 0.58, 0.34, 0, Math.PI * 2, false, 0);
  const rimPts3D = visorRimCurve.getPoints(44).map((p) => {
    const zCurve = 0.455 - p.x * p.x * 0.24 - p.y * p.y * 0.16;
    return new THREE.Vector3(p.x, p.y, zCurve);
  });
  const visorBezelRing = new THREE.Mesh(
    track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts3D, true), 44, 0.026, 10, true)),
    materials.blue,
  );
  headGroup.add(visorBezelRing);

  const visorGeo = track(new THREE.SphereGeometry(0.56, 32, 24));
  visorGeo.scale(1.04, 0.62, 0.36);
  const visorMesh = new THREE.Mesh(visorGeo, materials.visorGlass);
  visorMesh.position.set(0, -0.01, 0.35);
  headGroup.add(visorMesh);

  const eyesGroup = new THREE.Group();
  eyesGroup.position.set(0, -0.01, 0.525);
  headGroup.add(eyesGroup);

  const eyeCapGeo = track(new THREE.SphereGeometry(0.031, 10, 10));
  const buildLogoArcEye = (offsetX: number) => {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(offsetX - 0.105, -0.032, -0.014),
      new THREE.Vector3(offsetX, 0.102, 0.016),
      new THREE.Vector3(offsetX + 0.105, -0.032, -0.014),
    );
    const holder = new THREE.Group();
    const arc = new THREE.Mesh(track(new THREE.TubeGeometry(curve, 18, 0.031, 10, false)), materials.cyanGlow);
    const capL = new THREE.Mesh(eyeCapGeo, materials.cyanGlow);
    capL.position.set(offsetX - 0.105, -0.032, -0.014);
    const capR = new THREE.Mesh(eyeCapGeo, materials.cyanGlow);
    capR.position.set(offsetX + 0.105, -0.032, -0.014);
    holder.add(arc, capL, capR);
    return holder;
  };

  eyesGroup.add(buildLogoArcEye(-0.195), buildLogoArcEye(0.195));

  const scanLaser = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.014, 0.72, 4, 8)), materials.cyanGlow);
  scanLaser.rotation.z = Math.PI / 2;
  scanLaser.position.set(0, -0.01, 0.575);
  scanLaser.visible = false;
  headGroup.add(scanLaser);

  const earMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: stageColor.earBlue,
      roughness: 0.18,
      metalness: 0.05,
      clearcoat: 0.85,
      clearcoatRoughness: 0.08,
      emissive: stageColor.earEmissive,
      emissiveIntensity: 0.14,
    }),
  );

  const earCreaseGeo = track(new THREE.TorusGeometry(0.16, 0.025, 8, 22));
  const earSparkGeo = track(new THREE.CapsuleGeometry(0.022, 0.08, 4, 8));
  for (const side of ["left", "right"] as const) {
    const dir = side === "left" ? -1 : 1;
    const earHolder = new THREE.Group();
    earHolder.position.set(dir * 0.76, -0.03, 0.01);
    headGroup.add(earHolder);

    const earCrease = new THREE.Mesh(earCreaseGeo, materials.navy);
    earCrease.position.x = -dir * 0.03;
    earCrease.rotation.y = Math.PI / 2;
    earHolder.add(earCrease);

    const earMesh = new THREE.Mesh(createLogoEarPodGeometry(side, track), earMaterial);
    earHolder.add(earMesh);

    const earSpark = new THREE.Mesh(earSparkGeo, materials.cyanGlow);
    earSpark.position.set(dir * 0.06, 0.15, 0.08);
    earSpark.rotation.z = -dir * 0.55;
    earHolder.add(earSpark);
  }

  const antennaPivot = new THREE.Group();
  antennaPivot.position.set(0, 0.5, -0.01);
  headGroup.add(antennaPivot);

  const antStem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.036, 0.044, 0.22, 14)), materials.cobaltDark);
  antStem.position.set(0, 0.09, 0);
  antennaPivot.add(antStem);

  const orbOuterBlue = new THREE.Mesh(track(new THREE.SphereGeometry(0.175, 20, 18)), materials.cobaltDark);
  orbOuterBlue.position.set(0, 0.31, -0.01);
  orbOuterBlue.scale.set(1, 1, 0.86);
  antennaPivot.add(orbOuterBlue);

  const orbCyanFace = new THREE.Mesh(track(new THREE.SphereGeometry(0.145, 20, 18)), materials.cyanGlow);
  orbCyanFace.position.set(0, 0.31, 0.04);
  orbCyanFace.scale.set(0.96, 0.96, 0.72);
  antennaPivot.add(orbCyanFace);

  const orbGlassCoat = new THREE.Mesh(track(new THREE.SphereGeometry(0.182, 20, 18)), materials.cyanGlass);
  orbGlassCoat.position.set(0, 0.31, 0);
  antennaPivot.add(orbGlassCoat);

  const antennaLight = new THREE.PointLight(stageColor.cyan, 1.2, 4.0);
  antennaLight.position.set(0, 0.38, 0.2);
  antennaPivot.add(antennaLight);

  const clipboardProp = new THREE.Group();
  clipboardProp.position.set(-1.12, 1.18, 0.42);
  clipboardProp.rotation.set(-0.15, 0.38, 0.08);
  bodyBounce.add(clipboardProp);

  const clipBoardBase = new THREE.Mesh(track(new RoundedBoxGeometry(0.42, 0.54, 0.045, 2, 0.035)), materials.navy);
  const clipSheet = new THREE.Mesh(track(new RoundedBoxGeometry(0.35, 0.44, 0.052, 2, 0.02)), materials.white);
  const clipTop = new THREE.Mesh(track(new RoundedBoxGeometry(0.15, 0.055, 0.07, 2, 0.02)), materials.coral);
  clipTop.position.y = 0.24;
  clipboardProp.add(clipBoardBase, clipSheet, clipTop);

  const sparklesGroup = new THREE.Group();
  sparklesGroup.position.set(0, 1.55, 0);
  bodyBounce.add(sparklesGroup);
  const starGeo = createStar4Geometry(0.14, 0.045, 0.038, track);
  const starPositions: Array<[number, number, number]> = [
    [-1.05, 0.48, 0.25],
    [1.08, 0.42, 0.25],
    [0, 0.96, 0.12],
    [-0.95, -0.32, 0.35],
    [0.95, -0.32, 0.35],
  ];
  starPositions.forEach(([sx, sy, sz], i) => {
    const sMesh = new THREE.Mesh(starGeo, i % 2 === 0 ? materials.amber : materials.coral);
    sMesh.position.set(sx, sy, sz);
    sparklesGroup.add(sMesh);
  });

  return {
    root,
    bodyBounce,
    headGroup,
    eyesGroup,
    scanLaser,
    antennaPivot,
    antennaLight,
    clipboardProp,
    sparklesGroup,
  };
}

/**
 * Builds the sleek central 3D studio podium, precessing dual orbital ribbons with
 * gliding glowing energy beads, and an auth-mode segmented weekly progress halo.
 */
export function buildCenterpiecePedestal(
  materials: Pick<SharedStageMaterials, "plinth" | "cobaltLight" | "blue" | "white" | "cyanGlow" | "amber" | "coral">,
  track: DisposableTracker,
): CenterpieceRig {
  const root = new THREE.Group();

  // Layered pearlescent white studio disc podium
  const mainDisc = new THREE.Mesh(track(new THREE.CylinderGeometry(1.75, 1.92, 0.28, 40)), materials.plinth);
  mainDisc.position.y = -0.16;
  root.add(mainDisc);

  const upperPad = new THREE.Mesh(track(new THREE.CylinderGeometry(1.48, 1.54, 0.08, 40)), materials.cobaltLight);
  upperPad.position.y = 0.01;
  root.add(upperPad);

  const innerTrim = new THREE.Mesh(track(new THREE.TorusGeometry(1.49, 0.014, 8, 48)), materials.blue);
  innerTrim.rotation.x = Math.PI / 2;
  innerTrim.position.y = 0.05;
  root.add(innerTrim);

  // Segmented weekly progress halo rendered in a single InstancedMesh draw call
  const SEGMENT_COUNT = 24;
  const segArc = (Math.PI * 2) / SEGMENT_COUNT - 0.06;
  const segGeo = track(new THREE.TorusGeometry(1.63, 0.024, 6, 6, segArc));
  segGeo.rotateX(Math.PI / 2);

  const progressMat = track(
    new THREE.MeshStandardMaterial({
      color: stageColor.white,
      emissive: stageColor.cyan,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.08,
      transparent: true,
      opacity: 0.86,
    }),
  );

  const progressMesh = track(new THREE.InstancedMesh(segGeo, progressMat, SEGMENT_COUNT));
  progressMesh.position.y = 0.015;
  progressMesh.frustumCulled = false;
  root.add(progressMesh);

  const segDummy = new THREE.Object3D();
  const cActive = new THREE.Color(stageColor.cyan);
  const cActiveHi = new THREE.Color(stageColor.cyanLight);
  const cLead = new THREE.Color(stageColor.amber);
  const cLeadHi = new THREE.Color(stageColor.amberLight);
  const cEmpty = new THREE.Color(stageColor.blueMist);
  const cUnauthBase = new THREE.Color(stageColor.skyLight);
  const cUnauthHi = new THREE.Color(stageColor.eyeGlow);
  const cScratch = new THREE.Color();

  for (let i = 0; i < SEGMENT_COUNT; i++) {
    segDummy.position.set(0, 0, 0);
    segDummy.rotation.set(0, Math.PI / 2 - i * ((Math.PI * 2) / SEGMENT_COUNT), 0);
    segDummy.scale.setScalar(1);
    segDummy.updateMatrix();
    progressMesh.setMatrixAt(i, segDummy.matrix);
    progressMesh.setColorAt(i, cUnauthBase);
  }
  progressMesh.instanceMatrix.needsUpdate = true;
  if (progressMesh.instanceColor) progressMesh.instanceColor.needsUpdate = true;

  // Dual planetary-halo orbital ribbons (spinGroup around world Y -> fixed gentle tilt)
  // Guaranteed Y_min >= +0.36 (always well above pedestal top y=0.05) and clears visor
  const ribbonRadiusA = 1.44;
  const ribbonSpinA = new THREE.Group();
  ribbonSpinA.position.y = 0.74;
  root.add(ribbonSpinA);

  const ribbonTiltA = new THREE.Group();
  ribbonTiltA.rotation.x = Math.PI / 2 - 0.26;
  ribbonSpinA.add(ribbonTiltA);

  const ribbonMatA = track(
    new THREE.MeshStandardMaterial({
      color: stageColor.blue,
      emissive: stageColor.cobalt,
      emissiveIntensity: 0.45,
      roughness: 0.16,
      metalness: 0.08,
      transparent: true,
      opacity: 0.56,
    }),
  );
  const ribbonMeshA = new THREE.Mesh(track(new THREE.TorusGeometry(ribbonRadiusA, 0.017, 8, 56)), ribbonMatA);
  ribbonTiltA.add(ribbonMeshA);

  const ribbonFilamentA = new THREE.Mesh(
    track(new THREE.TorusGeometry(ribbonRadiusA + 0.045, 0.008, 6, 56)),
    materials.cyanGlow,
  );
  ribbonFilamentA.position.z = 0.018;
  ribbonTiltA.add(ribbonFilamentA);

  const ribbonRadiusB = 1.68;
  const ribbonSpinB = new THREE.Group();
  ribbonSpinB.position.y = 0.82;
  root.add(ribbonSpinB);

  const ribbonTiltB = new THREE.Group();
  ribbonTiltB.rotation.x = Math.PI / 2 - 0.28;
  ribbonSpinB.add(ribbonTiltB);

  const ribbonMatB = track(
    new THREE.MeshStandardMaterial({
      color: stageColor.cyanLight,
      emissive: stageColor.cyan,
      emissiveIntensity: 0.65,
      roughness: 0.16,
      metalness: 0.05,
      transparent: true,
      opacity: 0.44,
    }),
  );
  const ribbonMeshB = new THREE.Mesh(track(new THREE.TorusGeometry(ribbonRadiusB, 0.014, 8, 56)), ribbonMatB);
  ribbonTiltB.add(ribbonMeshB);

  // Energy beads sharing unit sphere geometries to avoid duplicate buffers
  const unitBeadSphere = track(new THREE.SphereGeometry(1, 14, 12));
  const unitAuraSphere = track(new THREE.SphereGeometry(1, 10, 10));

  const createBeadNode = (
    coreGeo: THREE.BufferGeometry,
    coreScale: number,
    coreMat: THREE.Material,
    glowColor: number,
    glowRadius: number,
  ) => {
    const node = new THREE.Group();
    const core = new THREE.Mesh(coreGeo, coreMat);
    if (coreScale !== 1) core.scale.setScalar(coreScale);
    const auraMat = track(
      new THREE.MeshBasicMaterial({
        color: glowColor,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
    );
    const aura = new THREE.Mesh(unitAuraSphere, auraMat);
    aura.scale.setScalar(glowRadius);
    node.add(core, aura);
    return { node, core, aura, glowRadius };
  };

  const beadCoral = createBeadNode(unitBeadSphere, 0.082, materials.coral, stageColor.coral, 0.14);
  const beadCyan = createBeadNode(unitBeadSphere, 0.064, materials.cyanGlow, stageColor.cyan, 0.12);
  const beadMicroA = createBeadNode(unitBeadSphere, 0.042, materials.white, stageColor.blueLighter, 0.082);
  ribbonTiltA.add(beadCoral.node, beadCyan.node, beadMicroA.node);

  const beadStar = createBeadNode(
    createStar4Geometry(0.12, 0.04, 0.034, track),
    1,
    materials.amber,
    stageColor.amber,
    0.15,
  );
  const beadSky = createBeadNode(unitBeadSphere, 0.058, materials.cyanGlow, stageColor.sky, 0.11);
  ribbonTiltB.add(beadStar.node, beadSky.node);

  let smoothProgress = 0;

  const animate = (dt: number, elapsed: number, mode: AuthMode, weeklyProgressPercent: number) => {
    // 1. Steady-elevation planetary orbital precession (zero pedestal clipping)
    ribbonSpinA.rotation.y = elapsed * 0.24;
    ribbonTiltA.rotation.x = Math.PI / 2 - (0.26 + Math.sin(elapsed * 0.52) * 0.025);

    ribbonSpinB.rotation.y = -elapsed * 0.18 + Math.PI * 0.72;
    ribbonTiltB.rotation.x = Math.PI / 2 - (0.28 + Math.cos(elapsed * 0.44) * 0.025);

    // 2. Gliding glowing energy beads along each orbital curve
    const tA1 = elapsed * 0.78;
    beadCoral.node.position.set(Math.cos(tA1) * ribbonRadiusA, Math.sin(tA1) * ribbonRadiusA, 0);
    beadCoral.aura.scale.setScalar(beadCoral.glowRadius * (1 + Math.sin(elapsed * 3.4) * 0.16));

    const tA2 = tA1 + Math.PI * 0.85;
    beadCyan.node.position.set(Math.cos(tA2) * ribbonRadiusA, Math.sin(tA2) * ribbonRadiusA, 0);
    beadCyan.aura.scale.setScalar(beadCyan.glowRadius * (1 + Math.cos(elapsed * 3.8) * 0.16));

    const tA3 = tA1 + Math.PI * 1.45;
    beadMicroA.node.position.set(
      Math.cos(tA3) * (ribbonRadiusA + 0.045),
      Math.sin(tA3) * (ribbonRadiusA + 0.045),
      0.018,
    );

    const tB1 = -elapsed * 0.56 + 0.5;
    beadStar.node.position.set(Math.cos(tB1) * ribbonRadiusB, Math.sin(tB1) * ribbonRadiusB, 0);
    beadStar.core.rotation.z = elapsed * 1.8;
    beadStar.core.rotation.y = elapsed * 1.1;
    beadStar.aura.scale.setScalar(beadStar.glowRadius * (1 + Math.sin(elapsed * 3.1 + 1.0) * 0.18));

    const tB2 = tB1 + Math.PI;
    beadSky.node.position.set(Math.cos(tB2) * ribbonRadiusB, Math.sin(tB2) * ribbonRadiusB, 0);

    // 3. Podium rim segmented progress halo (1 InstancedMesh update, 0 allocations)
    const targetPct = mode === "auth" ? THREE.MathUtils.clamp(weeklyProgressPercent, 0, 100) : 0;
    const smoothAlpha = 1 - Math.exp(-dt * 4.5);
    smoothProgress = THREE.MathUtils.lerp(smoothProgress, targetPct, smoothAlpha);

    const activeFloat = (smoothProgress / 100) * SEGMENT_COUNT;
    const leadIndex = Math.max(0, Math.ceil(activeFloat) - 1);
    const angleStep = (Math.PI * 2) / SEGMENT_COUNT;

    for (let i = 0; i < SEGMENT_COUNT; i++) {
      let scale = 1;
      if (mode === "auth") {
        const fill = THREE.MathUtils.clamp(activeFloat - i, 0, 1);
        if (fill > 0.04) {
          const isLead = i === leadIndex && activeFloat > 0.2;
          const pulse = isLead ? 0.5 + 0.5 * Math.sin(elapsed * 4.2) : 0;
          if (isLead) {
            cScratch
              .copy(cLead)
              .lerp(cLeadHi, pulse)
              .multiplyScalar(1.15 + 0.45 * pulse);
          } else {
            cScratch
              .copy(cActive)
              .lerp(cActiveHi, 0.35 * fill)
              .multiplyScalar(0.8 + 0.45 * fill);
          }
          scale = 1 + 0.04 * pulse;
        } else {
          cScratch.copy(cEmpty).multiplyScalar(0.45);
        }
      } else {
        const wave = 0.5 + 0.5 * Math.sin(elapsed * 1.9 - i * 0.26);
        cScratch
          .copy(cUnauthBase)
          .lerp(cUnauthHi, wave * 0.7)
          .multiplyScalar(0.55 + wave * 0.45);
      }

      segDummy.position.set(0, 0, 0);
      segDummy.rotation.set(0, Math.PI / 2 - i * angleStep, 0);
      segDummy.scale.setScalar(scale);
      segDummy.updateMatrix();
      progressMesh.setMatrixAt(i, segDummy.matrix);
      progressMesh.setColorAt(i, cScratch);
    }

    progressMesh.instanceMatrix.needsUpdate = true;
    if (progressMesh.instanceColor) progressMesh.instanceColor.needsUpdate = true;
  };

  return { root, animate };
}

/**
 * Builds ambient floating 3D micro-particles (translucent glass spheres,
 * warm coral pearls, and amber sparkles) using 3 batched InstancedMeshes.
 */
export function buildAmbientAtmosphere(track: DisposableTracker): AtmosphereRig {
  const root = new THREE.Group();

  const sphereGeo = track(new THREE.SphereGeometry(1, 10, 8));
  const starGeo = createStar4Geometry(1, 0.34, 0.26, track);

  const cyanGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: stageColor.cyanMist,
      emissive: stageColor.sky,
      emissiveIntensity: 0.55,
      roughness: 0.14,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  );
  const coralMat = track(
    new THREE.MeshStandardMaterial({
      color: stageColor.coralSoft,
      emissive: stageColor.coralGlow,
      emissiveIntensity: 0.65,
      roughness: 0.22,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  const amberMat = track(
    new THREE.MeshStandardMaterial({
      color: stageColor.amberLight,
      emissive: stageColor.amberDeep,
      emissiveIntensity: 0.8,
      roughness: 0.2,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    }),
  );

  interface ParticleEntry {
    instanceIdx: number;
    baseX: number;
    baseY: number;
    baseZ: number;
    freqX: number;
    freqY: number;
    freqZ: number;
    ampX: number;
    ampY: number;
    ampZ: number;
    phase: number;
    spinSpeed: number;
    size: number;
  }

  const specs: Array<{
    pos: [number, number, number];
    kind: "glass" | "coral" | "amber";
    size: number;
  }> = [
    { pos: [-4.1, 2.35, -1.1], kind: "glass", size: 0.068 },
    { pos: [-2.4, 2.75, -0.7], kind: "amber", size: 0.056 },
    { pos: [2.35, 2.68, -0.8], kind: "coral", size: 0.052 },
    { pos: [4.15, 2.22, -1.2], kind: "glass", size: 0.064 },
    { pos: [-4.45, 0.48, -0.5], kind: "coral", size: 0.048 },
    { pos: [4.4, 0.56, -0.45], kind: "amber", size: 0.054 },
    { pos: [-3.95, -1.35, -0.6], kind: "amber", size: 0.052 },
    { pos: [3.9, -1.28, -0.65], kind: "glass", size: 0.065 },
    { pos: [-1.85, -1.45, 0.65], kind: "glass", size: 0.045 },
    { pos: [1.95, -1.42, 0.6], kind: "coral", size: 0.044 },
    { pos: [-0.95, 2.85, -1.3], kind: "glass", size: 0.072 },
    { pos: [1.05, 2.92, -1.4], kind: "amber", size: 0.058 },
    { pos: [-2.85, 0.65, -1.4], kind: "glass", size: 0.076 },
    { pos: [2.85, 0.72, -1.35], kind: "glass", size: 0.072 },
    { pos: [-2.1, -0.48, 0.92], kind: "amber", size: 0.042 },
    { pos: [2.15, -0.42, 0.95], kind: "coral", size: 0.042 },
    { pos: [-3.4, 1.9, 0.75], kind: "glass", size: 0.038 },
    { pos: [3.45, 1.85, 0.78], kind: "glass", size: 0.038 },
    { pos: [-0.4, -1.85, -0.9], kind: "coral", size: 0.046 },
    { pos: [0.5, -1.9, -0.85], kind: "amber", size: 0.048 },
    { pos: [-1.5, 1.25, -1.5], kind: "coral", size: 0.055 },
    { pos: [1.55, 1.32, -1.45], kind: "amber", size: 0.052 },
  ];

  const glassEntries: ParticleEntry[] = [];
  const coralEntries: ParticleEntry[] = [];
  const amberEntries: ParticleEntry[] = [];

  specs.forEach((sp, i) => {
    const target = sp.kind === "glass" ? glassEntries : sp.kind === "coral" ? coralEntries : amberEntries;
    target.push({
      instanceIdx: target.length,
      baseX: sp.pos[0],
      baseY: sp.pos[1],
      baseZ: sp.pos[2],
      freqX: 0.38 + (i % 5) * 0.09,
      freqY: 0.52 + (i % 4) * 0.11,
      freqZ: 0.31 + (i % 3) * 0.1,
      ampX: 0.11 + (i % 3) * 0.04,
      ampY: 0.14 + (i % 4) * 0.04,
      ampZ: 0.08 + (i % 3) * 0.03,
      phase: i * 1.13,
      spinSpeed: sp.kind === "amber" ? 0.9 + (i % 3) * 0.35 : 0.3,
      size: sp.size,
    });
  });

  const glassMesh = track(new THREE.InstancedMesh(sphereGeo, cyanGlassMat, glassEntries.length));
  const coralMesh = track(new THREE.InstancedMesh(sphereGeo, coralMat, coralEntries.length));
  const amberMesh = track(new THREE.InstancedMesh(starGeo, amberMat, amberEntries.length));
  glassMesh.frustumCulled = false;
  coralMesh.frustumCulled = false;
  amberMesh.frustumCulled = false;
  root.add(glassMesh, coralMesh, amberMesh);

  const dummy = new THREE.Object3D();
  const updateBatch = (mesh: THREE.InstancedMesh, entries: ParticleEntry[], elapsed: number) => {
    for (const p of entries) {
      dummy.position.set(
        p.baseX + Math.sin(elapsed * p.freqX + p.phase) * p.ampX,
        p.baseY + Math.cos(elapsed * p.freqY + p.phase * 1.3) * p.ampY,
        p.baseZ + Math.sin(elapsed * p.freqZ + p.phase * 0.7) * p.ampZ,
      );
      dummy.rotation.set(0, elapsed * p.spinSpeed + p.phase, Math.sin(elapsed * 0.7 + p.phase) * 0.25);
      dummy.scale.setScalar(p.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(p.instanceIdx, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  updateBatch(glassMesh, glassEntries, 0);
  updateBatch(coralMesh, coralEntries, 0);
  updateBatch(amberMesh, amberEntries, 0);

  const animate = (_dt: number, elapsed: number) => {
    updateBatch(glassMesh, glassEntries, elapsed);
    updateBatch(coralMesh, coralEntries, elapsed);
    updateBatch(amberMesh, amberEntries, elapsed);
  };

  return { root, animate };
}

function createBookPageTexture(accentHex: string, track: DisposableTracker): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, 256, 320);
    bg.addColorStop(0, stageCss.pageTop);
    bg.addColorStop(0.18, stageCss.white);
    bg.addColorStop(1, stageCss.helmetWhite);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 320);

    // Subtle spine crease shadow along left edge
    const spineShade = ctx.createLinearGradient(0, 0, 34, 0);
    spineShade.addColorStop(0, "rgba(15, 45, 91, 0.14)");
    spineShade.addColorStop(1, "rgba(15, 45, 91, 0)");
    ctx.fillStyle = spineShade;
    ctx.fillRect(0, 0, 34, 320);

    // Printed vocabulary header highlight bar
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.roundRect(36, 48, 128, 22, 11);
    ctx.fill();

    // Crisp printed text lines (zero 3D bar clipping)
    const lines = [
      { y: 102, w: 174, color: stageCss.periwinkleSoft },
      { y: 146, w: 152, color: stageCss.pageLineMid },
      { y: 190, w: 166, color: stageCss.periwinkleSoft },
      { y: 234, w: 124, color: stageCss.pageLineLight },
    ];
    for (const line of lines) {
      ctx.fillStyle = line.color;
      ctx.beginPath();
      ctx.roundRect(36, line.y, line.w, 16, 8);
      ctx.fill();
    }
  }
  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds the 4 iconic, articulated 3D orbital sculptures:
 * - vocabulary: Hinged open/close 3D book + fanning inner pages + swaying coral bookmark + GPU-curled turning pages
 * - writing: Essay page with shimmering line bars + independently articulated cursive stylus pen
 * - speaking: Broadcast studio mic tilting attentively + 3 sequentially pulsing concentric wave arcs
 * - study: Breathing white cloud puffs + tilting cobalt check tile + joyfully spinning 4-point gold star
 */
export function buildOrbitalStationSculpture(
  stationId: SpatialStationId,
  materials: Pick<
    SharedStageMaterials,
    "blue" | "cobaltDark" | "cobaltLight" | "navy" | "white" | "cyanGlow" | "emerald" | "amber" | "coral"
  >,
  track: DisposableTracker,
): StationRig {
  const root = new THREE.Group();

  if (stationId === "vocabulary") {
    const bookGroup = new THREE.Group();
    bookGroup.rotation.set(0.24, 0.16, -0.05);
    root.add(bookGroup);

    const spine = new THREE.Mesh(track(new THREE.CylinderGeometry(0.058, 0.058, 0.74, 14)), materials.cobaltDark);
    spine.position.set(0, 0, -0.08);
    bookGroup.add(spine);

    const coverGeo = track(new RoundedBoxGeometry(0.6, 0.74, 0.055, 3, 0.028));

    // Hinged covers pivoted cleanly around the spine
    const leftCoverPivot = new THREE.Group();
    leftCoverPivot.position.set(0, 0, -0.06);
    bookGroup.add(leftCoverPivot);

    const leftCover = new THREE.Mesh(coverGeo, materials.blue);
    leftCover.position.set(-0.3, 0, -0.025);
    leftCoverPivot.add(leftCover);

    const rightCoverPivot = new THREE.Group();
    rightCoverPivot.position.set(0, 0, -0.06);
    bookGroup.add(rightCoverPivot);

    const rightCover = new THREE.Mesh(coverGeo, materials.blue);
    rightCover.position.set(0.3, 0, -0.025);
    rightCoverPivot.add(rightCover);

    // Inner plump page blocks hinged independently with clean printed CanvasTexture surface
    const leftPageTex = createBookPageTexture(stageCss.azure, track);
    const rightPageTex = createBookPageTexture(stageCss.coralGlow, track);
    const pageBlockGeo = track(new RoundedBoxGeometry(0.53, 0.66, 0.075, 3, 0.036));
    const surfaceGeo = track(new THREE.PlaneGeometry(0.45, 0.58));

    const leftPagePivot = new THREE.Group();
    leftPagePivot.position.set(0, 0, -0.038);
    bookGroup.add(leftPagePivot);

    const leftPages = new THREE.Mesh(pageBlockGeo, materials.white);
    leftPages.position.set(-0.275, 0.01, 0.042);
    leftPagePivot.add(leftPages);

    const leftSurface = new THREE.Mesh(
      surfaceGeo,
      track(
        new THREE.MeshBasicMaterial({
          map: leftPageTex,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        }),
      ),
    );
    leftSurface.position.set(-0.265, 0.01, 0.0015);

    const rightPagePivot = new THREE.Group();
    rightPagePivot.position.set(0, 0, -0.038);
    bookGroup.add(rightPagePivot);

    const rightPages = new THREE.Mesh(pageBlockGeo, materials.white);
    rightPages.position.set(0.275, 0.01, 0.042);
    rightPagePivot.add(rightPages);

    const rightSurface = new THREE.Mesh(
      surfaceGeo,
      track(
        new THREE.MeshBasicMaterial({
          map: rightPageTex,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        }),
      ),
    );
    rightSurface.position.set(0.265, 0.01, 0.0015);

    const fanGeo = track(new RoundedBoxGeometry(0.49, 0.63, 0.022, 2, 0.01));

    // Inner fanned sheets hinged cleanly in front of the page blocks
    const fanLeafL = new THREE.Group();
    fanLeafL.position.set(0, 0, 0.068);
    bookGroup.add(fanLeafL);
    const fanMeshL = new THREE.Mesh(fanGeo, materials.white);
    fanMeshL.position.set(-0.265, 0.01, -0.011);
    fanLeafL.add(fanMeshL, leftSurface);

    const fanLeafR = new THREE.Group();
    fanLeafR.position.set(0, 0, 0.068);
    bookGroup.add(fanLeafR);
    const fanMeshR = new THREE.Mesh(fanGeo, materials.white);
    fanMeshR.position.set(0.265, 0.01, -0.011);
    fanLeafR.add(fanMeshR, rightSurface);

    // Warm Coral Bookmark Ribbon hanging from the spine bottom
    const bookmarkPivot = new THREE.Group();
    bookmarkPivot.position.set(0.14, -0.22, 0.045);
    rightPagePivot.add(bookmarkPivot);

    const bookmark = new THREE.Mesh(track(new RoundedBoxGeometry(0.1, 0.34, 0.028, 2, 0.01)), materials.coral);
    bookmark.position.set(0, -0.14, 0);
    bookmarkPivot.add(bookmark);

    // Hover-Only Curved Turning Pages displaced on GPU via aCurl attribute + uBow uniform
    const leafGeo = track(new THREE.PlaneGeometry(0.45, 0.58, 10, 2));
    leafGeo.translate(0.265, 0, 0);
    const lPos = leafGeo.attributes.position;
    const baseCurl = new Float32Array(lPos.count);
    for (let i = 0; i < lPos.count; i++) {
      const px = lPos.getX(i);
      const u = THREE.MathUtils.clamp((px - 0.04) / 0.45, 0, 1);
      baseCurl[i] = Math.sin(u * Math.PI);
    }
    leafGeo.setAttribute("aCurl", new THREE.BufferAttribute(baseCurl, 1));

    const buildFlipLeaf = (accentHex: string, renderOrder: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.01, 0.08);
      pivot.visible = false;

      const bowUniform = { value: 0 };
      const leafMat = track(
        new THREE.MeshStandardMaterial({
          map: createBookPageTexture(accentHex, track),
          roughness: 0.3,
          metalness: 0.02,
          transparent: true,
          opacity: 1,
          depthWrite: true,
          side: THREE.DoubleSide,
        }),
      );
      leafMat.onBeforeCompile = (shader) => {
        shader.uniforms.uBow = bowUniform;
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nattribute float aCurl;\nuniform float uBow;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.z += aCurl * uBow;");
      };
      leafMat.customProgramCacheKey = () => "book-curl-v1";

      const sheet = new THREE.Mesh(leafGeo, leafMat);
      sheet.renderOrder = renderOrder;
      pivot.add(sheet);

      bookGroup.add(pivot);
      return { pivot, mat: leafMat, bowUniform };
    };

    const flipLeafA = buildFlipLeaf(stageCss.coralGlow, 2);
    const flipLeafB = buildFlipLeaf(stageCss.amber, 3);
    let flipClock = 0.18;

    return {
      root,
      animate: (dt, elapsed, hoverWeight, isPriority) => {
        // Book rests cleanly open when not hovered; opens wider & flips pages ONLY on hover
        const coverAngle = 0.54 - hoverWeight * 0.44;
        leftCoverPivot.rotation.y = coverAngle;
        rightCoverPivot.rotation.y = -coverAngle;

        const pageLift = coverAngle + 0.04 + hoverWeight * 0.14;
        leftPagePivot.rotation.y = pageLift;
        rightPagePivot.rotation.y = -pageLift;

        const fanAngle = pageLift + 0.06 + hoverWeight * 0.1;
        fanLeafL.rotation.y = fanAngle;
        fanLeafR.rotation.y = -fanAngle;

        bookmarkPivot.rotation.z = 0.12 + Math.sin(elapsed * 2.5) * (0.04 + hoverWeight * 0.14);

        const isHoverFlipping = hoverWeight > 0.04;
        if (!isHoverFlipping) {
          flipClock = 0.18;
          flipLeafA.pivot.visible = false;
          flipLeafB.pivot.visible = false;
          return;
        }

        const flipSpeed = 0.72 + (isPriority ? 0.08 : 0);
        flipClock = (flipClock + dt * flipSpeed) % 1;

        const updateFlipLeaf = (leaf: ReturnType<typeof buildFlipLeaf>, phaseOffset: number) => {
          const p = (flipClock + phaseOffset) % 1;
          const turnT = THREE.MathUtils.clamp(p / 0.8, 0, 1);
          const eased = turnT < 0.5 ? 2 * turnT * turnT : 1 - Math.pow(-2 * turnT + 2, 2) / 2;

          const phiStart = fanAngle + 0.06;
          const phiEnd = Math.PI - fanAngle - 0.06;
          const phi = THREE.MathUtils.lerp(phiStart, phiEnd, eased);
          leaf.pivot.rotation.y = -phi;

          const arch = Math.sin(turnT * Math.PI);
          leaf.pivot.position.z = 0.08 + 0.052 * arch;
          leaf.bowUniform.value = 0.03 * arch * arch;

          const fadeIn = THREE.MathUtils.clamp(p / 0.06, 0, 1);
          const fadeOut = 1 - THREE.MathUtils.clamp((p - 0.74) / 0.08, 0, 1);
          const alpha = THREE.MathUtils.clamp(hoverWeight * 1.4, 0, 1) * fadeIn * fadeOut;
          leaf.mat.opacity = alpha;
          leaf.pivot.visible = p < 0.82 && alpha > 0.02;
        };

        updateFlipLeaf(flipLeafA, 0);
        updateFlipLeaf(flipLeafB, 0.5);
      },
    };
  }

  if (stationId === "writing") {
    const pageGroup = new THREE.Group();
    pageGroup.rotation.set(-0.14, -0.2, 0.05);
    root.add(pageGroup);

    const page = new THREE.Mesh(track(new RoundedBoxGeometry(0.76, 0.92, 0.07, 3, 0.04)), materials.white);
    pageGroup.add(page);

    const lineSpecs = [
      { w: 0.46, y: 0.22, color: stageColor.azure, emissive: stageColor.cobalt },
      { w: 0.5, y: 0.05, color: stageColor.periwinkleSoft, emissive: stageColor.blue },
      { w: 0.42, y: -0.12, color: stageColor.coralGlow, emissive: stageColor.coralDeep },
      { w: 0.36, y: -0.28, color: stageColor.periwinkleSoft, emissive: stageColor.sky },
    ];
    const lineMeshes: Array<{
      mesh: THREE.Mesh;
      mat: THREE.MeshStandardMaterial;
    }> = [];

    lineSpecs.forEach((ls) => {
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: ls.color,
          emissive: ls.emissive,
          emissiveIntensity: 0.08,
          roughness: 0.24,
        }),
      );
      const bar = new THREE.Mesh(track(new RoundedBoxGeometry(ls.w, 0.06, 0.025, 2, 0.014)), mat);
      bar.position.set(-0.04, ls.y, 0.048);
      pageGroup.add(bar);
      lineMeshes.push({ mesh: bar, mat });
    });

    // Stylus pen rigged with nib tip right at penPivot local origin (0, 0, 0)
    const penPivot = new THREE.Group();
    penPivot.position.set(0.28, 0.08, 0.24);
    pageGroup.add(penPivot);

    const penHolder = new THREE.Group();
    penHolder.rotation.set(0.32, -0.12, -0.46);
    penPivot.add(penHolder);

    const nib = new THREE.Mesh(track(new THREE.ConeGeometry(0.075, 0.2, 16)), materials.amber);
    nib.position.y = 0.1;
    nib.rotation.x = Math.PI;

    const collar = new THREE.Mesh(track(new THREE.TorusGeometry(0.08, 0.018, 8, 16)), materials.cyanGlow);
    collar.position.y = 0.2;
    collar.rotation.x = Math.PI / 2;

    const barrel = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.076, 0.52, 8, 14)), materials.navy);
    barrel.position.y = 0.48;

    const capAccent = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.082, 0.14, 6, 12)), materials.coral);
    capAccent.position.y = 0.7;

    penHolder.add(nib, collar, barrel, capAccent);

    let writePhase = 0;

    return {
      root,
      animate: (dt, elapsed, hoverWeight, isPriority) => {
        writePhase += dt * (1.1 + hoverWeight * 3.6 + (isPriority ? 0.4 : 0));

        // Cursive writing sweep across lines when hovered; gently poised when idle
        const strokeX = Math.sin(writePhase * 1.4) * 0.2;
        const cursiveLoop = Math.sin(writePhase * 4.8) * 0.032;
        const lineStep = Math.cos(writePhase * 0.7) * 0.17 + 0.04;

        const targetX = THREE.MathUtils.lerp(0.26 + Math.sin(elapsed * 1.4) * 0.04, strokeX - 0.04, hoverWeight);
        const targetY = THREE.MathUtils.lerp(
          0.08 + Math.cos(elapsed * 1.7) * 0.04,
          lineStep + cursiveLoop,
          hoverWeight,
        );
        const targetZ = THREE.MathUtils.lerp(0.24, 0.072, hoverWeight);

        penPivot.position.set(targetX, targetY, targetZ);
        penPivot.rotation.z =
          hoverWeight * Math.cos(writePhase * 4.8) * 0.09 + Math.sin(elapsed * 1.6) * 0.04 * (1 - hoverWeight);
        penPivot.rotation.x = hoverWeight * 0.08;

        pageGroup.rotation.x = -0.14 + hoverWeight * 0.1;
        pageGroup.rotation.y = -0.2 + hoverWeight * 0.12;

        // Sequential shimmer wave along the 4 essay lines
        lineMeshes.forEach((entry, idx) => {
          const wave = 0.5 + 0.5 * Math.sin(writePhase * 2.1 - idx * 1.05);
          entry.mat.emissiveIntensity = 0.08 + hoverWeight * (0.25 + 0.95 * wave);
          entry.mesh.scale.x = 1 + hoverWeight * 0.07 * wave;
        });
      },
    };
  }

  if (stationId === "speaking") {
    const micGroup = new THREE.Group();
    micGroup.rotation.set(0.18, 0.22, -0.45);
    root.add(micGroup);

    const handle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.085, 0.06, 0.62, 18)), materials.navy);
    handle.position.y = -0.24;
    micGroup.add(handle);

    const gripRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.095, 0.022, 8, 18)), materials.coral);
    gripRing.position.y = 0.05;
    gripRing.rotation.x = Math.PI / 2;
    micGroup.add(gripRing);

    const collar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.095, 0.1, 18)), materials.blue);
    collar.position.y = 0.11;
    micGroup.add(collar);

    const grilleHead = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 20, 16)), materials.white);
    grilleHead.scale.set(1, 1.15, 1);
    grilleHead.position.y = 0.34;
    micGroup.add(grilleHead);

    const bandMat = track(
      new THREE.MeshStandardMaterial({
        color: stageColor.eyeGlow,
        emissive: stageColor.eyeGlow,
        emissiveIntensity: 1.2,
        roughness: 0.16,
      }),
    );
    const bandRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.222, 0.02, 8, 22)), bandMat);
    bandRing.position.y = 0.34;
    bandRing.rotation.x = Math.PI / 2;
    micGroup.add(bandRing);

    // 3 Concentric Acoustic Wave Arcs pulsing outward from the grille head
    const wavesGroup = new THREE.Group();
    wavesGroup.position.set(0, 0.34, 0.02);
    micGroup.add(wavesGroup);

    const waveSpecs = [
      { r: 0.34, tube: 0.022, color: stageColor.emerald, emissive: stageColor.emerald },
      { r: 0.47, tube: 0.02, color: stageColor.cyan, emissive: stageColor.cyanDeep },
      { r: 0.6, tube: 0.017, color: stageColor.blueLight, emissive: stageColor.blue },
    ];
    const waveArcs = waveSpecs.map((ws) => {
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: ws.color,
          emissive: ws.emissive,
          emissiveIntensity: 0.55,
          roughness: 0.2,
          transparent: true,
          opacity: 0.85,
        }),
      );
      const arcSpan = Math.PI * 0.52;
      const mesh = new THREE.Mesh(track(new THREE.TorusGeometry(ws.r, ws.tube, 8, 18, arcSpan)), mat);
      mesh.rotation.z = -arcSpan / 2;
      wavesGroup.add(mesh);
      return { mesh, mat };
    });

    let ripplePhase = 0;

    return {
      root,
      animate: (dt, elapsed, hoverWeight, isPriority) => {
        ripplePhase += dt * (1.2 + hoverWeight * 3.0 + (isPriority ? 0.45 : 0));

        // Attentive tilt toward the viewer on hover
        micGroup.rotation.x = THREE.MathUtils.lerp(0.18, 0.04 + Math.sin(elapsed * 2.8) * 0.04, hoverWeight);
        micGroup.rotation.y = THREE.MathUtils.lerp(0.22, -0.08, hoverWeight);
        micGroup.rotation.z = THREE.MathUtils.lerp(-0.45, -0.26, hoverWeight);

        bandMat.emissiveIntensity = 1.0 + hoverWeight * 0.8 + Math.sin(ripplePhase * 2.4) * 0.3;

        waveArcs.forEach((arc, idx) => {
          const pulse = 0.5 + 0.5 * Math.sin(ripplePhase * 2.2 - idx * 1.15);
          const expand = 1 + hoverWeight * 0.14 * pulse + Math.sin(elapsed * 2.1 - idx) * 0.025;
          arc.mesh.scale.setScalar(expand);
          arc.mesh.position.x = hoverWeight * 0.045 * pulse;
          arc.mat.emissiveIntensity = 0.35 + hoverWeight * (0.45 + 1.35 * pulse);
          arc.mat.opacity = 0.52 + 0.48 * (hoverWeight > 0.05 ? pulse : 0.7);
        });
      },
    };
  }

  // 4. study: Fluffy 3D White Cloud + Cobalt Check Tile + Joyful Spinning 4-Point Gold Star
  const cloudMat = track(
    new THREE.MeshStandardMaterial({
      color: stageColor.white,
      roughness: 0.24,
      metalness: 0.02,
      emissive: stageColor.pedestalSheen,
      emissiveIntensity: 0.12,
    }),
  );

  const cloudGroup = new THREE.Group();
  root.add(cloudGroup);

  const cloudUnitSphere = track(new THREE.SphereGeometry(1, 18, 14));
  const puffSpecs: Array<[number, number, number, number]> = [
    [0, 0.12, 0, 0.36],
    [-0.32, -0.02, 0.02, 0.28],
    [0.34, -0.03, 0.02, 0.27],
    [-0.14, -0.08, 0.08, 0.25],
    [0.16, -0.08, 0.08, 0.25],
    [0.14, 0.2, -0.04, 0.26],
  ];
  const cloudPuffs = puffSpecs.map(([px, py, pz, r]) => {
    const sphere = new THREE.Mesh(cloudUnitSphere, cloudMat);
    const basePos = new THREE.Vector3(px, py, pz);
    const dir = basePos.clone();
    if (dir.lengthSq() < 0.001) dir.set(0, 1, 0);
    dir.normalize();
    sphere.position.copy(basePos);
    sphere.scale.setScalar(r);
    cloudGroup.add(sphere);
    return { sphere, basePos, dir, radius: r };
  });

  // Checkmark badge tile & checkmark grouped together so they tilt cleanly as one prop
  const badgeGroup = new THREE.Group();
  badgeGroup.position.set(0.24, -0.04, 0.32);
  badgeGroup.rotation.set(-0.1, -0.18, 0.08);
  root.add(badgeGroup);

  const badgeTile = new THREE.Mesh(track(new RoundedBoxGeometry(0.36, 0.36, 0.08, 3, 0.05)), materials.blue);
  badgeGroup.add(badgeTile);

  const checkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.09, -0.01, 0.06),
    new THREE.Vector3(-0.02, -0.08, 0.07),
    new THREE.Vector3(0.09, 0.08, 0.05),
  ]);
  const check = new THREE.Mesh(track(new THREE.TubeGeometry(checkCurve, 12, 0.028, 8, false)), materials.cyanGlow);
  badgeGroup.add(check);

  const starPivot = new THREE.Group();
  starPivot.position.set(-0.34, 0.34, 0.36);
  root.add(starPivot);

  const warmStar = new THREE.Mesh(createStar4Geometry(0.16, 0.05, 0.04, track), materials.amber);
  starPivot.add(warmStar);

  let starSpin = 0;

  return {
    root,
    animate: (dt, elapsed, hoverWeight, isPriority) => {
      starSpin += dt * (0.45 + hoverWeight * 3.8 + (isPriority ? 0.55 : 0));

      // Cloud puffs breathe outward softly
      cloudPuffs.forEach((p, idx) => {
        const breath = hoverWeight * 0.07 + Math.sin(elapsed * 2.2 + idx * 0.9) * 0.016;
        p.sphere.position.copy(p.basePos).addScaledVector(p.dir, breath);
        p.sphere.scale.setScalar(p.radius * (1 + hoverWeight * 0.055 + Math.sin(elapsed * 2.0 + idx) * 0.015));
      });

      // Cobalt check tile tilts forward toward the user
      badgeGroup.rotation.x = THREE.MathUtils.lerp(-0.1, 0.16, hoverWeight);
      badgeGroup.rotation.y = THREE.MathUtils.lerp(-0.18, 0.04, hoverWeight);
      badgeGroup.rotation.z = THREE.MathUtils.lerp(0.08, -0.02, hoverWeight);
      badgeGroup.position.z = 0.32 + hoverWeight * 0.09;
      badgeGroup.scale.setScalar(1 + hoverWeight * 0.09);

      // Amber-gold 4-point star spins joyfully
      starPivot.rotation.y = starSpin;
      starPivot.rotation.z = Math.sin(elapsed * 1.9) * (0.1 + hoverWeight * 0.12);
      starPivot.position.y = 0.34 + hoverWeight * 0.08 + Math.sin(elapsed * 2.7) * 0.025;
      starPivot.scale.setScalar(1 + hoverWeight * 0.18 + Math.sin(elapsed * 4.4) * 0.04 * hoverWeight);
    },
  };
}
