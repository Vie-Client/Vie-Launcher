import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import dragonGlbUrl from '../../assets/vie-dragon-3d.glb';
import vieDragonLogo from '../../assets/vie-logo.png';
import { soundEngine } from '../../audio/soundEngine';

interface DragonIntro3DProps {
  seekTimeSec?: number | null;
  onComplete: () => void;
  onWebGlError: () => void;
}

interface ShardItem {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
}

interface WaveUniforms {
  uTime: { value: number };
  uAmp: { value: number };
}

const TOTAL_DURATION = 7.0;
const IMPACT_TIME = 4.15;
const REVEAL_START = 4.95;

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

function easeInCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * x;
}

function seededRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Smooth piecewise bullet-time curve so the shatter reads cinematically:
 * - 0.00..0.14s: fast explosive crack open
 * - 0.14..0.82s: slow-motion 0.24x hang so studio reflections & cast shadows shine
 * - 0.82..1.55s: clean sweeping acceleration off-screen
 */
function bulletTimeMap(dt: number): number {
  if (dt <= 0) return 0;
  if (dt <= 0.14) return dt * 1.45;
  if (dt <= 0.82) return 0.14 * 1.45 + (dt - 0.14) * 0.28;
  const extra = dt - 0.82;
  return 0.14 * 1.45 + 0.68 * 0.28 + extra * 1.55 + extra * extra * 2.2;
}

