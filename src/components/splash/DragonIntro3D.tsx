import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import vieDragonLogo from '../../assets/vie-logo.png';
import { soundEngine } from '../../audio/soundEngine';

interface DragonIntro3DProps {
  seekTimeSec?: number | null;
  onComplete: () => void;
  onWebGlError: () => void;
}

interface DragonSegment {
  group: THREE.Group;
  body: THREE.Mesh;
  crest: THREE.Mesh;
  belly: THREE.Mesh;
}

interface DragonRig {
  root: THREE.Group;
  head: THREE.Group;
  segments: DragonSegment[];
  phaseOffset: number;
}

interface ShardItem {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
}

const TOTAL_DURATION = 4.05;
const IMPACT_TIME = 2.28;
const REVEAL_START = 2.52;
const SEG_COUNT = 38;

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

function easeInOutQuad(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function easeInCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * x;
}

function seededRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function buildDragonHead(
  crimsonMat: THREE.MeshStandardMaterial,
  goldMat: THREE.MeshStandardMaterial,
  eyeMat: THREE.MeshBasicMaterial,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const head = new THREE.Group();

  // Cranium
  const craniumGeo = new THREE.BoxGeometry(0.38, 0.28, 0.48);
  disposables.push(craniumGeo);
  const cranium = new THREE.Mesh(craniumGeo, crimsonMat);
  cranium.castShadow = true;
  cranium.receiveShadow = true;
  head.add(cranium);

  // Tapered elongated Vietnamese dragon snout
  const snoutGeo = new THREE.BoxGeometry(0.28, 0.17, 0.46);
  disposables.push(snoutGeo);
  const snout = new THREE.Mesh(snoutGeo, crimsonMat);
  snout.position.set(0, -0.02, 0.42);
  snout.castShadow = true;
  snout.receiveShadow = true;
  head.add(snout);

  // Upturned snout bridge (classic Dong Son / Ly dynasty motif)
  const noseGeo = new THREE.ConeGeometry(0.11, 0.24, 5);
  disposables.push(noseGeo);
  const nose = new THREE.Mesh(noseGeo, goldMat);
  nose.position.set(0, 0.08, 0.62);
  nose.rotation.x = -0.35;
  nose.castShadow = true;
  head.add(nose);

  // Lower jaw
  const jawGeo = new THREE.BoxGeometry(0.24, 0.085, 0.42);
  disposables.push(jawGeo);
  const jaw = new THREE.Mesh(jawGeo, goldMat);
  jaw.position.set(0, -0.14, 0.34);
  jaw.rotation.x = 0.12;
  jaw.castShadow = true;
  head.add(jaw);

  // Brow ridges
  const browGeo = new THREE.BoxGeometry(0.12, 0.065, 0.26);
  disposables.push(browGeo);
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(browGeo, goldMat);
    brow.position.set(side * 0.16, 0.12, 0.16);
    brow.rotation.set(0.18, side * 0.2, side * -0.25);
    brow.castShadow = true;
    head.add(brow);
  }

  // Twin swept golden antlers/horns
  const hornBaseGeo = new THREE.ConeGeometry(0.055, 0.56, 6);
  const hornTipGeo = new THREE.ConeGeometry(0.032, 0.34, 6);
  disposables.push(hornBaseGeo, hornTipGeo);
  for (const side of [-1, 1]) {
    const hGroup = new THREE.Group();
    hGroup.position.set(side * 0.15, 0.14, -0.06);
    hGroup.rotation.set(-0.98, side * 0.32, side * -0.35);

    const hBase = new THREE.Mesh(hornBaseGeo, goldMat);
    hBase.position.y = 0.24;
    hBase.castShadow = true;
    hGroup.add(hBase);

    const hTip = new THREE.Mesh(hornTipGeo, goldMat);
    hTip.position.set(side * 0.05, 0.54, 0.06);
    hTip.rotation.set(0.32, 0, side * -0.24);
    hTip.castShadow = true;
    hGroup.add(hTip);

    head.add(hGroup);
  }

  // Mane crest fins behind head
  const maneGeo = new THREE.ConeGeometry(0.075, 0.38, 4);
  disposables.push(maneGeo);
  for (let i = 0; i < 4; i++) {
    const mane = new THREE.Mesh(maneGeo, i % 2 === 0 ? goldMat : crimsonMat);
    const angle = (i - 1.5) * 0.36;
    mane.position.set(Math.sin(angle) * 0.18, 0.17, -0.22);
    mane.rotation.set(-1.18, angle * 0.45, -angle * 0.55);
    mane.castShadow = true;
    head.add(mane);
  }

  // Flowing golden whiskers (CatmullRomCurve3 tubes)
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.13, -0.03, 0.56),
      new THREE.Vector3(side * 0.36, -0.06, 0.48),
      new THREE.Vector3(side * 0.54, -0.18, 0.18),
      new THREE.Vector3(side * 0.62, -0.05, -0.28),
    ]);
    const wGeo = new THREE.TubeGeometry(curve, 14, 0.014, 6, false);
    disposables.push(wGeo);
    const whisker = new THREE.Mesh(wGeo, goldMat);
    head.add(whisker);
  }

  // Tiny pinpoint emissive amber eyes (ONLY pinpoint glow on head)
  const eyeGeo = new THREE.SphereGeometry(0.048, 10, 10);
  disposables.push(eyeGeo);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * 0.175, 0.055, 0.24);
    head.add(eye);
  }

  return head;
}

