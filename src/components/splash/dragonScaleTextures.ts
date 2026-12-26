import * as THREE from 'three';

export interface DragonScaleMaps {
  albedoMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  finMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates high-resolution 1024x512 seamless procedural Vietnamese dragon scale PBR maps:
 * - Dorsal / Flank bands (v in [0..0.34] and [0.66..1.0]): overlapping scalloped blood-crimson lacquer scales
 * - Ventral band (v in [0.34..0.66]): sculpted antique-gold segmented belly scutes
 * - Computes a true Sobel tangent-space NormalMap so studio rim lights glint off every overlapping scale edge.
 */
export function createDragonScaleTextures(): DragonScaleMaps {
  const W = 512;
  const H = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = W;
  albedoCanvas.height = H;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(W, H);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(W, H);

  const height = new Float32Array(W * H);

  const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const smoothstep = (e0: number, e1: number, x: number) => {
    const t = clamp01((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  };

  const rows = 14; // along U (body length per repeat)
  const cols = 16; // along V (around circumference)

  for (let py = 0; py < H; py++) {
    const v = py / H;
    // Distance from belly center (v = 0.5)
    const bellyDist = Math.abs(v - 0.5);
    const bellyMask = 1.0 - smoothstep(0.11, 0.17, bellyDist);

    for (let px = 0; px < W; px++) {
      const u = px / W;
      const idx = py * W + px;
      const p4 = idx * 4;

      // Overlapping scalloped scale height (brick-staggered rows)
      const ru = u * rows;
      const rowIdx = Math.floor(ru);
      const fu = ru - rowIdx; // 0..1 inside row (headward -> tailward)
      const rv = v * cols + (rowIdx & 1) * 0.5;
      const fv = rv - Math.floor(rv) - 0.5; // -0.5..0.5

      // Overlapping teardrop dome
      const dx = (fu - 0.25) / 0.85;
      const dy = fv / 0.54;
      const d2 = dx * dx + dy * dy;
      const dome = clamp01(1.0 - d2 * 0.92);
      const ridge = clamp01(1.0 - Math.abs(fv) * 2.2) * 0.18;
      // Scale lip overhang shadow near fu=0.95
      const lip = smoothstep(0.0, 0.22, fu) * (1.0 - smoothstep(0.76, 1.0, fu));
      const scaleH = Math.pow(dome, 0.65) * 0.82 * (0.45 + 0.55 * lip) + ridge * dome;

      // Secondary overlapping rear scale check so there are zero bare gaps
      const ru2 = ru + 0.5;
      const row2 = Math.floor(ru2);
      const fu2 = ru2 - row2;
      const rv2 = v * cols + (row2 & 1) * 0.5;
      const fv2 = rv2 - Math.floor(rv2) - 0.5;
      const d2b = Math.pow((fu2 - 0.25) / 0.85, 2) + Math.pow(fv2 / 0.54, 2);
      const scaleH2 = Math.pow(clamp01(1.0 - d2b * 0.92), 0.65) * 0.72;

      const sH = Math.max(scaleH, scaleH2);
      // Crevice darkening between overlapping scales
      const seam = smoothstep(0.05, 0.42, sH);

      // Segmented antique-gold belly scutes along U
      const bWave = Math.sin(u * Math.PI * 2 * 10.0);
      const scuteH = Math.pow(clamp01(bWave * 0.5 + 0.5), 0.48) * 0.88 + 0.1;
      const scuteSeam = smoothstep(0.18, 0.55, scuteH);

      const finalH = sH * (1.0 - bellyMask) + scuteH * bellyMask;
      height[idx] = finalH;

      // Crimson lacquer scale palette
      const redR = 34 + seam * (132 + dome * 34);
      const redG = 4 + seam * (12 + dome * 8);
      const redB = 7 + seam * (16 + dome * 6);
      // Subtle antique bronze rim glint along dorsal scale edge
      const goldLip = smoothstep(0.68, 0.88, 1.0 - Math.abs(fu - 0.78)) * smoothstep(0.2, 0.6, dome) * (1.0 - bellyMask);
      const sr = redR + goldLip * 58;
      const sg = redG + goldLip * 42;
      const sb = redB + goldLip * 14;

      // Sculpted antique-gold belly scute palette
      const gr = 74 + scuteSeam * 148;
      const gg = 52 + scuteSeam * 116;
      const gb = 20 + scuteSeam * 46;

      aImg.data[p4 + 0] = Math.min(255, sr * (1.0 - bellyMask) + gr * bellyMask);
      aImg.data[p4 + 1] = Math.min(255, sg * (1.0 - bellyMask) + gg * bellyMask);
      aImg.data[p4 + 2] = Math.min(255, sb * (1.0 - bellyMask) + gb * bellyMask);
      aImg.data[p4 + 3] = 255;

      // Satin-glossy lacquer domes (0.34 = 87), matte shadowed crevices (0.82 = 209)
      const roughScale = 209 - seam * 122;
      const roughBelly = 194 - scuteSeam * 102;
      const rough = Math.round(roughScale * (1.0 - bellyMask) + roughBelly * bellyMask);
      rImg.data[p4 + 0] = rough;
      rImg.data[p4 + 1] = rough;
      rImg.data[p4 + 2] = rough;
      rImg.data[p4 + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Tangent-space NormalMap from heightfield (Sobel, seamless wrap)
  const normCanvas = document.createElement('canvas');
  normCanvas.width = W;
  normCanvas.height = H;
  const nCtx = normCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(W, H);
  const strength = 5.4;

  const hAt = (x: number, y: number) => height[((y + H) % H) * W + ((x + W) % W)];
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const tl = hAt(px - 1, py - 1);
      const t = hAt(px, py - 1);
      const tr = hAt(px + 1, py - 1);
      const l = hAt(px - 1, py);
      const r = hAt(px + 1, py);
      const bl = hAt(px - 1, py + 1);
      const b = hAt(px, py + 1);
      const br = hAt(px + 1, py + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      let nx = -dX;
      let ny = -dY;
      let nz = 1.0;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const p4 = (py * W + px) * 4;
      nImg.data[p4 + 0] = Math.round((nx * 0.5 + 0.5) * 255);
      nImg.data[p4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nImg.data[p4 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nImg.data[p4 + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const setup = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(9, 1);
    tex.anisotropy = 4;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const albedoMap = setup(albedoCanvas, true);
  const normalMap = setup(normCanvas, false);
  const roughnessMap = setup(roughCanvas, false);

  // Feathered serrated crimson-to-gold dorsal crest texture (alpha cutout spines)
  const finCanvas = document.createElement('canvas');
  finCanvas.width = 512;
  finCanvas.height = 128;
  const fCtx = finCanvas.getContext('2d')!;
  fCtx.clearRect(0, 0, 512, 128);
  const spines = 14;
  for (let i = 0; i < spines; i++) {
    const x0 = (i / spines) * 512;
    const x1 = ((i + 1) / spines) * 512;
    const tipX = x0 + (x1 - x0) * 0.78;
    const grad = fCtx.createLinearGradient(0, 128, 0, 10);
    grad.addColorStop(0.0, 'rgba(98, 10, 16, 0.98)');
    grad.addColorStop(0.55, 'rgba(176, 48, 22, 0.94)');
    grad.addColorStop(0.88, 'rgba(224, 174, 72, 0.95)');
    grad.addColorStop(1.0, 'rgba(248, 212, 122, 0.0)');
    fCtx.fillStyle = grad;
    fCtx.beginPath();
    fCtx.moveTo(x0, 128);
    fCtx.quadraticCurveTo(x0 + (x1 - x0) * 0.35, 52, tipX, 8);
    fCtx.quadraticCurveTo(x1 + 6, 62, x1, 128);
    fCtx.closePath();
    fCtx.fill();
  }
  const finMap = new THREE.CanvasTexture(finCanvas);
  finMap.wrapS = THREE.RepeatWrapping;
  finMap.wrapT = THREE.ClampToEdgeWrapping;
  finMap.repeat.set(3.2, 1);
  finMap.colorSpace = THREE.SRGBColorSpace;
  finMap.needsUpdate = true;

  return {
    albedoMap,
    normalMap,
    roughnessMap,
    finMap,
    dispose: () => {
      albedoMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      finMap.dispose();
    },
  };
}
