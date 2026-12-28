import type { BoostSettings, FpsTuneReport, HardwareInfo } from '@shared/types';

export const CURATED_FPS_MOD_SLUGS: readonly string[] = [
  // Foundational libraries required by Fabric optimization & config mods
  'fabric-api',
  'cloth-config',
  'placeholder-api',
  // Core rendering, lighting, memory, and tick optimizers
  'sodium',
  'lithium',
  'ferrite-core',
  'immediatelyfast',
  'entityculling',
  'moreculling',
  'reeses-sodium-options',
  'sodium-extra',
  'badoptimizations',
  'krypton',
  'dynamic-fps',
  'modmenu',
];

export const KNOWN_LIBRARY_MOD_IDS: ReadonlySet<string> = new Set([
  'fabric-api',
  'fabric',
  'cloth-config',
  'cloth-config2',
  'placeholder-api',
  'yet_another_config_lib_v3',
  'yacl',
  'architectury',
  'fabric-language-kotlin',
  'ukulib',
  'indium',
  'malilib',
  'collective',
  'forgeconfigapiport',
  'text-placeholder-api',
]);

export function clampRamMb(requestedMb: number, totalRamMb: number): number {
  const safeTotal = Number.isFinite(totalRamMb) && totalRamMb > 0 ? totalRamMb : 8192;
  const maxAllowed = Math.max(2048, safeTotal - 2048);
  const clamped = Math.min(Math.max(1536, Math.round(requestedMb / 256) * 256), maxAllowed);
  return clamped;
}

export function recommendBoostSettings(hw: HardwareInfo): BoostSettings {
  const totalRam = hw.totalRamMb || 8192;
  if (totalRam <= 8192 || hw.physicalCores <= 4) {
    return {
      preset: 'low_end',
      highPriority: true,
      pinPCores: false,
      timerResolution1ms: true,
      gpuHighPerf: true,
      disableFullscreenOpt: true,
      highPerfPowerPlan: false,
      lwjglNoChecks: true,
      hideToTrayOnLaunch: true,
      trimLauncherMemory: true,
      ramMb: clampRamMb(totalRam >= 6144 ? 4096 : 3072, totalRam),
      customJvmArgs: '',
    };
  }
  return {
    preset: 'competitive',
    highPriority: true,
    pinPCores: hw.isHybridCpu || hw.logicalCores >= 6,
    timerResolution1ms: true,
    gpuHighPerf: true,
    disableFullscreenOpt: true,
    highPerfPowerPlan: true,
    lwjglNoChecks: true,
    hideToTrayOnLaunch: false,
    trimLauncherMemory: true,
    ramMb: clampRamMb(totalRam >= 16384 ? 6144 : 4096, totalRam),
    customJvmArgs: '',
  };
}

export function detectGcEngineLabel(ramMb: number, preset: BoostSettings['preset'], javaMajor: number): string {
  if (javaMajor >= 21 && ramMb >= 4096 && preset !== 'low_end') {
    return 'Generational ZGC';
  }
  return 'Tuned G1GC';
}

export function computeBoostScore(
  hw: HardwareInfo | null,
  boost: BoostSettings | undefined,
  tuneReport: FpsTuneReport | null,
  modCount = 0,
): number {
  if (!boost) return 0;
  let score = 0;
  // Hardware/preset base (max 25)
  if (boost.preset === 'turbo') score += 25;
  else if (boost.preset === 'competitive') score += 22;
  else if (boost.preset === 'balanced') score += 16;
  else score += 14;

  // OS/process levers (max 30)
  if (boost.highPriority) score += 6;
  if (boost.pinPCores) score += 6;
  if (boost.timerResolution1ms) score += 6;
  if (boost.gpuHighPerf) score += 5;
  if (boost.disableFullscreenOpt) score += 4;
  if (boost.highPerfPowerPlan) score += 3;

  // JVM & driver levers (max 15)
  if (boost.lwjglNoChecks) score += 4;
  if (boost.autoTuneOnLaunch !== false) score += 5;
  if (boost.gpuDriverEnv !== false) score += 3;
  if (hw?.nativeActive) score += 3;

  // Multi-mod config tuner (max 18)
  const tunedCount = tuneReport?.configsTuned?.length ?? (tuneReport?.optionsTuned ? 2 : 0);
  score += Math.min(18, tunedCount * 3);

  // Curated FPS mods installed (max 12)
  const targetModCount = CURATED_FPS_MOD_SLUGS.length;
  score += Math.min(12, Math.round((Math.min(modCount, targetModCount) / targetModCount) * 12));

  return Math.max(0, Math.min(100, score));
}