function createDragonRig(
  phaseOffset: number,
  crimsonMat: THREE.MeshStandardMaterial,
  goldMat: THREE.MeshStandardMaterial,
  bellyMat: THREE.MeshStandardMaterial,
  eyeMat: THREE.MeshBasicMaterial,
  disposables: Array<{ dispose: () => void }>,
): DragonRig {
  const root = new THREE.Group();
  const segments: DragonSegment[] = [];

  const bodyGeo = new THREE.CylinderGeometry(0.22, 0.25, 1.0, 12, 1);
  bodyGeo.rotateX(Math.PI / 2);
  const jointGeo = new THREE.SphereGeometry(0.23, 10, 8);
  const crestGeo = new THREE.ConeGeometry(0.06, 0.34, 5);
  const bellyGeo = new THREE.BoxGeometry(0.26, 0.09, 1.0);
  disposables.push(bodyGeo, jointGeo, crestGeo, bellyGeo);

  const head = buildDragonHead(crimsonMat, goldMat, eyeMat, disposables);
  root.add(head);

  for (let i = 0; i < SEG_COUNT; i++) {
    const u = i / (SEG_COUNT - 1);
    const taper = i === SEG_COUNT - 1 ? 0.22 : lerp(1.08, 0.26, Math.pow(u, 0.85));
    const segGroup = new THREE.Group();

    const body = new THREE.Mesh(bodyGeo, i % 6 === 5 ? goldMat : crimsonMat);
    body.scale.set(taper * 1.05, taper * 0.94, 0.42);
    body.castShadow = true;
    body.receiveShadow = true;
    segGroup.add(body);

    const joint = new THREE.Mesh(jointGeo, i % 6 === 5 ? goldMat : crimsonMat);
    joint.scale.set(taper * 1.02, taper * 0.92, taper * 1.02);
    joint.castShadow = true;
    segGroup.add(joint);

    const crest = new THREE.Mesh(crestGeo, goldMat);
    const crestScale = lerp(1.15, 0.44, u) * (i % 2 === 0 ? 1.15 : 0.82);
    crest.scale.setScalar(crestScale);
    crest.position.set(0, 0.22 * taper + 0.08 * crestScale, -0.02);
    crest.rotation.x = -0.62;
    crest.castShadow = true;
    segGroup.add(crest);

    const belly = new THREE.Mesh(bellyGeo, bellyMat);
    belly.scale.set(taper, taper, 0.38);
    belly.position.set(0, -0.17 * taper, 0);
    segGroup.add(belly);

    root.add(segGroup);
    segments.push({ group: segGroup, body, crest, belly });
  }

  return { root, head, segments, phaseOffset };
}

