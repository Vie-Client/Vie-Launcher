import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import dragonHeadUrl from '../../assets/vie-dragon-head.glb';
import vieDragonLogo from '../../assets/vie-logo.png';
import { soundEngine } from '../../audio/soundEngine';
import { useI18n } from '../../i18n/I18nContext';
import { createDragonScaleTextures } from './dragonScaleTextures';

interface DragonIntro3DProps {
  seekTimeSec?: number | null;
  onComplete: () => void;
  onWebGlError: () => void;
}

const TOTAL_DURATION = 9.2;
const ASCEND_END = 5.0;
const STOP_END = 6.2;
const TOP_Y = 18.0;
const LOGO_Y = TOP_Y + 0.55;

// Continuous high-detail spline body topology (updated in-place, zero GC allocs)
const RINGS = 132;
const RADIAL = 24;
const FIN_RINGS = 132;
const WHISKER_SEGS = 14;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function seededRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Muscular serpentine Vietnamese dragon cross-section radius along s ∈ [0..1] (0=neck, 1=tail tip).
 */
function bodyRadiusAt(s: number): number {
  if (s < 0.08) return lerp(0.18, 0.27, s / 0.08);
  if (s < 0.24) return lerp(0.27, 0.29, (s - 0.08) / 0.16);
  if (s < 0.68) return lerp(0.29, 0.18, (s - 0.24) / 0.44);
  return lerp(0.18, 0.022, Math.pow((s - 0.68) / 0.32, 1.15));
}

function createLegRig(
  scaleMat: THREE.Material,
  goldMat: THREE.Material,
  side: 1 | -1,
  disposables: Array<{ dispose: () => void }>,
): { root: THREE.Group; knee: THREE.Group } {
  const root = new THREE.Group();
  // Curved muscular swept-back thigh using TubeGeometry (no straight stick pipes!)
  const thighCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.18, -0.14, side * 0.12),
    new THREE.Vector3(-0.36, -0.22, side * 0.08),
  ]);
  const thighGeo = new THREE.TubeGeometry(thighCurve, 10, 0.078, 10, false);
  const foreCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.16, -0.06, side * 0.04),
    new THREE.Vector3(-0.28, -0.02, side * 0.02),
  ]);
  const foreGeo = new THREE.TubeGeometry(foreCurve, 8, 0.048, 8, false);
  const clawGeo = new THREE.ConeGeometry(0.018, 0.14, 6);
  clawGeo.rotateZ(Math.PI * 0.55);
  clawGeo.translate(-0.06, 0, 0);
  disposables.push(thighGeo, foreGeo, clawGeo);

  const thigh = new THREE.Mesh(thighGeo, scaleMat);
  root.add(thigh);

  const knee = new THREE.Group();
  knee.position.set(-0.36, -0.22, side * 0.08);
  const fore = new THREE.Mesh(foreGeo, scaleMat);
  knee.add(fore);

  const paw = new THREE.Group();
  paw.position.set(-0.28, -0.02, side * 0.02);
  for (let c = -1; c <= 1; c++) {
    const claw = new THREE.Mesh(clawGeo, goldMat);
    claw.position.set(0, c * 0.015, c * 0.028);
    claw.rotation.y = c * 0.25;
    paw.add(claw);
  }
  knee.add(paw);
  root.add(knee);
  return { root, knee };
}