export function buildG1GcFlags(
  maxMb: number,
  preset: BoostSettings['preset'],
  logicalCores: number,
): string[] {
  const gcThreads = Math.max(2, Math.min(8, Math.floor((logicalCores || 4) / 2)));
  const concThreads = Math.max(1, Math.min(4, Math.floor(gcThreads / 2)));
  const region = maxMb >= 8192 ? '16M' : '8M';
  const pauseMs = preset === 'competitive' ? 20 : 35;
  return [
    '-XX:+UseG1GC',
    '-XX:+ParallelRefProcEnabled',
    `-XX:ParallelGCThreads=${gcThreads}`,
    `-XX:ConcGCThreads=${concThreads}`,
    `-XX:MaxGCPauseMillis=${pauseMs}`,
    '-XX:+UnlockExperimentalVMOptions',
    '-XX:+DisableExplicitGC',
    '-XX:+AlwaysPreTouch',
    '-XX:G1NewSizePercent=30',
    '-XX:G1MaxNewSizePercent=40',
    `-XX:G1HeapRegionSize=${region}`,
    '-XX:G1ReservePercent=20',
    '-XX:G1HeapWastePercent=5',
    '-XX:G1MixedGCCountTarget=4',
    '-XX:-G1UseAdaptiveIHOP',
    '-XX:InitiatingHeapOccupancyPercent=65',
    '-XX:G1MixedGCLiveThresholdPercent=90',
    '-XX:SurvivorRatio=32',
    '-XX:+PerfDisableSharedMem',
    '-XX:MaxTenuringThreshold=1',
    '-XX:ReservedCodeCacheSize=512m',
    '-XX:NonNMethodCodeHeapSize=32m',
  ];
}

export function synthesizeJvmArgs(
  hw: HardwareInfo,
  settings: BoostSettings,
  javaMajor: number,
): string[] {
  const maxMb = clampRamMb(settings.ramMb, hw.totalRamMb);
  const minMb = settings.preset === 'low_end'
    ? Math.max(1024, Math.floor(maxMb / 2))
    : Math.min(maxMb, Math.max(2048, Math.floor(maxMb * 0.75)));

  const args: string[] = [
    `-Xms${minMb}M`,
    `-Xmx${maxMb}M`,
    '-Dfile.encoding=UTF-8',
    '-Dsun.stdout.encoding=UTF-8',
    '-Dsun.stderr.encoding=UTF-8',
    '-Dfml.earlyprogresswindow=false',
  ];

  if (settings.lwjglNoChecks) {
    args.push('-Dorg.lwjgl.util.NoChecks=true');
  }

  const gcThreads = Math.max(2, Math.min(8, Math.floor((hw.logicalCores || 4) / 2)));
  const concThreads = Math.max(1, Math.min(4, Math.floor(gcThreads / 2)));

  const useGenZgc = javaMajor >= 21 && maxMb >= 4096 && settings.preset !== 'low_end';
  if (useGenZgc) {
    args.push(
      '-XX:+UseZGC',
      '-XX:+ZGenerational',
      '-XX:+UseStringDeduplication',
      `-XX:ParallelGCThreads=${gcThreads}`,
      `-XX:ConcGCThreads=${concThreads}`,
      '-XX:+AlwaysPreTouch',
      '-XX:+DisableExplicitGC',
      '-XX:+UnlockExperimentalVMOptions',
      '-XX:+UseFastUnorderedTimeStamps',
      '-XX:+PerfDisableSharedMem',
      '-XX:ReservedCodeCacheSize=512m',
      '-XX:NonNMethodCodeHeapSize=32m',
    );
  } else {
    args.push(...buildG1GcFlags(maxMb, settings.preset, hw.logicalCores || 4));
  }

  if (settings.customJvmArgs && settings.customJvmArgs.trim().length > 0) {
    const extras = settings.customJvmArgs
      .trim()
      .split(/\s+/)
      .filter((token) => token.length > 0);
    args.push(...extras);
  }

  return args;
}

export function sanitizeGameLog(raw: string): string {
  if (!raw) return '';
  return raw
    // Access tokens in launch args or properties
    .replace(/(--accessToken\s+)\S+/gi, '$1[REDACTED_TOKEN]')
    .replace(/(accessToken["']?\s*[:=]\s*["']?)[A-Za-z0-9._-]+/gi, '$1[REDACTED_TOKEN]')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED_TOKEN]')
    // JWT tokens
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[REDACTED_JWT]')
    // Emails
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
    // IPv4 addresses (excluding common localhost / version-like strings handled cautiously)
    .replace(/\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g, '[REDACTED_IP]')
    // Windows user profile directory
    .replace(/([A-Za-z]:\\Users\\)[^\\/\s]+/g, '$1[USER]')
    // POSIX home directory
    .replace(/(\/(?:home|Users)\/)[^/\s]+/g, '$1[USER]');
}