function buildVoronoiShards(
  obsidianMat: THREE.MeshStandardMaterial,
  fractureGoldMat: THREE.MeshStandardMaterial,
  disposables: Array<{ dispose: () => void }>,
): ShardItem[] {
  const shards: ShardItem[] = [];
  // 3 concentric rings summing to 44 crisp angular shards (6 + 14 + 24 = 44)
  const rings = [
    { r0: 0.0, r1: 0.42, count: 6 },
    { r0: 0.40, r1: 0.84, count: 14 },
    { r0: 0.82, r1: 1.24, count: 24 },
  ];

  let idx = 0;
  for (const ring of rings) {
    const step = (Math.PI * 2) / ring.count;
    for (let k = 0; k < ring.count; k++) {
      const seed = idx * 17.31 + 3.7;
      const a0 = k * step + (seededRand(seed) - 0.5) * step * 0.14;
      const a1 = (k + 1) * step + (seededRand(seed + 1.1) - 0.5) * step * 0.14;
      const am = (a0 + a1) * 0.5;
      const rMid = (ring.r0 + ring.r1) * 0.5;
      const cx = Math.cos(am) * rMid;
      const cy = Math.sin(am) * rMid;

      const rIn = Math.max(0.02, ring.r0 + (seededRand(seed + 2.3) - 0.5) * 0.04);
      const rOut = ring.r1 + (seededRand(seed + 3.7) - 0.5) * 0.05;

      const shape = new THREE.Shape();
      if (ring.r0 === 0) {
        shape.moveTo(0 - cx, 0 - cy);
        shape.lineTo(Math.cos(a0) * rOut - cx, Math.sin(a0) * rOut - cy);
        shape.lineTo(Math.cos(am) * (rOut + 0.04) - cx, Math.sin(am) * (rOut + 0.04) - cy);
        shape.lineTo(Math.cos(a1) * rOut - cx, Math.sin(a1) * rOut - cy);
        shape.closePath();
      } else {
        shape.moveTo(Math.cos(a0) * rIn - cx, Math.sin(a0) * rIn - cy);
        shape.lineTo(Math.cos(a0) * rOut - cx, Math.sin(a0) * rOut - cy);
        shape.lineTo(Math.cos(a1) * rOut - cx, Math.sin(a1) * rOut - cy);
        shape.lineTo(Math.cos(a1) * rIn - cx, Math.sin(a1) * rIn - cy);
        shape.closePath();
      }

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.022,
        bevelSize: 0.018,
        bevelSegments: 1,
      });
      geo.center();
      disposables.push(geo);

      // Group 0 = front/back obsidian faces, Group 1 = molten gold fractured edges
      const mesh = new THREE.Mesh(geo, [obsidianMat, fractureGoldMat]);
      const basePos = new THREE.Vector3(cx, cy + 0.15, (seededRand(seed + 5.1) - 0.5) * 0.06);
      const baseRot = new THREE.Euler(0, 0, 0);
      mesh.position.copy(basePos);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const burstMag = lerp(3.4, 7.6, seededRand(seed + 7.2));
      const dirX = Math.cos(am);
      const dirY = Math.sin(am);
      const vel = new THREE.Vector3(
        dirX * burstMag + (seededRand(seed + 8.3) - 0.5) * 1.6,
        dirY * burstMag + 1.8 + seededRand(seed + 9.4) * 1.9,
        (seededRand(seed + 10.5) - 0.35) * 5.2,
      );
      const spin = new THREE.Vector3(
        (seededRand(seed + 11.6) - 0.5) * 9.5,
        (seededRand(seed + 12.7) - 0.5) * 9.5,
        (seededRand(seed + 13.8) - 0.5) * 9.5,
      );

      shards.push({ mesh, basePos, baseRot, vel, spin });
      idx++;
    }
  }
  return shards;
}