export function DragonIntro3D({ seekTimeSec = null, onComplete, onWebGlError }: DragonIntro3DProps) {
  const { t } = useI18n();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const titleWrapRef = useRef<HTMLDivElement | null>(null);
  const completeRef = useRef(onComplete);
  const errorRef = useRef(onWebGlError);
  completeRef.current = onComplete;
  errorRef.current = onWebGlError;

  const [loaded, setLoaded] = useState(false);
  const [titleState, setTitleState] = useState<{ opacity: number; sheen: number }>({
    opacity: 0,
    sheen: 0,
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
    } catch {
      errorRef.current();
      return;
    }

    const getSize = () => ({
      w: Math.max(320, host.clientWidth || window.innerWidth),
      h: Math.max(240, host.clientHeight || window.innerHeight),
    });

    const { w: initW, h: initH } = getSize();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x040509, 1);

    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const disposables: Array<{ dispose: () => void }> = [];
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x040509);
    scene.fog = new THREE.Fog(0x040509, 16, 38);

    // Subtle studio reflections so every overlapping scale catches crisp specular rim highlights
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.05);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.42;
    roomEnv.dispose();
    pmrem.dispose();
    disposables.push(envTarget);

    const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 80);

    let composer: EffectComposer | null = null;
    try {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.16, 0.24, 1.38));
      composer.addPass(new OutputPass());
    } catch {
      composer = null;
    }

    const renderFrame = () => {
      if (composer) {
        try {
          composer.render();
          return;
        } catch {
          composer = null;
        }
      }
      renderer.render(scene, camera);
    };

    // Sky lighting rig following altitude
    const keyLight = new THREE.DirectionalLight(0xffe9ce, 2.7);
    const rimLight = new THREE.DirectionalLight(0xebb955, 2.35);
    const underFill = new THREE.DirectionalLight(0x314669, 0.65);
    scene.add(keyLight, rimLight, underFill);

    // Procedural 512px overlapping scale PBR maps
    const scaleMaps = createDragonScaleTextures();
    disposables.push(scaleMaps);

    const bodyMat = new THREE.MeshPhysicalMaterial({
      map: scaleMaps.albedoMap,
      normalMap: scaleMaps.normalMap,
      normalScale: new THREE.Vector2(1.5, 1.5),
      roughnessMap: scaleMaps.roughnessMap,
      roughness: 1.0,
      metalness: 0.28,
      clearcoat: 0.34,
      clearcoatRoughness: 0.28,
    });
    const headMat = new THREE.MeshPhysicalMaterial({
      color: 0x760a10,
      roughness: 0.28,
      metalness: 0.40,
      clearcoat: 0.46,
      clearcoatRoughness: 0.24,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd9ad4e,
      roughness: 0.26,
      metalness: 0.86,
    });
    const finMat = new THREE.MeshStandardMaterial({
      map: scaleMaps.finMap,
      alphaMap: null,
      transparent: true,
      alphaTest: 0.08,
      emissive: 0x6e2408,
      emissiveIntensity: 0.22,
      roughness: 0.36,
      metalness: 0.52,
      side: THREE.DoubleSide,
    });
    const whiskerMat = new THREE.MeshStandardMaterial({
      color: 0xd9ad4e,
      roughness: 0.28,
      metalness: 0.84,
      side: THREE.DoubleSide,
    });
    disposables.push(bodyMat, headMat, goldMat, finMat, whiskerMat);

    // ==================== 1. Pre-allocated Continuous Body Mesh ====================
    const bodyVertCount = RINGS * RADIAL;
    const bodyPos = new Float32Array(bodyVertCount * 3);
    const bodyUv = new Float32Array(bodyVertCount * 2);
    const bodyIndices: number[] = [];
    for (let i = 0; i < RINGS; i++) {
      const u = i / (RINGS - 1);
      for (let j = 0; j < RADIAL; j++) {
        const v = j / RADIAL;
        const vi = i * RADIAL + j;
        bodyUv[vi * 2 + 0] = u;
        bodyUv[vi * 2 + 1] = v;
      }
    }
    for (let i = 0; i < RINGS - 1; i++) {
      for (let j = 0; j < RADIAL; j++) {
        const jNext = (j + 1) % RADIAL;
        const a = i * RADIAL + j;
        const b = i * RADIAL + jNext;
        const c = (i + 1) * RADIAL + j;
        const d = (i + 1) * RADIAL + jNext;
        bodyIndices.push(a, c, b, b, c, d);
      }
    }
    const bodyGeo = new THREE.BufferGeometry();
    bodyGeo.setAttribute('position', new THREE.BufferAttribute(bodyPos, 3));
    bodyGeo.setAttribute('uv', new THREE.BufferAttribute(bodyUv, 2));
    bodyGeo.setIndex(bodyIndices);
    disposables.push(bodyGeo);
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.frustumCulled = false;
    scene.add(bodyMesh);

    // ==================== 2. Billowing Feathered Crimson-Gold Dorsal Crest ====================
    const finPos = new Float32Array(FIN_RINGS * 2 * 3);
    const finUv = new Float32Array(FIN_RINGS * 2 * 2);
    const finIndices: number[] = [];
    for (let i = 0; i < FIN_RINGS; i++) {
      const u = i / (FIN_RINGS - 1);
      finUv[i * 4 + 0] = u;
      finUv[i * 4 + 1] = 0;
      finUv[i * 4 + 2] = u;
      finUv[i * 4 + 3] = 1;
    }
    for (let i = 0; i < FIN_RINGS - 1; i++) {
      const a = i * 2;
      finIndices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    const finGeo = new THREE.BufferGeometry();
    finGeo.setAttribute('position', new THREE.BufferAttribute(finPos, 3));
    finGeo.setAttribute('uv', new THREE.BufferAttribute(finUv, 2));
    finGeo.setIndex(finIndices);
    disposables.push(finGeo);
    const finMesh = new THREE.Mesh(finGeo, finMat);
    finMesh.frustumCulled = false;
    scene.add(finMesh);

    // ==================== 3. Two Animated Trailing Golden Whiskers ====================
    const whiskerMeshes: Array<{ pos: Float32Array; geo: THREE.BufferGeometry; side: 1 | -1 }> = [];
    for (const side of [1, -1] as const) {
      const wPos = new Float32Array(WHISKER_SEGS * 2 * 3);
      const wIdx: number[] = [];
      for (let i = 0; i < WHISKER_SEGS - 1; i++) {
        const a = i * 2;
        wIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      const wGeo = new THREE.BufferGeometry();
      wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
      wGeo.setIndex(wIdx);
      disposables.push(wGeo);
      const wMesh = new THREE.Mesh(wGeo, whiskerMat);
      wMesh.frustumCulled = false;
      scene.add(wMesh);
      whiskerMeshes.push({ pos: wPos, geo: wGeo, side });
    }

    // ==================== 4. Four Articulated Swimming Clawed Legs ====================
    const legFL = createLegRig(bodyMat, goldMat, 1, disposables);
    const legFR = createLegRig(bodyMat, goldMat, -1, disposables);
    const legBL = createLegRig(bodyMat, goldMat, 1, disposables);
    const legBR = createLegRig(bodyMat, goldMat, -1, disposables);
    scene.add(legFL.root, legFR.root, legBL.root, legBR.root);

    // ==================== 5. Real Sculpted Head Anchor ====================
    const headAnchor = new THREE.Group();
    scene.add(headAnchor);

    // ==================== 6. Stars, Speed Streaks & 3D VIE Logo Plane ====================
    const STAR_COUNT = 180;
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i++) {
      starPos[i * 3 + 0] = (seededRand(i * 11.3 + 1.1) - 0.5) * 26;
      starPos[i * 3 + 1] = -6 + seededRand(i * 7.7 + 2.3) * 36;
      starPos[i * 3 + 2] = -12 + seededRand(i * 5.9 + 3.7) * 16;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xf7d894,
      size: 0.055,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    disposables.push(starGeo, starMat);
    scene.add(new THREE.Points(starGeo, starMat));

    const STREAK_COUNT = 48;
    const streakPositions = new Float32Array(STREAK_COUNT * 2 * 3);
    const streakSeeds: Array<{ x: number; z: number; y0: number; len: number; spd: number }> = [];
    for (let i = 0; i < STREAK_COUNT; i++) {
      const ang = seededRand(i * 19.3) * Math.PI * 2;
      const rad = 2.8 + seededRand(i * 13.7) * 5.8;
      streakSeeds.push({
        x: Math.cos(ang) * rad,
        z: Math.sin(ang) * rad * 0.65 - 1.2,
        y0: seededRand(i * 9.1) * 18,
        len: 0.5 + seededRand(i * 6.3) * 1.2,
        spd: 0.8 + seededRand(i * 4.7) * 0.9,
      });
    }
    const streakGeo = new THREE.BufferGeometry();
    streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPositions, 3));
    const streakMat = new THREE.LineBasicMaterial({
      color: 0xe6be68,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    disposables.push(streakGeo, streakMat);
    const streaks = new THREE.LineSegments(streakGeo, streakMat);
    scene.add(streaks);

    // Living golden ember wake trailing off the dragon's spine
    const WAKE_COUNT = 96;
    const wakePos = new Float32Array(WAKE_COUNT * 3);
    const wakeGeo = new THREE.BufferGeometry();
    wakeGeo.setAttribute('position', new THREE.BufferAttribute(wakePos, 3));
    const wakeMat = new THREE.PointsMaterial({
      color: 0xffd780,
      size: 0.062,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    disposables.push(wakeGeo, wakeMat);
    scene.add(new THREE.Points(wakeGeo, wakeMat));

    // Real 3D VIE logo plane (dragon physically passes IN FRONT z>0 & BEHIND z<0!)
    const logoGroup = new THREE.Group();
    logoGroup.position.set(0, LOGO_Y, 0);
    const haloGeo = new THREE.TorusGeometry(1.42, 0.014, 12, 96);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xe0b653,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const haloRing = new THREE.Mesh(haloGeo, haloMat);
    haloRing.position.z = -0.06;
    const logoGeo = new THREE.PlaneGeometry(2.05, 2.05);
    const logoMat = new THREE.MeshBasicMaterial({
      transparent: true,
      alphaTest: 0.12,
      opacity: 0,
      depthWrite: true,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const logoMesh = new THREE.Mesh(logoGeo, logoMat);
    disposables.push(haloGeo, haloMat, logoGeo, logoMat);
    logoGroup.add(haloRing, logoMesh);
    logoGroup.visible = false;
    scene.add(logoGroup);

    // ==================== Continuous Smooth Flight Path (zero C0 kinks!) ====================
    const stopHeadPos = new THREE.Vector3(-2.65, LOGO_Y + 0.35, 0.85);
    const orbitStartAngle = Math.atan2(stopHeadPos.z / 2.1, stopHeadPos.x / 2.68);
    // Pre-build a smooth Catmull-Rom sampled master trail covering u ∈ [-2.5 .. TOTAL_DURATION]
    const rawTrailPts: THREE.Vector3[] = [];
    const rawSamples = 140;
    for (let i = 0; i <= rawSamples; i++) {
      const u = lerp(-2.2, TOTAL_DURATION, i / rawSamples);
      const pt = new THREE.Vector3();
      if (u <= ASCEND_END) {
        const p = u / ASCEND_END;
        const theta = 0.25 + 2.4 * p + 7.2 * p * Math.abs(p);
        const radius = lerp(2.85, 2.25, clamp(p, 0, 1));
        const y = TOP_Y * (0.38 * p + 0.62 * p * Math.abs(p));
        pt.set(Math.cos(theta) * radius, y, Math.sin(theta) * radius * 0.7);
      } else if (u <= STOP_END) {
        const s = (u - ASCEND_END) / (STOP_END - ASCEND_END);
        const e = easeOutCubic(clamp(s / 0.65, 0, 1));
        const pEnd = 1.0;
        const thEnd = 0.25 + 2.4 * pEnd + 7.2 * pEnd;
        const endA = new THREE.Vector3(Math.cos(thEnd) * 2.25, TOP_Y, Math.sin(thEnd) * 2.25 * 0.7);
        pt.lerpVectors(endA, stopHeadPos, e);
        pt.x -= Math.sin(s * Math.PI) * 0.32;
      } else {
        const o = (u - STOP_END) / (TOTAL_DURATION - STOP_END);
        const theta = orbitStartAngle - o * Math.PI * 2.45;
        const rx = 2.68;
        const rz = 2.10;
        const tiltY = Math.sin(theta) * 0.72; // gentle diagonal coil framing logo cleanly!
        pt.set(
          Math.cos(theta) * rx,
          LOGO_Y + tiltY + Math.sin(theta * 2.0) * 0.22,
          Math.sin(theta) * rz,
        );
      }
      rawTrailPts.push(pt);
    }
    const masterCurve = new THREE.CatmullRomCurve3(rawTrailPts, false, 'centripetal', 0.5);
    const sampleBaseTrail = (u: number, out: THREE.Vector3) => {
      const norm = clamp((u - -2.2) / (TOTAL_DURATION + 2.2), 0, 1);
      masterCurve.getPoint(norm, out);
    };

    // Pre-allocated scratch vectors for zero-GC 60fps skinning
    const spinePts: THREE.Vector3[] = Array.from({ length: RINGS }, () => new THREE.Vector3());
    const tangents: THREE.Vector3[] = Array.from({ length: RINGS }, () => new THREE.Vector3());
    const normals: THREE.Vector3[] = Array.from({ length: RINGS }, () => new THREE.Vector3());
    const binormals: THREE.Vector3[] = Array.from({ length: RINGS }, () => new THREE.Vector3());
    const worldUp = new THREE.Vector3(0, 1, 0);
    const tmpPrev = new THREE.Vector3();
    const tmpNext = new THREE.Vector3();
    const tmpCross = new THREE.Vector3();
    const tmpBasis = new THREE.Matrix4();
    const tmpQ = new THREE.Quaternion();
    const tmpScale = new THREE.Vector3(1, 1, 1);

    const evaluateSceneAt = (tSec: number) => {
      const t = clamp(tSec, 0, TOTAL_DURATION);

      // Dragon speed / trailing span across the 3 acts (longer sweeping body during climb, tight embrace during orbit)
      const isAscend = t <= ASCEND_END;
      const isStop = t > ASCEND_END && t <= STOP_END;
      const bodyArcTime = isAscend ? 1.55 : isStop ? lerp(1.55, 2.35, (t - ASCEND_END) / (STOP_END - ASCEND_END)) : 2.15;
      const swimFreq = isAscend ? lerp(4.2, 8.2, t / ASCEND_END) : isStop ? 4.4 : 6.2;
      const swimAmp = isAscend ? lerp(0.18, 0.28, t / ASCEND_END) : isStop ? 0.20 : 0.16;

      // Build continuous undulating spine from head (i=0) to tail tip (i=RINGS-1)
      for (let i = 0; i < RINGS; i++) {
        const s = i / (RINGS - 1);
        const uRing = t - s * bodyArcTime;
        const p = spinePts[i];
        sampleBaseTrail(uRing, p);

        // Living serpentine sinusoidal wave that NEVER stops rolling down the body!
        const envelope = Math.sin(clamp(s * 1.15, 0, 1) * Math.PI * 0.5) * (0.45 + 0.55 * s);
        const waveSide = Math.sin(s * 13.5 - t * swimFreq) * swimAmp * envelope;
        const waveUp = Math.cos(s * 10.5 - t * (swimFreq * 0.85)) * (swimAmp * 0.52) * envelope;
        p.x += waveSide * 0.65;
        p.z += waveSide * 0.85;
        p.y += waveUp;
      }

      // Compute tangents & twist-free Bishop parallel-transport frames
      for (let i = 0; i < RINGS; i++) {
        if (i === 0) tmpNext.subVectors(spinePts[0], spinePts[1]);
        else if (i === RINGS - 1) tmpNext.subVectors(spinePts[i - 1], spinePts[i]);
        else tmpNext.subVectors(spinePts[i - 1], spinePts[i + 1]);
        if (tmpNext.lengthSq() < 1e-8) tmpNext.set(1, 0, 0);
        tangents[i].copy(tmpNext).normalize();
      }

      // Initial frame at head (keep dorsal upright toward +Y)
      binormals[0].crossVectors(tangents[0], worldUp);
      if (binormals[0].lengthSq() < 1e-5) binormals[0].set(0, 0, 1);
      binormals[0].normalize();
      normals[0].crossVectors(binormals[0], tangents[0]).normalize();

      for (let i = 1; i < RINGS; i++) {
        tmpQ.setFromUnitVectors(tangents[i - 1], tangents[i]);
        normals[i].copy(normals[i - 1]).applyQuaternion(tmpQ).normalize();
        binormals[i].crossVectors(tangents[i], normals[i]).normalize();
        normals[i].crossVectors(binormals[i], tangents[i]).normalize();
      }

      // Update continuous scaled body mesh vertices
      for (let i = 0; i < RINGS; i++) {
        const s = i / (RINGS - 1);
        const r = bodyRadiusAt(s);
        const p = spinePts[i];
        const N = normals[i];
        const B = binormals[i];
        for (let j = 0; j < RADIAL; j++) {
          // j=0 sits along dorsal (+N), j=RADIAL/2 sits along golden belly (-N)
          const ang = (j / RADIAL) * Math.PI * 2;
          const cosA = Math.cos(ang);
          const sinA = Math.sin(ang);
          const ovalN = r * (cosA > 0 ? 1.0 + cosA * 0.08 : 0.90);
          const ovalB = r * 1.06;
          const ox = N.x * (cosA * ovalN) + B.x * (sinA * ovalB);
          const oy = N.y * (cosA * ovalN) + B.y * (sinA * ovalB);
          const oz = N.z * (cosA * ovalN) + B.z * (sinA * ovalB);
          const vi = (i * RADIAL + j) * 3;
          bodyPos[vi + 0] = p.x + ox;
          bodyPos[vi + 1] = p.y + oy;
          bodyPos[vi + 2] = p.z + oz;
        }
      }
      bodyGeo.attributes.position.needsUpdate = true;
      bodyGeo.computeVertexNormals();

      // Update billowing feathered crimson-gold dorsal crest (starts cleanly behind head at s=0.045)
      for (let i = 0; i < FIN_RINGS; i++) {
        const s = i / (FIN_RINGS - 1);
        const r = bodyRadiusAt(s);
        const p = spinePts[i];
        const N = normals[i];
        const B = binormals[i];
        const headClear = clamp((s - 0.04) / 0.08, 0, 1);
        const tailPlume = s > 0.84 ? lerp(1.0, 2.2, (s - 0.84) / 0.16) : 1.0;
        const finH = (0.16 + r * 0.68) * headClear * tailPlume;
        const flutter = Math.sin(s * 22.0 - t * (swimFreq * 1.45)) * 0.068 * (0.35 + s);
        const bx = p.x + N.x * (r * 0.90);
        const by = p.y + N.y * (r * 0.90);
        const bz = p.z + N.z * (r * 0.90);
        const vi = i * 6;
        finPos[vi + 0] = bx;
        finPos[vi + 1] = by;
        finPos[vi + 2] = bz;
        finPos[vi + 3] = bx + N.x * finH + B.x * flutter;
        finPos[vi + 4] = by + N.y * finH + B.y * flutter;
        finPos[vi + 5] = bz + N.z * finH + B.z * flutter;
      }
      finGeo.attributes.position.needsUpdate = true;
      finGeo.computeVertexNormals();

      // Seat real 24,426-tri sculpted head seamlessly on ring 0!
      const hT = tangents[0].clone();
      if (isStop) {
        // Gently turn sculpted head to stare right at VIE CLIENT logo!
        const sBlend = Math.sin(clamp((t - ASCEND_END) / (STOP_END - ASCEND_END), 0, 1) * Math.PI);
        tmpPrev.set(0, LOGO_Y, 0).sub(spinePts[0]).normalize();
        hT.lerp(tmpPrev, sBlend * 0.82).normalize();
      }
      tmpCross.crossVectors(hT, worldUp);
      if (tmpCross.lengthSq() < 1e-5) tmpCross.set(0, 0, 1);
      tmpCross.normalize();
      const hN = new THREE.Vector3().crossVectors(tmpCross, hT).normalize();
      tmpBasis.makeBasis(hT, hN, tmpCross);
      headAnchor.position.copy(spinePts[0]).addScaledVector(hT, -0.05);
      headAnchor.quaternion.setFromRotationMatrix(tmpBasis);
      headAnchor.scale.setScalar(1.0);

      // Update 2 animated trailing golden whiskers from snout tip
      for (const w of whiskerMeshes) {
        const startPt = new THREE.Vector3(0.86, 0.08, w.side * 0.14).applyMatrix4(headAnchor.matrixWorld);
        headAnchor.updateMatrixWorld(true);
        const startReal = new THREE.Vector3(0.82, 0.06, w.side * 0.14).applyMatrix4(headAnchor.matrixWorld);
        for (let k = 0; k < WHISKER_SEGS; k++) {
          const ks = k / (WHISKER_SEGS - 1);
          const whip = Math.sin(ks * 8.5 - t * (swimFreq * 1.5) + w.side) * 0.16 * ks;
          const droop = Math.cos(ks * 5.2 - t * 4.2) * 0.09 * ks;
          const px = startReal.x - hT.x * (ks * 1.05) + tmpCross.x * (w.side * ks * 0.34 + whip) + hN.x * droop;
          const py = startReal.y - hT.y * (ks * 1.05) + tmpCross.y * (w.side * ks * 0.34 + whip) + hN.y * droop;
          const pz = startReal.z - hT.z * (ks * 1.05) + tmpCross.z * (w.side * ks * 0.34 + whip) + hN.z * droop;
          const thick = lerp(0.022, 0.004, ks);
          const wi = k * 6;
          w.pos[wi + 0] = px;
          w.pos[wi + 1] = py - thick;
          w.pos[wi + 2] = pz;
          w.pos[wi + 3] = px;
          w.pos[wi + 4] = py + thick;
          w.pos[wi + 5] = pz;
        }
        w.geo.attributes.position.needsUpdate = true;
        w.geo.computeVertexNormals();
        void startPt;
      }

      // Attach & continuously swim 4 sleek muscular curved clawed limbs
      const attachLeg = (leg: { root: THREE.Group; knee: THREE.Group }, ringIdx: number, side: 1 | -1, phaseOff: number) => {
        const p = spinePts[ringIdx];
        const r = bodyRadiusAt(ringIdx / (RINGS - 1));
        tmpBasis.makeBasis(tangents[ringIdx], normals[ringIdx], binormals[ringIdx]);
        leg.root.position
          .copy(p)
          .addScaledVector(binormals[ringIdx], side * r * 0.72)
          .addScaledVector(normals[ringIdx], -r * 0.28);
        leg.root.quaternion.setFromRotationMatrix(tmpBasis);
        const row = Math.sin(t * swimFreq * 0.68 + phaseOff);
        leg.root.rotateY(side * (-0.12 + row * 0.14));
        leg.root.rotateZ(-0.18 + row * 0.22);
        leg.knee.rotation.z = 0.18 - row * 0.22;
      };
      attachLeg(legFL, 22, 1, 0);
      attachLeg(legFR, 22, -1, Math.PI * 0.65);
      attachLeg(legBL, 72, 1, Math.PI);
      attachLeg(legBR, 72, -1, Math.PI * 1.65);

      // Pinpoint golden ember wake trailing off spine
      const wAttr = wakeGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < WAKE_COUNT; i++) {
        const ri = Math.floor((i / WAKE_COUNT) * (RINGS - 1));
        const sp = spinePts[ri];
        const jx = Math.sin(t * 2.5 + i * 7.1) * 0.42 * (0.2 + i / WAKE_COUNT);
        const jy = Math.cos(t * 2.2 + i * 5.3) * 0.38 * (0.2 + i / WAKE_COUNT);
        const jz = Math.sin(t * 1.9 + i * 9.7) * 0.42 * (0.2 + i / WAKE_COUNT);
        wAttr.setXYZ(i, sp.x + jx, sp.y + jy, sp.z + jz);
      }
      wAttr.needsUpdate = true;

      // Camera framing
      const camTargetY = isAscend ? spinePts[10].y + 0.35 : LOGO_Y - 0.18;
      const camDist = isAscend
        ? lerp(8.8, 8.2, t / ASCEND_END)
        : lerp(8.2, 9.6, easeOutCubic(clamp((t - ASCEND_END) / 1.1, 0, 1)));
      const camX = isAscend
        ? Math.sin(t * 0.5) * 0.6
        : lerp(Math.sin(ASCEND_END * 0.5) * 0.6, 0, easeOutCubic(clamp((t - ASCEND_END) / 0.9, 0, 1)));
      camera.position.set(camX, camTargetY - (isAscend ? 0.65 : 0.0), camDist);
      camera.lookAt(0, camTargetY, 0);

      keyLight.position.set(5.5, camTargetY + 8.5, 7.5);
      rimLight.position.set(-7.5, camTargetY + 3.8, -5.2);
      underFill.position.set(0, camTargetY - 4.5, 3.8);

      // Sky speed streaks rush downward faster as dragon climbs
      const sAttr = streakGeo.attributes.position as THREE.BufferAttribute;
      if (t < STOP_END) {
        const p = clamp(t / ASCEND_END, 0, 1);
        const spdI = isAscend ? p : Math.max(0, 1 - (t - ASCEND_END) / 0.7);
        streakMat.opacity = lerp(0.10, 0.54, spdI);
        const fallOffset = t * (2.6 + p * 12.5);
        for (let i = 0; i < STREAK_COUNT; i++) {
          const s = streakSeeds[i];
          const ySpan = 16;
          const relY = (((s.y0 - fallOffset * s.spd) % ySpan) + ySpan) % ySpan - ySpan * 0.5;
          const y = camTargetY + relY;
          const l = s.len * (0.65 + spdI * 1.45);
          sAttr.setXYZ(i * 2 + 0, s.x, y, s.z);
          sAttr.setXYZ(i * 2 + 1, s.x, y + l, s.z);
        }
        sAttr.needsUpdate = true;
        streaks.visible = true;
      } else {
        streaks.visible = false;
      }

      // 3D VIE logo & title materialize crisply at sky apex (t = 4.88..5.55s)
      const rev = easeOutCubic(clamp((t - 4.88) / 0.65, 0, 1));
      logoGroup.visible = rev > 0.01;
      logoMat.opacity = rev;
      haloMat.opacity = rev * 0.34;
      logoGroup.scale.setScalar(lerp(0.88, 1.0, rev));

      const sheen = clamp((t - 5.4) / 1.8, 0, 1);
      if (titleWrapRef.current) {
        titleWrapRef.current.style.opacity = rev.toFixed(3);
        titleWrapRef.current.style.transform = `translate3d(0, ${(1 - rev) * 14}px, 0)`;
      }
      setTitleState((prev) =>
        Math.abs(prev.opacity - rev) > 0.015 || Math.abs(prev.sheen - sheen) > 0.02
          ? { opacity: rev, sheen }
          : prev,
      );

      renderFrame();
    };

    const onResize = () => {
      const { w, h } = getSize();
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let disposed = false;
    let rafId = 0;
    let headReady = false;
    let logoReady = false;

    const tryStart = () => {
      if (disposed || !headReady || !logoReady) return;
      setLoaded(true);

      if (seekTimeSec !== null && seekTimeSec !== undefined) {
        evaluateSceneAt(seekTimeSec);
        return;
      }

      let warmup = 0;
      let startMs = 0;
      let firedAscend = false;
      let firedStop = false;
      let firedOrbit = false;
      let completed = false;

      const tick = (now: number) => {
        if (disposed) return;
        if (warmup < 2) {
          warmup++;
          evaluateSceneAt(0);
          rafId = requestAnimationFrame(tick);
          return;
        }
        if (startMs === 0) startMs = now;
        const elapsed = (now - startMs) * 0.001;

        if (!firedAscend && elapsed >= 0.12) {
          firedAscend = true;
          soundEngine.playDragonIntroPhase('ascend');
        }
        if (!firedStop && elapsed >= ASCEND_END) {
          firedStop = true;
          soundEngine.playDragonIntroPhase('stop');
        }
        if (!firedOrbit && elapsed >= STOP_END) {
          firedOrbit = true;
          soundEngine.playDragonIntroPhase('orbit');
        }

        evaluateSceneAt(elapsed);

        if (elapsed >= TOTAL_DURATION && !completed) {
          completed = true;
          completeRef.current();
          return;
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    };

    const texLoader = new THREE.TextureLoader();
    texLoader.load(
      vieDragonLogo,
      (tex) => {
        if (disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        disposables.push(tex);
        logoMat.map = tex;
        logoMat.needsUpdate = true;
        logoReady = true;
        tryStart();
      },
      undefined,
      () => {
        logoReady = true;
        tryStart();
      },
    );

    const gltfLoader = new GLTFLoader();
    gltfLoader.load(
      dragonHeadUrl,
      (gltf) => {
        if (disposed) return;
        let headGeo: THREE.BufferGeometry | null = null;
        gltf.scene.traverse((obj) => {
          if (!headGeo && (obj as THREE.Mesh).isMesh) {
            headGeo = (obj as THREE.Mesh).geometry;
          }
        });
        if (!headGeo) {
          errorRef.current();
          return;
        }
        disposables.push(headGeo);
        const headMesh = new THREE.Mesh(headGeo, headMat);
        headAnchor.add(headMesh);
        headReady = true;
        tryStart();
      },
      undefined,
      () => {
        if (!disposed) errorRef.current();
      },
    );

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      composer?.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [seekTimeSec]);

  return (
    <div
      data-dragon-loaded={loaded ? 'true' : 'false'}
      className="relative h-full w-full overflow-hidden bg-[#040509]"
    >
      <div ref={hostRef} className="absolute inset-0 h-full w-full" />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 72% 66% at 50% 48%, rgba(4,5,9,0) 44%, rgba(2,2,5,0.72) 100%)',
        }}
      />

      <div
        ref={titleWrapRef}
        className="pointer-events-none absolute inset-x-0 bottom-[16%] z-10 flex flex-col items-center justify-center"
        style={{
          opacity: titleState.opacity,
          transform: `translate3d(0, ${(1 - titleState.opacity) * 14}px, 0)`,
        }}
      >
        <h1
          className="text-[44px] font-extrabold uppercase tracking-[0.22em]"
          style={{
            backgroundImage: `linear-gradient(108deg, #C89B3C 0%, #F0D99B 38%, #FFFDF7 ${Math.round(lerp(18, 92, titleState.sheen))}%, #F0D99B 72%, #B8872C 100%)`,
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            filter: 'drop-shadow(0 8px 18px rgba(0,0,0,0.95))',
          }}
        >
          VIE CLIENT
        </h1>
        <div className="mt-1.5 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.34em] text-[#D4A94E]/85">
          <span className="h-px w-8 bg-[#D4A94E]/50" />
          <span>{t('dragonIntroTagline')}</span>
          <span className="h-px w-8 bg-[#D4A94E]/50" />
        </div>
      </div>
    </div>
  );
}