function attachSpineWaveShader(mat: THREE.MeshPhysicalMaterial, uniforms: WaveUniforms): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uAmp = uniforms.uAmp;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         uniform float uAmp;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         // Keep sculpted head (x > +0.9) crisp, gently flex body/tail
         float tailFactor = smoothstep(0.95, -1.45, transformed.x);
         float wave = sin(transformed.x * 2.1 - uTime * 3.6) * uAmp * tailFactor;
         transformed.z += wave;
         transformed.y += cos(transformed.x * 1.6 - uTime * 2.8) * (uAmp * 0.42) * tailFactor;`,
      );
  };
  mat.customProgramCacheKey = () => `vie-dragon-flex-${mat.uuid}`;
}

function buildCrystallineShards(
  obsidianFaceMat: THREE.MeshPhysicalMaterial,
  fractureEdgeMat: THREE.MeshStandardMaterial,
  disposables: Array<{ dispose: () => void }>,
): ShardItem[] {
  const shards: ShardItem[] = [];
  // 3 concentric irregular Voronoi-style rings (8 + 18 + 30 = 56 angular glass-obsidian shards)
  const rings = [
    { r0: 0.0, r1: 0.46, count: 8 },
    { r0: 0.44, r1: 0.88, count: 18 },
    { r0: 0.86, r1: 1.32, count: 30 },
  ];

  let idx = 0;
  for (const ring of rings) {
    const step = (Math.PI * 2) / ring.count;
    for (let k = 0; k < ring.count; k++) {
      const seed = idx * 23.17 + 7.3;
      const a0 = k * step + (seededRand(seed) - 0.5) * step * 0.24;
      const a1 = (k + 1) * step + (seededRand(seed + 1.3) - 0.5) * step * 0.24;
      const am = (a0 + a1) * 0.5;
      const rIn = Math.max(0.015, ring.r0 + (seededRand(seed + 2.1) - 0.5) * 0.07);
      const rOut = ring.r1 + (seededRand(seed + 3.4) - 0.5) * 0.09;
      const rMid = (rIn + rOut) * 0.5;
      const cx = Math.cos(am) * rMid;
      const cy = Math.sin(am) * rMid;

      const shape = new THREE.Shape();
      if (ring.r0 === 0) {
        shape.moveTo(-cx, -cy);
        shape.lineTo(Math.cos(a0) * rOut - cx, Math.sin(a0) * rOut - cy);
        shape.lineTo(Math.cos(am + 0.04) * (rOut + 0.06) - cx, Math.sin(am + 0.04) * (rOut + 0.06) - cy);
        shape.lineTo(Math.cos(a1) * rOut - cx, Math.sin(a1) * rOut - cy);
        shape.closePath();
      } else {
        shape.moveTo(Math.cos(a0) * rIn - cx, Math.sin(a0) * rIn - cy);
        shape.lineTo(Math.cos(a0 + (a1 - a0) * 0.3) * rOut - cx, Math.sin(a0 + (a1 - a0) * 0.3) * rOut - cy);
        shape.lineTo(Math.cos(a1) * (rOut + (seededRand(seed + 4.9) - 0.5) * 0.08) - cx, Math.sin(a1) * (rOut + (seededRand(seed + 4.9) - 0.5) * 0.08) - cy);
        shape.lineTo(Math.cos(a1) * rIn - cx, Math.sin(a1) * rIn - cy);
        shape.closePath();
      }

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.012,
        bevelSegments: 1,
      });
      geo.center();
      disposables.push(geo);

      const mesh = new THREE.Mesh(geo, [obsidianFaceMat, fractureEdgeMat]);
      const basePos = new THREE.Vector3(cx, cy + 0.12, (seededRand(seed + 5.7) - 0.5) * 0.05);
      const baseRot = new THREE.Euler(0, 0, 0);
      mesh.position.copy(basePos);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const mag = lerp(2.8, 6.2, seededRand(seed + 6.9));
      const vel = new THREE.Vector3(
        Math.cos(am) * mag + (seededRand(seed + 7.8) - 0.5) * 1.1,
        Math.sin(am) * mag + 1.1 + seededRand(seed + 8.6) * 1.4,
        (seededRand(seed + 9.4) - 0.32) * 4.4,
      );
      const spin = new THREE.Vector3(
        (seededRand(seed + 10.2) - 0.5) * 7.2,
        (seededRand(seed + 11.1) - 0.5) * 7.2,
        (seededRand(seed + 12.0) - 0.5) * 7.2,
      );

      shards.push({ mesh, basePos, baseRot, vel, spin });
      idx++;
    }
  }
  return shards;
}

export function DragonIntro3D({ seekTimeSec = null, onComplete, onWebGlError }: DragonIntro3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const revealWrapRef = useRef<HTMLDivElement | null>(null);
  const completeRef = useRef(onComplete);
  const errorRef = useRef(onWebGlError);
  completeRef.current = onComplete;
  errorRef.current = onWebGlError;

  const [loaded, setLoaded] = useState(false);
  const [revealState, setRevealState] = useState<{ opacity: number; scale: number; sheen: number }>({
    opacity: 0,
    scale: 0.94,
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
    renderer.toneMappingExposure = 0.96;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x040407, 1);

    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const disposables: Array<{ dispose: () => void }> = [];
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x040407);
    scene.fog = new THREE.Fog(0x040407, 11, 24);

    // Subtle moody museum reflections via RoomEnvironment (never washes out dark lacquer)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.06);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.32;
    roomEnv.dispose();
    pmrem.dispose();
    disposables.push(envTarget);

    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.1, 60);
    camera.position.set(0, 1.35, 10.6);
    camera.lookAt(0, 0.12, 0);

    // Ultra-selective subtle HDR bloom (threshold 1.42 so ZERO haze on gold/red/floor)
    let composer: EffectComposer | null = null;
    try {
      composer = new EffectComposer(renderer);
      const renderPass = new RenderPass(scene, camera);
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(initW, initH),
        0.16,
        0.22,
        1.42,
      );
      const outputPass = new OutputPass();
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(outputPass);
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

    // Deep matte volcanic basalt studio floor (zero grey glare, pure crisp shadows)
    const floorGeo = new THREE.CircleGeometry(24, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x060609,
      roughness: 0.88,
      metalness: 0.06,
    });
    disposables.push(floorGeo, floorMat);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.95;
    floor.receiveShadow = true;
    scene.add(floor);

    // Moody directional museum lighting rig
    const keySpot = new THREE.SpotLight(0xffe8cc, 46, 30, Math.PI / 4.4, 0.65, 1.35);
    keySpot.position.set(5.2, 8.8, 6.8);
    keySpot.castShadow = true;
    keySpot.shadow.mapSize.set(2048, 2048);
    keySpot.shadow.bias = -0.00035;
    keySpot.shadow.normalBias = 0.025;
    scene.add(keySpot);

    const rimLight = new THREE.DirectionalLight(0xe5b85c, 1.65);
    rimLight.position.set(-7.5, 4.5, -5.5);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0x3a4a68, 0.22);
    fillLight.position.set(0, 3.0, -9.0);
    scene.add(fillLight);

    const impactLight = new THREE.PointLight(0xe89b38, 0, 12, 1.9);
    impactLight.position.set(0, 0.2, 0.8);
    scene.add(impactLight);

    // Deep imperial museum PBR materials (zero salmon/plastic washout)
    const waveUniformsA: WaveUniforms = { uTime: { value: 0 }, uAmp: { value: 0.14 } };
    const waveUniformsB: WaveUniforms = { uTime: { value: 1.57 }, uAmp: { value: 0.14 } };

    const crimsonLacquerMat = new THREE.MeshPhysicalMaterial({
      color: 0x6e080c,
      roughness: 0.30,
      metalness: 0.42,
      clearcoat: 0.58,
      clearcoatRoughness: 0.22,
    });
    attachSpineWaveShader(crimsonLacquerMat, waveUniformsA);

    const antiqueGoldMat = new THREE.MeshPhysicalMaterial({
      color: 0x9c7426,
      roughness: 0.28,
      metalness: 0.90,
      clearcoat: 0.32,
      clearcoatRoughness: 0.24,
    });
    attachSpineWaveShader(antiqueGoldMat, waveUniformsB);

    const obsidianSealMat = new THREE.MeshPhysicalMaterial({
      color: 0x09090d,
      roughness: 0.22,
      metalness: 0.62,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
    });
    const bronzeInlayMat = new THREE.MeshStandardMaterial({
      color: 0xc99c3e,
      roughness: 0.26,
      metalness: 0.92,
      emissive: 0x9c5e12,
      emissiveIntensity: 0.12,
    });
    const fractureEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xdca43f,
      emissive: 0xc27012,
      emissiveIntensity: 0.65,
      roughness: 0.24,
      metalness: 0.80,
    });
    disposables.push(
      crimsonLacquerMat,
      antiqueGoldMat,
      obsidianSealMat,
      bronzeInlayMat,
      fractureEdgeMat,
    );

    // Intact obsidian seal medallion with bronze rings & hairline crack ring
    const sealGroup = new THREE.Group();
    sealGroup.position.set(0, 0.12, 0);
    const discGeo = new THREE.CylinderGeometry(1.26, 1.32, 0.18, 48);
    discGeo.rotateX(Math.PI / 2);
    const disc = new THREE.Mesh(discGeo, obsidianSealMat);
    disc.castShadow = true;
    disc.receiveShadow = true;

    const ringOuterGeo = new THREE.TorusGeometry(1.16, 0.026, 14, 72);
    const ringOuter = new THREE.Mesh(ringOuterGeo, bronzeInlayMat);
    ringOuter.position.z = 0.095;
    const ringBack = new THREE.Mesh(ringOuterGeo, bronzeInlayMat);
    ringBack.position.z = -0.095;

    const ringInnerGeo = new THREE.TorusGeometry(0.68, 0.015, 12, 64);
    const ringInner = new THREE.Mesh(ringInnerGeo, fractureEdgeMat);
    ringInner.position.z = 0.10;

    disposables.push(discGeo, ringOuterGeo, ringInnerGeo);
    sealGroup.add(disc, ringOuter, ringBack, ringInner);
    scene.add(sealGroup);

    // 56 irregular crystalline obsidian shards (bullet-time shatter)
    const shardGroup = new THREE.Group();
    const shards = buildCrystallineShards(obsidianSealMat, fractureEdgeMat, disposables);
    for (const s of shards) shardGroup.add(s.mesh);
    shardGroup.visible = false;
    scene.add(shardGroup);

    // Single thin crisp shockwave ring
    const waveGeo = new THREE.TorusGeometry(1.0, 0.012, 10, 96);
    const waveMat = new THREE.MeshBasicMaterial({
      color: 0xf7d78a,
      transparent: true,
      opacity: 0,
    });
    disposables.push(waveGeo, waveMat);
    const shockwave = new THREE.Mesh(waveGeo, waveMat);
    shockwave.position.set(0, 0.12, 0.12);
    scene.add(shockwave);

    // Fine pinpoint studio dust / golden ember sparks
    const EMBER_COUNT = 96;
    const emberGeo = new THREE.BufferGeometry();
    const emberPos = new Float32Array(EMBER_COUNT * 3);
    const emberSeeds: Array<{ bx: number; by: number; bz: number; vx: number; vy: number; vz: number; speed: number }> = [];
    for (let i = 0; i < EMBER_COUNT; i++) {
      const ang = seededRand(i * 11.7 + 2.3) * Math.PI * 2;
      const rad = 0.6 + seededRand(i * 6.1) * 4.4;
      emberSeeds.push({
        bx: Math.cos(ang) * rad,
        by: (seededRand(i * 7.9) - 0.42) * 2.8,
        bz: (seededRand(i * 5.3) - 0.5) * 3.0,
        vx: Math.cos(ang) * (2.2 + seededRand(i * 13.3) * 3.6),
        vy: Math.sin(ang) * (1.8 + seededRand(i * 15.1) * 3.2) + 0.6,
        vz: (seededRand(i * 17.7) - 0.3) * 3.4,
        speed: 0.25 + seededRand(i * 3.1) * 0.55,
      });
    }
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    const emberMat = new THREE.PointsMaterial({
      color: 0xffd584,
      size: 0.052,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    disposables.push(emberGeo, emberMat);
    const embers = new THREE.Points(emberGeo, emberMat);
    scene.add(embers);

    // Twin sculpted dragon anchors (populated when GLB loads)
    const dragonA = new THREE.Group();
    const dragonB = new THREE.Group();
    scene.add(dragonA);
    scene.add(dragonB);

    const evaluateSceneAt = (tSec: number) => {
      const t = clamp(tSec, 0, TOTAL_DURATION);

      // Gentle cinematic fade-in on lights over first 0.6s
      const introFade = easeOutCubic(clamp(t / 0.65, 0, 1));
      keySpot.intensity = 46 * introFade;
      rimLight.intensity = 1.65 * introFade;
      fillLight.intensity = 0.22 * introFade;

      // Camera sweeps smoothly inward with slight orbiting parallax + crisp impact recoil
      const coilCam = easeInOutCubic(clamp(t / IMPACT_TIME, 0, 1));
      const postCam = easeOutCubic(clamp((t - IMPACT_TIME) / 1.8, 0, 1));
      let camX = Math.sin(t * 0.42) * lerp(0.85, 0.22, coilCam);
      let camY = lerp(1.55, 0.78, coilCam) + postCam * 0.14;
      let camZ = t < IMPACT_TIME ? lerp(10.6, 8.75, coilCam) : lerp(8.75, 9.15, postCam);
      if (t >= IMPACT_TIME && t < IMPACT_TIME + 0.18) {
        const shakeEnv = 1 - (t - IMPACT_TIME) / 0.18;
        camX += Math.sin(t * 138) * 0.11 * shakeEnv;
        camY += Math.cos(t * 162) * 0.08 * shakeEnv;
      }
      camera.position.set(camX, camY, camZ);
      camera.lookAt(0, 0.14, 0);

      // Spine wave uniforms
      waveUniformsA.uTime.value = t;
      waveUniformsB.uTime.value = t + 1.57;
      waveUniformsA.uAmp.value = lerp(0.11, 0.16, coilCam);
      waveUniformsB.uAmp.value = lerp(0.11, 0.16, coilCam);

      // Majestic circular orbit -> lunging convergence -> unobstructed shatter parting
      const placeDragon = (grp: THREE.Group, phase: number) => {
        const postT = clamp((t - IMPACT_TIME) / 0.62, 0, 1);
        const scale = t < IMPACT_TIME ? lerp(0.84, 0.96, coilCam) : Math.max(0.001, 0.96 * (1 - easeInCubic(postT)));
        grp.visible = scale > 0.015;
        if (!grp.visible) return;

        let radius = 4.2;
        let omega = 0.95;
        if (t <= 3.35) {
          radius = lerp(4.2, 2.35, easeInOutCubic(t / 3.35));
        } else if (t <= IMPACT_TIME) {
          const tight = (t - 3.35) / (IMPACT_TIME - 3.35);
          radius = lerp(2.35, 1.35, easeInCubic(tight));
          omega = lerp(0.95, 1.28, tight);
        } else {
          // Part cleanly outward left & right so shattered obsidian ring is unobstructed center-frame
          radius = 1.95 + easeOutCubic(postT) * 6.8;
          omega = 1.28;
        }

        // Offset initial angle so both sculpted dragons frame the seal symmetrically side-by-side
        const theta = phase + 0.25 + (t - 0.55) * omega;
        const x = Math.cos(theta) * radius;
        const z = Math.sin(theta) * radius * 0.46;
        const y = Math.sin(theta * 2.0 + phase) * lerp(0.24, 0.08, coilCam) + 0.14;

        // Orient strictly inward/head-first toward the seal convergence
        const yaw = Math.atan2(-z, -x);
        const bank = lerp(0.08, 0.22, clamp((t - 2.6) / 1.5, 0, 1));

        grp.position.set(x, y, z);
        grp.rotation.set(0, yaw, bank * (x >= 0 ? -0.22 : 0.22));
        grp.scale.setScalar(scale);
      };
      placeDragon(dragonA, 0);
      placeDragon(dragonB, Math.PI);

      // Seal vs bullet-time crystalline obsidian shatter
      if (t < IMPACT_TIME) {
        sealGroup.visible = true;
        shardGroup.visible = false;
        const tight = clamp((t - 3.25) / (IMPACT_TIME - 3.25), 0, 1);
        const tremble = tight > 0 ? Math.sin(t * 78) * 0.022 * tight : 0;
        sealGroup.position.set(tremble, 0.12, 0);
        sealGroup.rotation.set(0.06, Math.sin(t * 0.75) * 0.18, t * 0.12);
        sealGroup.scale.setScalar(lerp(0.94, 1.02, introFade));
        bronzeInlayMat.emissiveIntensity = lerp(0.08, 0.58, tight);
        fractureEdgeMat.emissiveIntensity = lerp(0.18, 1.35, tight);
        impactLight.intensity = lerp(0, 1.8, tight);
        waveMat.opacity = 0;
      } else {
        sealGroup.visible = false;
        const rawDt = t - IMPACT_TIME;
        shardGroup.visible = rawDt < 1.52;
        const bt = bulletTimeMap(rawDt);

        fractureEdgeMat.emissiveIntensity = lerp(1.05, 0.22, clamp(rawDt / 1.15, 0, 1));
        impactLight.intensity = 4.2 * Math.exp(-rawDt * 4.2);

        if (shardGroup.visible) {
          for (const s of shards) {
            const x = s.basePos.x + s.vel.x * bt;
            const y = s.basePos.y + s.vel.y * bt - 0.5 * 3.6 * bt * bt;
            const z = s.basePos.z + s.vel.z * bt;
            s.mesh.position.set(x, y, z);
            s.mesh.rotation.set(
              s.baseRot.x + s.spin.x * bt,
              s.baseRot.y + s.spin.y * bt,
              s.baseRot.z + s.spin.z * bt,
            );
            const fadeScale = rawDt > 0.92 ? Math.max(0.001, 1 - (rawDt - 0.92) / 0.58) : 1;
            s.mesh.scale.setScalar(fadeScale);
          }
        }

        const waveT = clamp(rawDt / 0.56, 0, 1);
        shockwave.scale.setScalar(lerp(0.65, 5.2, easeOutCubic(waveT)));
        waveMat.opacity = (1 - waveT) * 0.54;
      }

      // Pinpoint golden sparks
      const attr = emberGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < EMBER_COUNT; i++) {
        const e = emberSeeds[i];
        if (t < IMPACT_TIME) {
          const a = t * e.speed * 0.65;
          attr.setXYZ(
            i,
            e.bx * Math.cos(a) - e.bz * Math.sin(a) * 0.35,
            e.by + Math.sin(t * 1.4 + i) * 0.18,
            e.bz,
          );
        } else {
          const bt = bulletTimeMap(t - IMPACT_TIME);
          attr.setXYZ(i, e.vx * bt, 0.12 + e.vy * bt - 0.85 * bt * bt, e.vz * bt);
        }
      }
      attr.needsUpdate = true;
      emberMat.opacity = t < IMPACT_TIME ? 0.45 * introFade : clamp(0.88 - (t - IMPACT_TIME) * 0.46, 0.08, 0.88);

      // Sharp VIE CLIENT reveal (lasts a generous ~2.05s hold)
      const revRaw = clamp((t - REVEAL_START) / 0.72, 0, 1);
      const rev = easeOutCubic(revRaw);
      const sheen = clamp((t - (REVEAL_START + 0.35)) / 1.15, 0, 1);
      if (revealWrapRef.current) {
        revealWrapRef.current.style.opacity = rev.toFixed(3);
        revealWrapRef.current.style.transform = `translate3d(0, ${(1 - rev) * 16}px, 0) scale(${lerp(0.94, 1.0, rev).toFixed(3)})`;
      }
      setRevealState((prev) =>
        Math.abs(prev.opacity - rev) > 0.015 || Math.abs(prev.sheen - sheen) > 0.02
          ? { opacity: rev, scale: lerp(0.94, 1.0, rev), sheen }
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

    const loader = new GLTFLoader();
    loader.load(
      dragonGlbUrl,
      (gltf) => {
        if (disposed) return;
        let dragonGeo: THREE.BufferGeometry | null = null;
        gltf.scene.traverse((obj) => {
          if (!dragonGeo && (obj as THREE.Mesh).isMesh) {
            dragonGeo = (obj as THREE.Mesh).geometry;
          }
        });
        if (!dragonGeo) {
          errorRef.current();
          return;
        }
        disposables.push(dragonGeo);

        const meshA = new THREE.Mesh(dragonGeo, crimsonLacquerMat);
        meshA.castShadow = true;
        meshA.receiveShadow = true;
        dragonA.add(meshA);

        const meshB = new THREE.Mesh(dragonGeo, antiqueGoldMat);
        meshB.castShadow = true;
        meshB.receiveShadow = true;
        dragonB.add(meshB);

        setLoaded(true);

        // Deterministic seek capture mode
        if (seekTimeSec !== null && seekTimeSec !== undefined) {
          evaluateSceneAt(seekTimeSec);
          return;
        }

        // Wait 2 painted frames before starting clock so Electron never drops early frames
        let warmup = 0;
        let startMs = 0;
        let firedCoil = false;
        let firedImpact = false;
        let firedReveal = false;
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

          if (!firedCoil && elapsed >= 0.12) {
            firedCoil = true;
            soundEngine.playDragonIntroPhase('coil');
          }
          if (!firedImpact && elapsed >= IMPACT_TIME) {
            firedImpact = true;
            soundEngine.playDragonIntroPhase('impact');
          }
          if (!firedReveal && elapsed >= REVEAL_START + 0.12) {
            firedReveal = true;
            soundEngine.playDragonIntroPhase('reveal');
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
      ref={containerRef}
      data-dragon-loaded={loaded ? 'true' : 'false'}
      className="relative h-full w-full overflow-hidden bg-[#050508]"
    >
      <div ref={hostRef} className="absolute inset-0 h-full w-full" />

      {/* Subtle vignette framing without muddy glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 64% at 50% 48%, rgba(5,5,8,0) 44%, rgba(3,3,5,0.74) 100%)',
        }}
      />

      {/* Razor-sharp VIE CLIENT reveal post-shatter */}
      <div
        ref={revealWrapRef}
        className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center"
        style={{
          opacity: revealState.opacity,
          transform: `translate3d(0, ${(1 - revealState.opacity) * 16}px, 0) scale(${revealState.scale})`,
        }}
      >
        <img
          src={vieDragonLogo}
          alt="Vie Client"
          className="h-28 w-28 object-contain"
          style={{
            filter:
              'drop-shadow(0 18px 28px rgba(0,0,0,0.9)) drop-shadow(0 0 12px rgba(212,169,78,0.26))',
          }}
        />
        <div className="relative mt-4 px-3 py-1">
          <h1
            className="text-[44px] font-extrabold uppercase tracking-[0.22em]"
            style={{
              backgroundImage: `linear-gradient(108deg, #C89B3C 0%, #F0D99B 38%, #FFFDF7 ${Math.round(lerp(18, 92, revealState.sheen))}%, #F0D99B 72%, #B8872C 100%)`,
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              filter: 'drop-shadow(0 8px 18px rgba(0,0,0,0.95))',
            }}
          >
            VIE CLIENT
          </h1>
        </div>
        <div className="mt-2 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.34em] text-[#D4A94E]/85">
          <span className="h-px w-8 bg-[#D4A94E]/50" />
          <span>Native Performance · Vietnam</span>
          <span className="h-px w-8 bg-[#D4A94E]/50" />
        </div>
      </div>
    </div>
  );
}
