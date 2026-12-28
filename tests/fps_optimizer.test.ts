import { describe, expect, it } from 'vitest';
import {
  buildG1GcFlags,
  clampRamMb,
  computeBoostScore,
  CURATED_FPS_MOD_SLUGS,
  detectGcEngineLabel,
  recommendBoostSettings,
  synthesizeJvmArgs,
} from '../electron/services/fpsOptimizer';
import type { HardwareInfo } from '../shared/types';

const highSpecHw: HardwareInfo = {
  ok: true,
  logicalCores: 20,
  physicalCores: 14,
  pCoreCount: 6,
  eCoreCount: 8,
  pCoreMask: '4095',
  totalRamMb: 16384,
  availRamMb: 8192,
  isHybridCpu: true,
  gpuName: 'NVIDIA GeForce RTX 3060',
  osName: 'Windows',
  arch: 'x64',
  nativeActive: true,
  rustActive: true,
};

const lowSpecHw: HardwareInfo = {
  ...highSpecHw,
  logicalCores: 4,
  physicalCores: 4,
  isHybridCpu: false,
  totalRamMb: 6144,
  availRamMb: 2048,
};

describe('FPS Optimizer', () => {
  it('selects Generational ZGC for Java 21 + >=4GB RAM on turbo/competitive/balanced', () => {
    const settings = { ...recommendBoostSettings(highSpecHw), ramMb: 4096, preset: 'turbo' as const };
    const args = synthesizeJvmArgs(highSpecHw, settings, 21);
    expect(args).toContain('-XX:+UseZGC');
    expect(args).toContain('-XX:+ZGenerational');
    expect(args).toContain('-XX:+UseStringDeduplication');
    expect(args).toContain('-XX:+PerfDisableSharedMem');
    expect(detectGcEngineLabel(4096, 'turbo', 21)).toBe('Generational ZGC');
    expect(detectGcEngineLabel(4096, 'competitive', 21)).toBe('Generational ZGC');
  });

  it('selects Tuned G1GC on low-end machines and <4GB heaps', () => {
    const settings = recommendBoostSettings(lowSpecHw);
    const args = synthesizeJvmArgs(lowSpecHw, settings, 21);
    expect(args).toContain('-XX:+UseG1GC');
    expect(args).not.toContain('-XX:+UseZGC');
    expect(detectGcEngineLabel(settings.ramMb, settings.preset, 21)).toBe('Tuned G1GC');

    const g1Flags = buildG1GcFlags(3072, 'low_end', 4);
    expect(g1Flags).toContain('-XX:ReservedCodeCacheSize=512m');
    expect(g1Flags).toContain('-XX:-G1UseAdaptiveIHOP');
    expect(args).not.toContain('-XX:+UnlockDiagnosticVMOptions');
  });

  it('clamps RAM allocation safely so the OS keeps at least 2GB', () => {
    expect(clampRamMb(16384, 8192)).toBe(6144);
    expect(clampRamMb(512, 8192)).toBe(1536);
  });

  it('ships 15 verified compatible FPS mods + required libraries and computes bounded 0-100 boost score', () => {
    expect(CURATED_FPS_MOD_SLUGS.length).toBe(15);
    expect(CURATED_FPS_MOD_SLUGS).toContain('fabric-api');
    expect(CURATED_FPS_MOD_SLUGS).toContain('cloth-config');
    expect(CURATED_FPS_MOD_SLUGS).toContain('placeholder-api');
    expect(CURATED_FPS_MOD_SLUGS).toContain('sodium');
    expect(CURATED_FPS_MOD_SLUGS).toContain('moreculling');
    expect(CURATED_FPS_MOD_SLUGS).toContain('reeses-sodium-options');
    expect(CURATED_FPS_MOD_SLUGS).toContain('modmenu');
    expect(CURATED_FPS_MOD_SLUGS).not.toContain('c2me-fabric');
    expect(CURATED_FPS_MOD_SLUGS).not.toContain('noisium');

    const fullBoost = {
      ...recommendBoostSettings(highSpecHw),
      preset: 'turbo' as const,
      autoTuneOnLaunch: true,
      gpuDriverEnv: true,
    };
    const score = computeBoostScore(
      highSpecHw,
      fullBoost,
      {
        ok: true,
        preset: 'turbo',
        optionsTuned: true,
        sodiumTuned: true,
        hasBackup: true,
        restored: false,
        appliedKeys: [],
        configsTuned: ['a', 'b', 'c', 'd', 'e', 'f'],
      },
      CURATED_FPS_MOD_SLUGS.length,
    );
    expect(score).toBe(100);
  });
});
