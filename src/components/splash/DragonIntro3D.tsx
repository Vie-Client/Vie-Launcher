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

interface WaveUniforms {
  uTime: { value: number };
  uAmp: { value: number };
}

const TOTAL_DURATION = 8.8;
const ASCEND_END = 5.0;
const STOP_END = 6.1;
const TOP_Y = 16.0;
const LOGO_Y = TOP_Y + 0.55;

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
         // Keep sculpted head (x > +0.9) crisp, undulate torso/tail smoothly
         float tailFactor = smoothstep(0.95, -1.45, transformed.x);
         float wave = sin(transformed.x * 2.2 - uTime * 4.0) * uAmp * tailFactor;
         transformed.z += wave;
         transformed.y += cos(transformed.x * 1.65 - uTime * 3.1) * (uAmp * 0.44) * tailFactor;`,
      );
  };
  mat.customProgramCacheKey = () => `vie-single-dragon-flex-${mat.uuid}`;
}

export function DragonIntro3D({ seekTimeSec = null, onComplete, onWebGlError }: DragonIntro3DProps) {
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
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x040509, 1);

    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const disposables: Array<{ dispose: () => void }> = [];
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x040509);
    scene.fog = new THREE.Fog(0x040509, 14, 34);

    // Subtle museum studio reflections so lacquer scales gleam sharply against night sky
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.06);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.36;
    roomEnv.dispose();
    pmrem.dispose();
    disposables.push(envTarget);

    const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 80);

    // Ultra-selective HDR bloom (zero haze/AI slop)
    let composer: EffectComposer | null = null;
    try {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.15, 0.22, 1.42));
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

    // Sky lighting rig that climbs with the dragon
    const keyLight = new THREE.DirectionalLight(0xffe9ce, 2.55);
    const rimLight = new THREE.DirectionalLight(0xe5b85c, 2.15);
    const underFill = new THREE.DirectionalLight(0x2d3f60, 0.55);
    scene.add(keyLight, rimLight, underFill);

    // Starfield / pinpoint golden atmospheric dust spanning full sky column (y = -4 .. 28)
    const STAR_COUNT = 160;
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(STAR_COUNT * 3);
    const starSeeds: Array<{ x: number; y: number; z: number; drift: number }> = [];
    for (let i = 0; i < STAR_COUNT; i++) {
      const x = (seededRand(i * 11.3 + 1.1) - 0.5) * 24;
      const y = -3 + seededRand(i * 7.7 + 2.3) * 30;
      const z = -10 + seededRand(i * 5.9 + 3.7) * 14;
      starSeeds.push({ x, y, z, drift: 0.4 + seededRand(i * 3.1) * 0.9 });
      starPos[i * 3 + 0] = x;
      starPos[i * 3 + 1] = y;
      starPos[i * 3 + 2] = z;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xf7d894,
      size: 0.055,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    disposables.push(starGeo, starMat);
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Subtle vertical wind/ember speed-streaks rushing downward during the 5s climb
    const STREAK_COUNT = 42;
    const streakPositions = new Float32Array(STREAK_COUNT * 2 * 3);
    const streakSeeds: Array<{ x: number; z: number; y0: number; len: number; spd: number }> = [];
    for (let i = 0; i < STREAK_COUNT; i++) {
      const ang = seededRand(i * 19.3) * Math.PI * 2;
      const rad = 2.6 + seededRand(i * 13.7) * 5.5;
      streakSeeds.push({
        x: Math.cos(ang) * rad,
        z: Math.sin(ang) * rad * 0.7 - 1.2,
        y0: seededRand(i * 9.1) * 18,
        len: 0.45 + seededRand(i * 6.3) * 1.15,
        spd: 0.8 + seededRand(i * 4.7) * 0.8,
      });
    }
    const streakGeo = new THREE.BufferGeometry();
    streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPositions, 3));
    const streakMat = new THREE.LineBasicMaterial({
      color: 0xe6be68,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    disposables.push(streakGeo, streakMat);
    const streaks = new THREE.LineSegments(streakGeo, streakMat);
    scene.add(streaks);

    // Single Imperial Crimson-Gold Sculpted Dragon Material
    const waveUniforms: WaveUniforms = { uTime: { value: 0 }, uAmp: { value: 0.14 } };
    const crimsonDragonMat = new THREE.MeshPhysicalMaterial({
      color: 0x7c0b10,
      roughness: 0.27,
      metalness: 0.44,
      clearcoat: 0.62,
      clearcoatRoughness: 0.20,
    });
    attachSpineWaveShader(crimsonDragonMat, waveUniforms);
    disposables.push(crimsonDragonMat);

    // Subtle thin golden orbit ring halo behind the 3D VIE logo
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
    disposables.push(haloGeo, haloMat);
    logoGroup.add(haloRing);

    // Real 3D logo plane so the dragon physically flies IN FRONT (z>0) and BEHIND (z<0) it!
    const logoGeo = new THREE.PlaneGeometry(2.15, 2.15);
    const logoMat = new THREE.MeshBasicMaterial({
      transparent: true,
      alphaTest: 0.12,
      opacity: 0,
      depthWrite: true,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const logoMesh = new THREE.Mesh(logoGeo, logoMat);
    disposables.push(logoGeo, logoMat);
    logoGroup.add(logoMesh);
    logoGroup.visible = false;
    scene.add(logoGroup);

    // Dragon root
    const dragonRoot = new THREE.Group();
    scene.add(dragonRoot);

    // Precompute smooth Act 1 ascent endpoint so Act 2 connects seamlessly
    const ascendPos = (t: number, out: THREE.Vector3) => {
      const p = clamp(t / ASCEND_END, 0, 1);
      const theta = 0.4 + 2.4 * p + 8.6 * p * p; // steady accelerating spiral
      const radius = lerp(3.15, 2.15, p);
      const y = TOP_Y * (0.36 * p + 0.64 * p * p);
      out.set(Math.cos(theta) * radius, y, Math.sin(theta) * radius * 0.72);
    };

    const endAscendPos = new THREE.Vector3();
    ascendPos(ASCEND_END, endAscendPos);
    // Poised hover spot front-left facing directly at the VIE CLIENT logo at (0, LOGO_Y, 0)
    const stopPos = new THREE.Vector3(-2.55, LOGO_Y - 0.1, 1.35);
    // Orbit starting angle matching stopPos smoothly on X/Z ellipse (rx=2.55, rz=1.85)
    const orbitStartAngle = Math.atan2(stopPos.z / 1.85, stopPos.x / 2.55);

    const sampleDragonState = (t: number, outPos: THREE.Vector3, outLook: THREE.Vector3): { amp: number; speedFactor: number } => {
      if (t <= ASCEND_END) {
        // Act 1: 1 dragon spiraling upward faster & faster into the sky
        const p = t / ASCEND_END;
        ascendPos(t, outPos);
        ascendPos(Math.min(ASCEND_END, t + 0.04), outLook);
        return { amp: lerp(0.11, 0.24, p), speedFactor: lerp(0.85, 2.35, p) };
      }

      if (t <= STOP_END) {
        // Act 2: Dramatic brake & poised mid-air hover facing VIE CLIENT
        const s = (t - ASCEND_END) / (STOP_END - ASCEND_END);
        const e = easeOutCubic(clamp(s / 0.48, 0, 1));
        outPos.lerpVectors(endAscendPos, stopPos, e);
        outPos.y += Math.sin(s * Math.PI * 2) * 0.06; // subtle hover breathing
        // Aim head smoothly toward center VIE CLIENT logo
        outLook.set(0, LOGO_Y, 0);
        return { amp: lerp(0.16, 0.065, e), speedFactor: lerp(1.2, 0.48, e) };
      }

      // Act 3: Coiling gracefully right around the 3D VIE CLIENT logo (true front & back!)
      const o = (t - STOP_END) / (TOTAL_DURATION - STOP_END);
      const easeStart = easeInOutCubic(clamp(o / 0.24, 0, 1));
      const angleDelta = lerp(0, Math.PI * 2.55, o * 0.88 + easeStart * 0.12);
      const theta = orbitStartAngle - angleDelta;
      const rx = lerp(2.55, 2.32, clamp(o * 1.4, 0, 1));
      const rz = lerp(1.85, 1.72, clamp(o * 1.4, 0, 1));
      outPos.set(Math.cos(theta) * rx, LOGO_Y + Math.sin(theta * 2.0) * 0.22 - 0.05, Math.sin(theta) * rz);

      const thetaNext = theta - 0.06;
      outLook.set(
        Math.cos(thetaNext) * rx,
        LOGO_Y + Math.sin(thetaNext * 2.0) * 0.22 - 0.05,
        Math.sin(thetaNext) * rz,
      );
      return { amp: 0.16, speedFactor: 1.45 };
    };

    const tmpPos = new THREE.Vector3();
    const tmpLook = new THREE.Vector3();
    const tmpDir = new THREE.Vector3();

    const evaluateSceneAt = (tSec: number) => {
      const t = clamp(tSec, 0, TOTAL_DURATION);

      // Update dragon pose & orientation
      const { amp, speedFactor } = sampleDragonState(t, tmpPos, tmpLook);
      dragonRoot.position.copy(tmpPos);
      tmpDir.subVectors(tmpLook, tmpPos);
      if (tmpDir.lengthSq() > 1e-6) {
        tmpDir.normalize();
        const yaw = Math.atan2(-tmpDir.z, tmpDir.x);
        const pitch = Math.asin(clamp(tmpDir.y, -0.58, 0.58)) * 0.72;
        const bank = t <= ASCEND_END ? 0.16 : t <= STOP_END ? 0.03 : 0.14;
        dragonRoot.rotation.order = 'YXZ';
        dragonRoot.rotation.set(0, yaw, pitch + bank * (tmpPos.z >= 0 ? 0.25 : -0.25));
      }
      const scale = t <= ASCEND_END ? lerp(0.86, 0.94, t / ASCEND_END) : t <= STOP_END ? 0.92 : 0.84;
      dragonRoot.scale.setScalar(scale);

      waveUniforms.uTime.value = t * (0.65 + speedFactor * 0.55);
      waveUniforms.uAmp.value = amp;

      // Camera tracks skyward ascent smoothly, then settles cleanly framing Logo + Orbiting Dragon
      const camTargetY = t <= ASCEND_END ? tmpPos.y + 0.35 : LOGO_Y - 0.15;
      const camDist = t <= ASCEND_END ? lerp(8.4, 7.6, t / ASCEND_END) : lerp(7.6, 8.35, easeOutCubic(clamp((t - ASCEND_END) / 1.2, 0, 1)));
      const camX = t <= ASCEND_END ? Math.sin(t * 0.6) * 0.55 : lerp(Math.sin(ASCEND_END * 0.6) * 0.55, 0, easeOutCubic(clamp((t - ASCEND_END) / 0.8, 0, 1)));
      camera.position.set(camX, camTargetY - (t <= ASCEND_END ? 0.85 : 0.0), camDist);
      camera.lookAt(0, camTargetY, 0);

      // Lights follow dragon altitude cleanly
      keyLight.position.set(5.5, camTargetY + 8.5, 7.0);
      rimLight.position.set(-7.5, camTargetY + 3.8, -5.2);
      underFill.position.set(0, camTargetY - 4.5, 3.5);

      // Vertical speed streaks rush downward faster during Act 1
      const streakAttr = streakGeo.attributes.position as THREE.BufferAttribute;
      if (t < STOP_END) {
        const p = clamp(t / ASCEND_END, 0, 1);
        const speedIntensity = t <= ASCEND_END ? p : Math.max(0, 1 - (t - ASCEND_END) / 0.65);
        streakMat.opacity = lerp(0.08, 0.52, speedIntensity);
        const fallOffset = t * (2.5 + p * 12.0);
        for (let i = 0; i < STREAK_COUNT; i++) {
          const s = streakSeeds[i];
          const ySpan = 16;
          const relY = ((s.y0 - fallOffset * s.spd) % ySpan + ySpan) % ySpan - ySpan * 0.5;
          const y = camTargetY + relY;
          const l = s.len * (0.65 + speedIntensity * 1.45);
          streakAttr.setXYZ(i * 2 + 0, s.x, y, s.z);
          streakAttr.setXYZ(i * 2 + 1, s.x, y + l, s.z);
        }
        streakAttr.needsUpdate = true;
        streaks.visible = true;
      } else {
        streaks.visible = false;
      }

      // 3D VIE logo & title materialize crisply as dragon reaches the sky apex (t = 4.90..5.55s)
      const revealRaw = clamp((t - 4.88) / 0.65, 0, 1);
      const rev = easeOutCubic(revealRaw);
      logoGroup.visible = rev > 0.01;
      logoMat.opacity = rev;
      haloMat.opacity = rev * 0.34;
      logoGroup.scale.setScalar(lerp(0.88, 1.0, rev));

      // HTML wordmark directly below 3D logo
      const sheen = clamp((t - 5.35) / 1.45, 0, 1);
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
    let dragonReady = false;
    let logoReady = false;

    const tryStart = () => {
      if (disposed || !dragonReady || !logoReady) return;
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
        const dragonMesh = new THREE.Mesh(dragonGeo, crimsonDragonMat);
        dragonRoot.add(dragonMesh);
        dragonReady = true;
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

      {/* Subtle night-sky radial vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 72% 66% at 50% 48%, rgba(4,5,9,0) 44%, rgba(2,2,5,0.72) 100%)',
        }}
      />

      {/* Razor-sharp VIE CLIENT wordmark placed cleanly under the 3D logo plane */}
      <div
        ref={titleWrapRef}
        className="pointer-events-none absolute inset-x-0 bottom-[18%] z-10 flex flex-col items-center justify-center"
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
          <span>Native Performance · Vietnam</span>
          <span className="h-px w-8 bg-[#D4A94E]/50" />
        </div>
      </div>
    </div>
  );
}
