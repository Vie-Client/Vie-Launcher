import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { SkinVariant } from '@shared/types';

export type SkinStagePose = 'walk' | 'idle' | 'swing';
export type SkinStageLighting = 'studio' | 'sunset' | 'midnight';

interface SkinPreviewCanvasProps {
  skinSrc?: string;
  variant: SkinVariant;
  showOuterLayer: boolean;
  animateWalk: boolean;
  pose?: SkinStagePose;
  lighting?: SkinStageLighting;
  width?: number;
  height?: number;
}

/**
 * Create a Three.js BoxGeometry with exact Minecraft skin UV mapping (flipY = false).
 * Three.js BoxGeometry face order: [+X (left side), -X (right side), +Y (top), -Y (bottom), +Z (front), -Z (back)]
 */
function createMinecraftBox(
  w: number,
  h: number,
  d: number,
  u: number,
  v: number,
  texW: number,
  texH: number,
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute;

  const setFace = (
    faceIdx: number,
    x0: number,
    y0: number,
    fw: number,
    fh: number,
    flipU = false,
    flipV = false,
  ) => {
    const u0 = (flipU ? x0 + fw : x0) / texW;
    const u1 = (flipU ? x0 : x0 + fw) / texW;
    const v0 = (flipV ? y0 + fh : y0) / texH;
    const v1 = (flipV ? y0 : y0 + fh) / texH;
    const off = faceIdx * 4;
    // BoxGeometry default vertex order per face: TL, TR, BL, BR
    uvAttr.setXY(off + 0, u0, v0);
    uvAttr.setXY(off + 1, u1, v0);
    uvAttr.setXY(off + 2, u0, v1);
    uvAttr.setXY(off + 3, u1, v1);
  };

  setFace(0, u + d + w, v + d, d, h); // +X: character left
  setFace(1, u, v + d, d, h);         // -X: character right
  setFace(2, u + d, v, w, d);         // +Y: top
  setFace(3, u + d + w, v, w, d, false, true); // -Y: bottom
  setFace(4, u + d, v + d, w, h);     // +Z: front
  setFace(5, u + d + w + d, v + d, w, h); // -Z: back
  uvAttr.needsUpdate = true;
  return geo;
}

