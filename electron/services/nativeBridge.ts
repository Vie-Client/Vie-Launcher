import { execFile, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { BoostSettings, BoostPreset, FpsTuneReport, HardwareInfo, LiveTelemetry } from '@shared/types';

function isExistingFile(filePath: string): boolean {
  try {
    return Boolean(filePath) && fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function resolveBinary(winName: string, posixName: string): string | null {
  const binaryName = process.platform === 'win32' ? winName : posixName;
  const subDir = process.platform === 'darwin' ? `macos-${process.arch}` : process.platform === 'linux' ? `linux-${process.arch}` : '';
  const resPath = process.resourcesPath;
  const candidates = [
    resPath && subDir ? path.join(resPath, 'native', subDir, binaryName) : '',
    resPath ? path.join(resPath, 'native', binaryName) : '',
    subDir ? path.resolve(__dirname, '..', 'native', 'dist', subDir, binaryName) : '',
    path.resolve(__dirname, '..', 'native', 'dist', binaryName),
    subDir ? path.resolve(process.cwd(), 'native', 'dist', subDir, binaryName) : '',
    path.resolve(process.cwd(), 'native', 'dist', binaryName),
  ];
  for (const c of candidates) {
    if (isExistingFile(c)) return c;
  }
  return null;
}

function resolveCliPath(): string | null {
  return resolveBinary('vie_boost_cli.exe', 'vie_boost_cli');
}

function resolveRustCliPath(): string | null {
  return resolveBinary('vie_rust_engine.exe', 'vie_rust_engine');
}

function runJsonExe<T>(exe: string | null, args: string[], timeoutMs = 15000): Promise<T | null> {
  if (!exe) return Promise.resolve(null);
  return new Promise((resolve) => {
    execFile(exe, args, { timeout: timeoutMs, windowsHide: true, maxBuffer: 16 * 1024 * 1024 }, (err, stdout) => {
      if (err || !stdout) {
        resolve(null);
        return;
      }
      try {
        resolve(JSON.parse(stdout.trim()) as T);
      } catch {
        resolve(null);
      }
    });
  });
}

export function isRustEngineReady(): boolean {
  return resolveRustCliPath() !== null;
}

export function getFallbackHardwareInfo(): HardwareInfo {
  const cpus = os.cpus();
  const totalMb = Math.floor(os.totalmem() / (1024 * 1024));
  const availMb = Math.floor(os.freemem() / (1024 * 1024));
  return {
    ok: true,
    logicalCores: Math.max(1, cpus.length),
    physicalCores: Math.max(1, Math.floor(cpus.length / 2)),
    pCoreCount: Math.max(1, Math.floor(cpus.length / 2)),
    eCoreCount: 0,
    pCoreMask: '0',
    totalRamMb: Math.max(1024, totalMb),
    availRamMb: Math.max(256, availMb),
    isHybridCpu: false,
    gpuName: process.platform === 'darwin' ? 'Apple GPU' : 'Standard GPU',
    osName: process.platform === 'win32' ? 'Windows' : process.platform === 'darwin' ? 'macOS' : 'Linux',
    arch: process.arch,
    nativeActive: false,
    rustActive: isRustEngineReady(),
  };
}

export async function probeHardware(): Promise<HardwareInfo> {
  const res = await runJsonExe<Omit<HardwareInfo, 'nativeActive' | 'rustActive'>>(resolveCliPath(), ['--probe']);
  const rustActive = isRustEngineReady();
  if (res && res.ok) {
    return { ...res, nativeActive: true, rustActive };
  }
  return { ...getFallbackHardwareInfo(), rustActive };
}

export async function sampleTelemetry(gamePid = 0): Promise<LiveTelemetry> {
  const args = gamePid > 0 ? ['--telemetry', String(gamePid)] : ['--telemetry'];
  const res = await runJsonExe<Omit<LiveTelemetry, 'sampledAtMs'>>(resolveCliPath(), args, 4000);
  if (res && res.ok) {
    return { ...res, sampledAtMs: Date.now() };
  }
  const totalRamMb = Math.floor(os.totalmem() / (1024 * 1024));
  const availRamMb = Math.floor(os.freemem() / (1024 * 1024));
  return {
    ok: true,
    cpuLoadPct: 0,
    totalRamMb,
    availRamMb,
    usedRamMb: Math.max(0, totalRamMb - availRamMb),
    gamePid,
    gameRamMb: 0,
    timerResUs: 0,
    sampledAtMs: Date.now(),
  };
}

export async function setGpuHighPerf(exePath: string): Promise<boolean> {
  if (!exePath) return false;
  const res = await runJsonExe<{ ok: boolean }>(resolveCliPath(), ['--gpu-pref', exePath]);
  return Boolean(res?.ok);
}

export async function setDisableFso(exePath: string): Promise<boolean> {
  if (!exePath) return false;
  const res = await runJsonExe<{ ok: boolean }>(resolveCliPath(), ['--disable-fso', exePath]);
  return Boolean(res?.ok);
}

export async function trimPid(pid: number): Promise<boolean> {
  if (!pid || pid <= 0) return false;
  const res = await runJsonExe<{ ok: boolean }>(resolveCliPath(), ['--trim-pid', String(pid)]);
  return Boolean(res?.ok);
}

export async function trimMultiplePids(pids: number[]): Promise<number> {
  const valid = [...new Set(pids.filter((p) => Number.isFinite(p) && p > 0))];
  if (valid.length === 0) return 0;
  const res = await runJsonExe<{ ok: boolean; trimmed?: number }>(resolveCliPath(), ['--trim-pids', valid.join(',')]);
  return res?.trimmed ?? 0;
}

export function attachGameBooster(
  gamePid: number,
  opts: Pick<
    BoostSettings,
    'highPriority' | 'pinPCores' | 'timerResolution1ms' | 'highPerfPowerPlan' | 'trimLauncherMemory'
  >,
  launcherPids: number[],
): ChildProcess | null {
  const cli = resolveCliPath();
  if (!cli || !gamePid || gamePid <= 0) return null;

  const args = ['--boost-pid', String(gamePid), '--wait'];
  if (opts.highPriority) args.push('--high-priority');
  if (opts.pinPCores) args.push('--pcores');
  if (opts.timerResolution1ms) args.push('--timer1ms');
  if (opts.highPerfPowerPlan) args.push('--power-high');
  const validPids = [...new Set(launcherPids.filter((p) => p > 0))];
  if (opts.trimLauncherMemory && validPids.length > 0) {
    args.push('--trim-pids', validPids.join(','));
  }

  try {
    const child = spawn(cli, args, {
      windowsHide: true,
      stdio: 'ignore',
      detached: false,
    });
    child.unref();
    return child;
  } catch {
    return null;
  }
}

export interface HashBatchResult {
  ok: boolean;
  total: number;
  matched: number;
  failed: number;
  mismatches: string[];
}

export async function verifySha1Batch(
  entries: Array<{ expectedSha1: string; filePath: string }>,
  threads = 6,
): Promise<HashBatchResult | null> {
  // Prefer Rayon multi-threaded Rust verifier when available
  const rustRes = await rustVerifyHashBatch(
    entries.map((e) => ({ expected: e.expectedSha1, filePath: e.filePath })),
    'sha1',
  );
  if (rustRes) return rustRes;

  const cli = resolveCliPath();
  if (!cli || entries.length === 0) return null;

  const tmpManifest = path.join(os.tmpdir(), `vie-sha1-${process.pid}-${Date.now()}.tsv`);
  const content = entries.map((e) => `${e.expectedSha1.toLowerCase()}\t${e.filePath}`).join('\n') + '\n';
  fs.writeFileSync(tmpManifest, content, 'utf-8');
  try {
    return await runJsonExe<HashBatchResult>(
      cli,
      ['--verify-sha1', tmpManifest, '--threads', String(threads)],
      30000,
    );
  } finally {
    try {
      fs.unlinkSync(tmpManifest);
    } catch {
      // ignore
    }
  }
}

/* ==================== Rust Engine Bridge ==================== */

export async function rustVerifyHashBatch(
  entries: Array<{ expected: string; filePath: string }>,
  algo: 'sha1' | 'sha512' = 'sha1',
): Promise<HashBatchResult | null> {
  const exe = resolveRustCliPath();
  if (!exe || entries.length === 0) return null;

  const tmpManifest = path.join(os.tmpdir(), `vie-rhash-${process.pid}-${Date.now()}.tsv`);
  const content = entries.map((e) => `${e.expected.toLowerCase()}\t${e.filePath}`).join('\n') + '\n';
  fs.writeFileSync(tmpManifest, content, 'utf-8');
  try {
    return await runJsonExe<HashBatchResult>(exe, ['--verify-hash', tmpManifest, '--algo', algo], 60000);
  } finally {
    try {
      fs.unlinkSync(tmpManifest);
    } catch {
      // ignore
    }
  }
}

export async function rustExtractZip(
  zipPath: string,
  destDir: string,
  skipMetaInf = false,
): Promise<{ ok: boolean; extractedFiles: number } | null> {
  const exe = resolveRustCliPath();
  if (!exe) return null;
  const args = ['--extract-zip', zipPath, destDir];
  if (skipMetaInf) args.push('--skip-meta-inf');
  return runJsonExe<{ ok: boolean; extractedFiles: number }>(exe, args, 120000);
}

export interface RustServersReport {
  ok: boolean;
  lastServer?: string;
  logLatestServer?: string;
  logMtimeMs?: number;
  savedServers: Array<{
    name: string;
    ip: string;
    icon?: string;
    acceptTextures?: boolean;
  }>;
}

export async function rustParseServers(gameDir: string): Promise<RustServersReport | null> {
  const exe = resolveRustCliPath();
  if (!exe) return null;
  return runJsonExe<RustServersReport>(exe, ['--parse-servers', gameDir], 10000);
}

export async function rustTuneInGameFps(
  gameDir: string,
  preset: BoostPreset,
  restore = false,
): Promise<FpsTuneReport> {
  const exe = resolveRustCliPath();
  const args = ['--tune-fps', gameDir];
  if (restore) {
    args.push('--restore');
  } else {
    args.push('--preset', preset);
  }
  const res = await runJsonExe<FpsTuneReport>(exe, args, 10000);
  if (res) return res;
  return {
    ok: false,
    preset,
    optionsTuned: false,
    sodiumTuned: false,
    hasBackup: false,
    restored: false,
    appliedKeys: [],
  };
}

export async function rustInspectInGameFps(gameDir: string): Promise<FpsTuneReport> {
  const exe = resolveRustCliPath();
  const res = await runJsonExe<FpsTuneReport>(exe, ['--tune-fps', gameDir, '--inspect'], 8000);
  if (res) return res;
  return {
    ok: false,
    preset: 'inspect',
    optionsTuned: false,
    sodiumTuned: false,
    hasBackup: false,
    restored: false,
    appliedKeys: [],
  };
}

export function getNativeCliPathForTests(): string | null {
  return resolveCliPath();
}

export function getRustCliPathForTests(): string | null {
  return resolveRustCliPath();
}