export function DragonIntro3D({ seekTimeSec = null, onComplete, onWebGlError }: DragonIntro3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const revealWrapRef = useRef<HTMLDivElement | null>(null);
  const completeRef = useRef(onComplete);
  const errorRef = useRef(onWebGlError);
  completeRef.current = onComplete;
  errorRef.current = onWebGlError;

  const [revealState, setRevealState] = useState<{ opacity: number; scale: number; sheen: number }>({
    opacity: 0,
    scale: 0.92,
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
    renderer.toneMappingExposure = 1.14;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x060609, 1);

    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const disposables: Array<{ dispose: () => void }> = [];
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060609);
    scene.fog = new THREE.Fog(0x060609, 12, 26);

    const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 60);
    camera.position.set(0, 0.72, 9.8);
    camera.lookAt(0, 0.15, 0);

    // Grounded dark obsidian studio floor receiving crisp cast shadows
    const floorGeo = new THREE.CircleGeometry(14, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b0b10,
      roughness: 0.72,
      metalness: 0.18,
    });
    disposables.push(floorGeo, floorMat);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.15;
    floor.receiveShadow = true;
    scene.add(floor);

    // Lighting — directional PBR studio setup (no washed-out neon)
    scene.add(new THREE.AmbientLight(0x2d252e, 0.62));

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.75);
    keyLight.position.set(5.5, 9.0, 6.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -6;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe5bc63, 1.85);
    rimLight.position.set(-6.5, 4.0, -5.0);
    scene.add(rimLight);

    const impactLight = new THREE.PointLight(0xe89b3c, 0, 13, 1.7);
    impactLight.position.set(0, 0.2, 0.8);
    scene.add(impactLight);

    // Materials
    const crimsonMat = new THREE.MeshStandardMaterial({
      color: 0xb91c22,
      roughness: 0.28,
      metalness: 0.34,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe0b653,
      roughness: 0.24,
      metalness: 0.84,
    });
    const bellyMat = new THREE.MeshStandardMaterial({
      color: 0xd9b974,
      roughness: 0.42,
      metalness: 0.52,
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x16151f,
      roughness: 0.34,
      metalness: 0.46,
    });
    const fractureGoldMat = new THREE.MeshStandardMaterial({
      color: 0xe6b450,
      emissive: 0xc97b18,
      emissiveIntensity: 0.88,
      roughness: 0.22,
      metalness: 0.78,
    });
    disposables.push(crimsonMat, goldMat, bellyMat, eyeMat, obsidianMat, fractureGoldMat);

    // Twin 3D Vietnamese Dragons
    const dragonA = createDragonRig(0, crimsonMat, goldMat, bellyMat, eyeMat, disposables);
    const dragonB = createDragonRig(Math.PI, crimsonMat, goldMat, bellyMat, eyeMat, disposables);
    scene.add(dragonA.root);
    scene.add(dragonB.root);

    // Central octagonal obsidian medallion (intact before IMPACT_TIME)
    const sealGroup = new THREE.Group();
    sealGroup.position.set(0, 0.15, 0);
    const sealDiscGeo = new THREE.CylinderGeometry(1.18, 1.24, 0.24, 8);
    sealDiscGeo.rotateX(Math.PI / 2);
    const sealDisc = new THREE.Mesh(sealDiscGeo, obsidianMat);
    sealDisc.castShadow = true;
    sealDisc.receiveShadow = true;
    const sealRingGeo = new THREE.TorusGeometry(1.06, 0.032, 12, 48);
    const sealRing = new THREE.Mesh(sealRingGeo, fractureGoldMat);
    sealRing.position.z = 0.125;
    const sealBackRing = new THREE.Mesh(sealRingGeo, goldMat);
    sealBackRing.position.z = -0.125;
    const sealInnerGeo = new THREE.TorusGeometry(0.62, 0.018, 10, 32);
    const sealInner = new THREE.Mesh(sealInnerGeo, goldMat);
    sealInner.position.z = 0.13;
    disposables.push(sealDiscGeo, sealRingGeo, sealInnerGeo);
    sealGroup.add(sealDisc, sealRing, sealBackRing, sealInner);
    scene.add(sealGroup);

    // 44 Real 3D tumbling Voronoi obsidian shards
    const shardGroup = new THREE.Group();
    const shards = buildVoronoiShards(obsidianMat, fractureGoldMat, disposables);
    for (const s of shards) shardGroup.add(s.mesh);
    shardGroup.visible = false;
    scene.add(shardGroup);

    // Crisp thin golden shockwave ring
    const waveGeo = new THREE.TorusGeometry(1.0, 0.015, 10, 96);
    const waveMat = new THREE.MeshBasicMaterial({
      color: 0xf6cf74,
      transparent: true,
      opacity: 0,
    });
    disposables.push(waveGeo, waveMat);
    const shockwave = new THREE.Mesh(waveGeo, waveMat);
    shockwave.position.set(0, 0.15, 0.12);
    scene.add(shockwave);

    // 72 tiny pinpoint ember sparks along the fracture plane
    const EMBER_COUNT = 72;
    const emberGeo = new THREE.BufferGeometry();
    const emberPos = new Float32Array(EMBER_COUNT * 3);
    const emberSeeds: Array<{ vx: number; vy: number; vz: number; bx: number; by: number; bz: number; speed: number }> = [];
    for (let i = 0; i < EMBER_COUNT; i++) {
      const ang = seededRand(i * 9.1 + 1.3) * Math.PI * 2;
      const rad = 0.4 + seededRand(i * 4.7 + 2.1) * 3.8;
      const bx = Math.cos(ang) * rad;
      const by = (seededRand(i * 6.3) - 0.45) * 2.8;
      const bz = (seededRand(i * 8.9) - 0.5) * 2.6;
      emberSeeds.push({
        bx,
        by,
        bz,
        vx: Math.cos(ang) * (2.6 + seededRand(i * 11.1) * 4.2),
        vy: Math.sin(ang) * (2.2 + seededRand(i * 13.7) * 3.8) + 0.8,
        vz: (seededRand(i * 15.9) - 0.3) * 3.8,
        speed: 0.4 + seededRand(i * 3.3) * 0.8,
      });
      emberPos[i * 3 + 0] = bx;
      emberPos[i * 3 + 1] = by;
      emberPos[i * 3 + 2] = bz;
    }
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    const emberMat = new THREE.PointsMaterial({
      color: 0xffcf70,
      size: 0.068,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    disposables.push(emberGeo, emberMat);
    const embers = new THREE.Points(emberGeo, emberMat);
    scene.add(embers);

    const tmpPos = new THREE.Vector3();
    const tmpNext = new THREE.Vector3();

    const sampleDragonPoint = (tSec: number, phaseOffset: number, segIdx: number, out: THREE.Vector3) => {
      const coilT = clamp(tSec / 1.75, 0, 1);
      const tightenT = clamp((tSec - 1.75) / (IMPACT_TIME - 1.75), 0, 1);
      const postT = Math.max(0, tSec - IMPACT_TIME);

      let radius = lerp(4.2, 1.72, easeInOutQuad(coilT));
      if (tSec > 1.75 && tSec <= IMPACT_TIME) {
        radius = lerp(1.72, 0.28, easeInCubic(tightenT));
      } else if (tSec > IMPACT_TIME) {
        radius = 0.28 + easeOutCubic(clamp(postT / 0.55, 0, 1)) * 5.2;
      }

      const speed = tSec <= 1.75 ? 2.85 : lerp(2.85, 5.4, tightenT);
      const segLag = segIdx * 0.088;
      const headAngle = phaseOffset + tSec * speed;
      const angle = headAngle - segLag;

      // Tail trails slightly wider in a natural spiral coil
      const spiralR = radius * (1 + segIdx * 0.014);
      const zTilt = Math.sin(angle) * 0.95;
      const yWave = Math.sin(angle * 2.0 + phaseOffset * 0.5) * lerp(0.55, 0.18, tightenT) + 0.15;
      const helixY = (phaseOffset === 0 ? 1 : -1) * Math.cos(angle) * lerp(0.85, 0.12, tightenT);

      out.set(
        Math.cos(angle) * spiralR,
        yWave + helixY * 0.55,
        Math.sin(angle) * (spiralR * 0.52) + zTilt * 0.22,
      );
    };

    const updateDragon = (rig: DragonRig, tSec: number) => {
      const postT = clamp((tSec - IMPACT_TIME) / 0.36, 0, 1);
      const dragonScale = tSec < IMPACT_TIME ? 1.0 : Math.max(0.001, 1.0 - easeInCubic(postT));
      rig.root.visible = dragonScale > 0.01;
      if (!rig.root.visible) return;

      sampleDragonPoint(tSec, rig.phaseOffset, 0, tmpPos);
      sampleDragonPoint(tSec, rig.phaseOffset, -1, tmpNext);
      rig.head.position.copy(tmpPos);
      rig.head.scale.setScalar(dragonScale * 1.12);
      rig.head.lookAt(tmpNext);

      for (let i = 0; i < SEG_COUNT; i++) {
        sampleDragonPoint(tSec, rig.phaseOffset, i, tmpPos);
        sampleDragonPoint(tSec, rig.phaseOffset, i - 1, tmpNext);
        const seg = rig.segments[i];
        const segDist = tmpPos.distanceTo(tmpNext);
        const spanZ = Math.max(0.28, segDist * 1.24);
        seg.group.position.copy(tmpPos);
        seg.group.scale.setScalar(dragonScale);
        seg.group.lookAt(tmpNext);
        seg.body.scale.z = spanZ;
        seg.belly.scale.z = spanZ * 0.94;
      }
    };

    const evaluateSceneAt = (tSec: number) => {
      const t = clamp(tSec, 0, TOTAL_DURATION);

      // Camera subtle zoom + crisp 55ms impact shake
      let camX = 0;
      let camY = 0.72;
      let camZ = t < IMPACT_TIME ? lerp(9.8, 8.55, easeInOutQuad(t / IMPACT_TIME)) : lerp(8.55, 8.95, easeOutCubic(clamp((t - IMPACT_TIME) / 1.2, 0, 1)));
      if (t >= IMPACT_TIME && t < IMPACT_TIME + 0.16) {
        const shakeEnv = 1 - (t - IMPACT_TIME) / 0.16;
        camX = Math.sin(t * 145) * 0.14 * shakeEnv;
        camY += Math.cos(t * 172) * 0.11 * shakeEnv;
      }
      camera.position.set(camX, camY, camZ);
      camera.lookAt(0, 0.15, 0);

      // Update twin 3D Vietnamese dragons
      updateDragon(dragonA, t);
      updateDragon(dragonB, t);

      // Seal vs Shattered 44 shards
      if (t < IMPACT_TIME) {
        sealGroup.visible = true;
        shardGroup.visible = false;
        const tighten = clamp((t - 1.6) / (IMPACT_TIME - 1.6), 0, 1);
        const tremble = tighten > 0 ? Math.sin(t * 90) * 0.032 * tighten : 0;
        sealGroup.position.set(tremble, 0.15 + Math.cos(t * 78) * 0.02 * tighten, 0);
        sealGroup.rotation.set(0.08, Math.sin(t * 1.6) * 0.18, t * 0.25);
        sealGroup.scale.setScalar(lerp(0.92, 1.04, easeInOutQuad(t / IMPACT_TIME)));
        fractureGoldMat.emissiveIntensity = lerp(0.55, 2.3, tighten);
        impactLight.intensity = lerp(0, 2.2, tighten);
        waveMat.opacity = 0;
      } else {
        sealGroup.visible = false;
        const dt = t - IMPACT_TIME;
        shardGroup.visible = dt < 1.02;
        fractureGoldMat.emissiveIntensity = lerp(1.35, 0.42, clamp(dt / 0.85, 0, 1));
        impactLight.intensity = 6.2 * Math.exp(-dt * 5.2);

        if (shardGroup.visible) {
          for (const s of shards) {
            const x = s.basePos.x + s.vel.x * dt;
            const y = s.basePos.y + s.vel.y * dt - 0.5 * 6.8 * dt * dt;
            const z = s.basePos.z + s.vel.z * dt;
            s.mesh.position.set(x, y, z);
            s.mesh.rotation.set(
              s.baseRot.x + s.spin.x * dt,
              s.baseRot.y + s.spin.y * dt,
              s.baseRot.z + s.spin.z * dt,
            );
            const fadeScale = dt > 0.55 ? Math.max(0.001, 1 - (dt - 0.55) / 0.47) : 1;
            s.mesh.scale.setScalar(fadeScale);
          }
        }

        // Single crisp shockwave ring
        const waveT = clamp(dt / 0.38, 0, 1);
        shockwave.scale.setScalar(lerp(0.55, 5.2, easeOutCubic(waveT)));
        waveMat.opacity = (1 - waveT) * 0.62;
      }

      // Pinpoint embers
      const attr = emberGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < EMBER_COUNT; i++) {
        const e = emberSeeds[i];
        if (t < IMPACT_TIME) {
          const a = t * e.speed * 0.85;
          attr.setXYZ(
            i,
            e.bx * Math.cos(a) - e.bz * Math.sin(a) * 0.4,
            e.by + Math.sin(t * 2.1 + i) * 0.25,
            e.bz,
          );
        } else {
          const dt = t - IMPACT_TIME;
          attr.setXYZ(i, e.vx * dt, 0.15 + e.vy * dt - 1.6 * dt * dt, e.vz * dt);
        }
      }
      attr.needsUpdate = true;
      emberMat.opacity = t < IMPACT_TIME ? 0.58 : clamp(0.95 - (t - IMPACT_TIME) * 0.68, 0.12, 0.95);

      // HTML crisp VIE CLIENT reveal sync
      const revRaw = clamp((t - REVEAL_START) / 0.54, 0, 1);
      const rev = easeOutCubic(revRaw);
      const sheen = clamp((t - (REVEAL_START + 0.18)) / 0.78, 0, 1);
      if (revealWrapRef.current) {
        revealWrapRef.current.style.opacity = rev.toFixed(3);
        revealWrapRef.current.style.transform = `translate3d(0, ${(1 - rev) * 14}px, 0) scale(${lerp(0.92, 1.0, rev).toFixed(3)})`;
      }
      setRevealState((prev) =>
        Math.abs(prev.opacity - rev) > 0.015 || Math.abs(prev.sheen - sheen) > 0.02
          ? { opacity: rev, scale: lerp(0.92, 1.0, rev), sheen }
          : prev,
      );

      renderer.render(scene, camera);
    };

    const onResize = () => {
      const { w, h } = getSize();
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Deterministic seek mode for screenshot verification
    if (seekTimeSec !== null && seekTimeSec !== undefined) {
      evaluateSceneAt(seekTimeSec);
      return () => {
        window.removeEventListener('resize', onResize);
        disposables.forEach((d) => d.dispose());
        renderer.dispose();
      };
    }

    let rafId = 0;
    let disposed = false;
    let firedCoil = false;
    let firedImpact = false;
    let firedReveal = false;
    let completed = false;
    const startMs = performance.now();

    const tick = (now: number) => {
      if (disposed) return;
      const elapsed = (now - startMs) * 0.001;

      if (!firedCoil && elapsed >= 0.08) {
        firedCoil = true;
        soundEngine.playDragonIntroPhase('coil');
      }
      if (!firedImpact && elapsed >= IMPACT_TIME) {
        firedImpact = true;
        soundEngine.playDragonIntroPhase('impact');
      }
      if (!firedReveal && elapsed >= 2.62) {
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

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [seekTimeSec]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#060609]">
      <div ref={hostRef} className="absolute inset-0 h-full w-full" />

      {/* Crisp radial studio vignette (keeps focus sharp without murky glow) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 62% at 50% 48%, rgba(6,6,9,0) 42%, rgba(4,4,6,0.72) 100%)',
        }}
      />

      {/* Razor-sharp VIE CLIENT emblem & wordmark revealed post-shatter */}
      <div
        ref={revealWrapRef}
        className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center"
        style={{
          opacity: revealState.opacity,
          transform: `translate3d(0, ${(1 - revealState.opacity) * 14}px, 0) scale(${revealState.scale})`,
        }}
      >
        <img
          src={vieDragonLogo}
          alt="Vie Client"
          className="h-28 w-28 object-contain"
          style={{
            filter:
              'drop-shadow(0 16px 26px rgba(0,0,0,0.88)) drop-shadow(0 0 12px rgba(212,169,78,0.28))',
          }}
        />
        <div className="relative mt-4 overflow-hidden px-3 py-1">
          <h1
            className="text-[42px] font-extrabold uppercase tracking-[0.22em]"
            style={{
              backgroundImage:
                'linear-gradient(180deg, #FFFDF7 0%, #F0D99B 58%, #C89B3C 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              filter: 'drop-shadow(0 6px 14px rgba(0,0,0,0.92))',
            }}
          >
            VIE CLIENT
          </h1>
          {/* Single crisp diagonal specular sweep */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-16"
            style={{
              left: `${lerp(-25, 118, revealState.sheen)}%`,
              opacity: revealState.sheen > 0.02 && revealState.sheen < 0.98 ? 0.55 : 0,
              background:
                'linear-gradient(108deg, transparent 0%, rgba(255,248,220,0.72) 50%, transparent 100%)',
              transform: 'skewX(-18deg)',
            }}
          />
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