export function SkinPreviewCanvas({
  skinSrc,
  variant,
  showOuterLayer,
  animateWalk,
  pose = 'walk',
  lighting = 'studio',
  width = 280,
  height = 360,
}: SkinPreviewCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const yawRef = useRef<number>(-0.36);
  const velRef = useRef<number>(0);

  const animateRef = useRef(animateWalk);
  const outerRef = useRef(showOuterLayer);
  const poseRef = useRef<SkinStagePose>(pose);
  const lightingRef = useRef<SkinStageLighting>(lighting);
  useEffect(() => {
    animateRef.current = animateWalk;
  }, [animateWalk]);
  useEffect(() => {
    outerRef.current = showOuterLayer;
  }, [showOuterLayer]);
  useEffect(() => {
    poseRef.current = pose;
  }, [pose]);
  useEffect(() => {
    lightingRef.current = lighting;
  }, [lighting]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / Math.max(1, height), 1, 200);
    camera.position.set(0, 1.5, 62);
    camera.lookAt(0, -1, 0);

    // Balanced studio lighting preserving crisp skin colors
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.08);
    scene.add(ambientLight);
    const keyLight = new THREE.DirectionalLight(0xfff4e8, 0.92);
    keyLight.position.set(18, 28, 34);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xb8cfff, 0.42);
    rimLight.position.set(-22, 14, -24);
    scene.add(rimLight);

    const root = new THREE.Group();
    scene.add(root);

    const innerMat = new THREE.MeshLambertMaterial({ color: 0xffffff, alphaTest: 0.5 });
    const outerMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      transparent: true,
      alphaTest: 0.05,
      side: THREE.DoubleSide,
    });

    const disposables: Array<{ dispose: () => void }> = [innerMat, outerMat];
    const outerMeshes: THREE.Mesh[] = [];
    let currentTex: THREE.Texture | null = null;

    const addPart = (
      parent: THREE.Object3D,
      geo: THREE.BoxGeometry,
      mat: THREE.Material,
      px = 0,
      py = 0,
      pz = 0,
      scale = 1,
      isOuter = false,
    ) => {
      disposables.push(geo);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.scale.setScalar(scale);
      if (isOuter) outerMeshes.push(m);
      parent.add(m);
      return m;
    };

    const buildRig = (isModern64: boolean, texW: number, texH: number) => {
      root.clear();
      outerMeshes.length = 0;

      const armW = variant === 'slim' ? 3 : 4;

      // Head (pivot at neck y = 8)
      const headPivot = new THREE.Group();
      headPivot.position.set(0, 8, 0);
      addPart(headPivot, createMinecraftBox(8, 8, 8, 0, 0, texW, texH), innerMat, 0, 4, 0);
      addPart(headPivot, createMinecraftBox(8, 8, 8, 32, 0, texW, texH), outerMat, 0, 4, 0, 1.12, true);
      root.add(headPivot);

      // Torso (y = -4..8, center y = 2)
      addPart(root, createMinecraftBox(8, 12, 4, 16, 16, texW, texH), innerMat, 0, 2, 0);
      if (isModern64) {
        addPart(root, createMinecraftBox(8, 12, 4, 16, 32, texW, texH), outerMat, 0, 2, 0, 1.06, true);
      }

      // Right Arm (character's right = -X, pivot at shoulder y = 6)
      const rArm = new THREE.Group();
      rArm.position.set(-(4 + armW / 2), 6, 0);
      addPart(rArm, createMinecraftBox(armW, 12, 4, 40, 16, texW, texH), innerMat, 0, -4, 0);
      if (isModern64) {
        addPart(rArm, createMinecraftBox(armW, 12, 4, 40, 32, texW, texH), outerMat, 0, -4, 0, 1.06, true);
      }
      root.add(rArm);

      // Left Arm (+X)
      const lArm = new THREE.Group();
      lArm.position.set(4 + armW / 2, 6, 0);
      addPart(
        lArm,
        createMinecraftBox(armW, 12, 4, isModern64 ? 32 : 40, isModern64 ? 48 : 16, texW, texH),
        innerMat,
        0,
        -4,
        0,
      );
      if (isModern64) {
        addPart(lArm, createMinecraftBox(armW, 12, 4, 48, 48, texW, texH), outerMat, 0, -4, 0, 1.06, true);
      }
      root.add(lArm);

      // Right Leg (-X, pivot at hip y = -4)
      const rLeg = new THREE.Group();
      rLeg.position.set(-2, -4, 0);
      addPart(rLeg, createMinecraftBox(4, 12, 4, 0, 16, texW, texH), innerMat, 0, -6, 0);
      if (isModern64) {
        addPart(rLeg, createMinecraftBox(4, 12, 4, 0, 32, texW, texH), outerMat, 0, -6, 0, 1.06, true);
      }
      root.add(rLeg);

      // Left Leg (+X)
      const lLeg = new THREE.Group();
      lLeg.position.set(2, -4, 0);
      addPart(
        lLeg,
        createMinecraftBox(4, 12, 4, isModern64 ? 16 : 0, isModern64 ? 48 : 16, texW, texH),
        innerMat,
        0,
        -6,
        0,
      );
      if (isModern64) {
        addPart(lLeg, createMinecraftBox(4, 12, 4, 0, 48, texW, texH), outerMat, 0, -6, 0, 1.06, true);
      }
      root.add(lLeg);

      return { headPivot, rArm, lArm, rLeg, lLeg };
    };

    let rig = buildRig(true, 64, 64);

    if (skinSrc) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (disposed) return;
        const tex = new THREE.Texture(img);
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
        tex.generateMipmaps = false;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.flipY = false;
        tex.needsUpdate = true;

        if (currentTex) currentTex.dispose();
        currentTex = tex;
        innerMat.map = tex;
        outerMat.map = tex;
        innerMat.needsUpdate = true;
        outerMat.needsUpdate = true;

        rig = buildRig(img.height >= img.width, img.width || 64, img.height || 64);
        renderer.render(scene, camera);
      };
      img.src = skinSrc;
    }

    let rafId = 0;
    let disposed = false;
    const start = performance.now();

    const loop = (now: number) => {
      if (disposed) return;
      const t = (now - start) * 0.001;

      if (!dragRef.current.active) {
        if (Math.abs(velRef.current) > 0.0002) {
          yawRef.current += velRef.current;
          velRef.current *= 0.92;
        } else if (animateRef.current) {
          yawRef.current += 0.0055;
        }
      }

      // Dynamic studio lighting mood
      const lt = lightingRef.current;
      if (lt === 'sunset') {
        ambientLight.intensity = 0.88;
        keyLight.color.setHex(0xffd2a0);
        keyLight.intensity = 1.25;
        rimLight.color.setHex(0xe06666);
        rimLight.intensity = 0.68;
      } else if (lt === 'midnight') {
        ambientLight.intensity = 0.78;
        keyLight.color.setHex(0xb9d3ff);
        keyLight.intensity = 1.1;
        rimLight.color.setHex(0xd4a94e);
        rimLight.intensity = 0.72;
      } else {
        ambientLight.intensity = 1.08;
        keyLight.color.setHex(0xfff4e8);
        keyLight.intensity = 0.92;
        rimLight.color.setHex(0xb8cfff);
        rimLight.intensity = 0.42;
      }

      root.rotation.y = yawRef.current;
      const p = poseRef.current;
      if (!animateRef.current) {
        root.rotation.x = 0.06;
        root.position.y = 0;
        rig.headPivot.rotation.set(0, 0, 0);
        rig.rArm.rotation.x = 0;
        rig.lArm.rotation.x = 0;
        rig.rLeg.rotation.x = 0;
        rig.lLeg.rotation.x = 0;
      } else if (p === 'idle') {
        root.rotation.x = 0.04;
        root.position.y = Math.sin(t * 1.9) * 0.28;
        rig.headPivot.rotation.set(Math.sin(t * 1.2) * 0.05, Math.sin(t * 0.8) * 0.14, 0);
        rig.rArm.rotation.x = Math.sin(t * 1.6) * 0.05;
        rig.lArm.rotation.x = -Math.sin(t * 1.6) * 0.05;
        rig.rLeg.rotation.x = 0;
        rig.lLeg.rotation.x = 0;
      } else if (p === 'swing') {
        const cycle = (t * 2.1) % 1;
        const hit = Math.sin(Math.pow(cycle, 0.55) * Math.PI);
        root.rotation.x = 0.1 + hit * 0.08;
        root.position.y = Math.sin(t * 2.2) * 0.16;
        rig.headPivot.rotation.set(-0.04, 0.12 - hit * 0.18, 0);
        rig.rArm.rotation.x = -0.35 - hit * 1.65;
        rig.lArm.rotation.x = 0.22 + hit * 0.25;
        rig.rLeg.rotation.x = -0.18;
        rig.lLeg.rotation.x = 0.18;
      } else {
        root.rotation.x = 0.06;
        const swing = Math.sin(t * 2.8) * 0.34;
        root.position.y = Math.sin(t * 1.6) * 0.25;
        rig.headPivot.rotation.set(Math.sin(t * 1.4) * 0.04, 0, 0);
        rig.rArm.rotation.x = swing;
        rig.lArm.rotation.x = -swing;
        rig.rLeg.rotation.x = -swing * 0.85;
        rig.lLeg.rotation.x = swing * 0.85;
      }

      const showOut = outerRef.current;
      for (const m of outerMeshes) m.visible = showOut;

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (currentTex) currentTex.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [skinSrc, variant, width, height]);

  return (
    <div
      ref={hostRef}
      style={{ width, height }}
      onPointerDown={(e) => {
        dragRef.current = { active: true, lastX: e.clientX };
        velRef.current = 0;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.lastX;
        dragRef.current.lastX = e.clientX;
        yawRef.current += dx * 0.015;
        velRef.current = dx * 0.012;
      }}
      onPointerUp={(e) => {
        dragRef.current.active = false;
        e.currentTarget.releasePointerCapture(e.pointerId);
      }}
      className="cursor-grab touch-none select-none active:cursor-grabbing"
    />
  );
}
