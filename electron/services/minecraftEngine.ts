import { execFile, spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  AccountProfile,
  ConsoleLine,
  InstanceConfig,
  JavaRuntimeInfo,
  LaunchProgress,
  MinecraftVersionItem,
} from '@shared/types';
import { refreshMicrosoftAccount } from './authService';
import { synthesizeJvmArgs } from './fpsOptimizer';
import {
  attachGameBooster,
  probeHardware,
  rustExtractZip,
  rustParseServers,
  rustTuneInGameFps,
  setDisableFso,
  setGpuHighPerf,
  verifySha1Batch,
} from './nativeBridge';
import { recordServerPlayed } from './serverPingService';
import {
  getAccountSecrets,
  loadAccountsMeta,
  loadInstances,
  loadSettings,
  saveInstances,
} from './storageService';
import { trMain } from './i18nMain';
import { app } from 'electron';

const MOJANG_MANIFEST_URL = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const FABRIC_META_URL = 'https://meta.fabricmc.net/v2';
const RESOURCES_BASE_URL = 'https://resources.download.minecraft.net';
const AUTHLIB_INJECTOR_URL = 'https://authlib-injector.yushi.moe/artifact/latest.json';

interface LaunchCallbacks {
  onProgress: (p: LaunchProgress) => void;
  onConsole: (line: ConsoleLine) => void;
  onStateChange?: (runningInstanceId: string | null) => void;
}

interface VersionRule {
  action: 'allow' | 'disallow';
  os?: { name?: string; arch?: string };
}

interface VersionLibrary {
  name: string;
  url?: string;
  rules?: VersionRule[];
  downloads?: {
    artifact?: { path: string; sha1?: string; size?: number; url: string };
    classifiers?: Record<string, { path: string; sha1?: string; size?: number; url: string }>;
  };
  natives?: Record<string, string>;
}

interface VersionJson {
  id: string;
  inheritsFrom?: string;
  mainClass: string;
  assets?: string;
  assetIndex?: { id: string; sha1?: string; size?: number; url: string };
  downloads?: { client?: { sha1?: string; size?: number; url: string } };
  libraries: VersionLibrary[];
  arguments?: {
    game?: Array<string | { rules?: VersionRule[]; value: string | string[] }>;
    jvm?: Array<string | { rules?: VersionRule[]; value: string | string[] }>;
  };
  minecraftArguments?: string;
}

let runningChild: ChildProcess | null = null;
let runningBooster: ChildProcess | null = null;
let runningInstanceId: string | null = null;
let consoleSeq = 1;

function nowTimeStr(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

function makeConsoleLine(level: ConsoleLine['level'], text: string): ConsoleLine {
  return { id: consoleSeq++, timestamp: nowTimeStr(), level, text };
}

function getSharedGameDataDir(): string {
  const dir = path.join(app.getPath('userData'), 'mc-shared');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function currentOsRuleName(): string {
  if (process.platform === 'win32') return 'windows';
  if (process.platform === 'darwin') return 'osx';
  return 'linux';
}

function rulesAllow(rules?: VersionRule[]): boolean {
  if (!rules || rules.length === 0) return true;
  const osName = currentOsRuleName();
  const isArm = process.arch === 'arm64';
  let allowed = false;
  for (const r of rules) {
    let matches = true;
    if (r.os?.name && r.os.name !== osName) matches = false;
    if (r.os?.arch) {
      if (r.os.arch === 'arm64' && !isArm) matches = false;
      if ((r.os.arch === 'x86_64' || r.os.arch === 'x64') && isArm) matches = false;
    }
    if (matches) {
      allowed = r.action === 'allow';
    }
  }
  return allowed;
}

function mavenNameToPath(coord: string): string {
  const parts = coord.split(':');
  const group = parts[0].replace(/\./g, '/');
  const artifact = parts[1];
  const version = parts[2];
  const classifier = parts[3];
  const file = classifier ? `${artifact}-${version}-${classifier}.jar` : `${artifact}-${version}.jar`;
  return `${group}/${artifact}/${version}/${file}`;
}

async function downloadFile(url: string, dest: string, expectedSha1?: string): Promise<void> {
  if (fs.existsSync(dest)) {
    if (!expectedSha1) return;
    const existingHash = crypto.createHash('sha1').update(fs.readFileSync(dest)).digest('hex');
    if (existingHash.toLowerCase() === expectedSha1.toLowerCase()) return;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(trMain(`Tải thất bại (${res.status}): ${url}`, `Download failed (${res.status}): ${url}`));
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (expectedSha1) {
    const hash = crypto.createHash('sha1').update(buf).digest('hex');
    if (hash.toLowerCase() !== expectedSha1.toLowerCase()) {
      throw new Error(
        trMain(
          `Sai lệch SHA-1 khi tải ${path.basename(dest)}`,
          `SHA-1 checksum mismatch for ${path.basename(dest)}`,
        ),
      );
    }
  }
  const tmp = `${dest}.tmp`;
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, dest);
}

async function runPool<T>(items: T[], concurrency: number, worker: (item: T, idx: number) => Promise<void>): Promise<void> {
  let cursor = 0;
  const count = Math.max(1, Math.min(concurrency, items.length));
  const tasks = Array.from({ length: count }, async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) break;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(tasks);
}

async function extractZip(archivePath: string, destDir: string, skipMetaInf = false): Promise<void> {
  fs.mkdirSync(destDir, { recursive: true });
  // Prefer ultra-fast Rust ZIP/JAR extractor
  const rustRes = await rustExtractZip(archivePath, destDir, skipMetaInf);
  if (rustRes?.ok) {
    return;
  }
  return new Promise((resolve, reject) => {
    execFile('tar', ['-xf', archivePath, '-C', destDir], { windowsHide: true }, (err) => {
      if (!err) {
        resolve();
        return;
      }
      if (process.platform === 'win32') {
        execFile(
          'powershell.exe',
          [
            '-NoProfile',
            '-Command',
            `Expand-Archive -LiteralPath '${archivePath.replace(/'/g, "''")}' -DestinationPath '${destDir.replace(/'/g, "''")}' -Force`,
          ],
          { windowsHide: true },
          (psErr) => {
            if (psErr) reject(psErr);
            else resolve();
          },
        );
      } else {
        reject(err);
      }
    });
  });
}

function parseJavaVersion(binPath: string): Promise<JavaRuntimeInfo | null> {
  return new Promise((resolve) => {
    execFile(binPath, ['-version'], { timeout: 5000, windowsHide: true }, (_err, stdout, stderr) => {
      const out = `${stdout ?? ''}\n${stderr ?? ''}`;
      const m = out.match(/version\s+"([^"]+)"/);
      if (!m) {
        resolve(null);
        return;
      }
      const ver = m[1];
      const parts = ver.split('.');
      let major = Number.parseInt(parts[0], 10);
      if (major === 1 && parts.length > 1) {
        major = Number.parseInt(parts[1], 10);
      }
      if (!Number.isFinite(major)) {
        resolve(null);
        return;
      }
      const vendor = /temurin|adoptium/i.test(out)
        ? 'Eclipse Temurin'
        : /zulu/i.test(out)
          ? 'Azul Zulu'
          : /corretto/i.test(out)
            ? 'Amazon Corretto'
            : 'OpenJDK';
      resolve({
        path: binPath,
        majorVersion: major,
        versionString: ver,
        vendor,
        source: binPath.includes(getSharedGameDataDir()) ? 'managed' : 'system',
      });
    });
  });
}

export async function detectJavaRuntimes(): Promise<JavaRuntimeInfo[]> {
  const exe = process.platform === 'win32' ? 'java.exe' : 'java';
  const candidates = new Set<string>();

  const custom = loadSettings().customJavaPath.trim();
  if (custom) candidates.add(custom);
  if (process.env.JAVA_HOME) candidates.add(path.join(process.env.JAVA_HOME, 'bin', exe));

  // Managed runtimes
  const managedDir = path.join(getSharedGameDataDir(), 'runtimes');
  if (fs.existsSync(managedDir)) {
    for (const entry of fs.readdirSync(managedDir)) {
      candidates.add(path.join(managedDir, entry, 'bin', exe));
      // Adoptium zips often extract one nested folder
      const nested = path.join(managedDir, entry);
      if (fs.statSync(nested).isDirectory()) {
        for (const sub of fs.readdirSync(nested)) {
          candidates.add(path.join(nested, sub, 'bin', exe));
        }
      }
    }
  }

  // Common system locations
  const scanRoots =
    process.platform === 'win32'
      ? [
          path.join(os.homedir(), '.jdks'),
          'C:\\Program Files\\Eclipse Adoptium',
          'C:\\Program Files\\Java',
          'C:\\Program Files\\Zulu',
          'C:\\Program Files\\Microsoft',
        ]
      : ['/usr/lib/jvm', '/usr/lib64/jvm', path.join(os.homedir(), '.sdkman', 'candidates', 'java'), '/Library/Java/JavaVirtualMachines', '/opt/homebrew/opt', '/usr/local/opt'];

  for (const root of scanRoots) {
    if (!fs.existsSync(root)) continue;
    try {
      for (const entry of fs.readdirSync(root)) {
        candidates.add(path.join(root, entry, 'bin', exe));
        candidates.add(path.join(root, entry, 'Contents', 'Home', 'bin', exe));
        const subDir = path.join(root, entry);
        if (fs.statSync(subDir).isDirectory()) {
          for (const inner of fs.readdirSync(subDir)) {
            candidates.add(path.join(subDir, inner, 'bin', exe));
          }
        }
      }
    } catch {
      // ignore permission errors
    }
  }

  const results: JavaRuntimeInfo[] = [];
  const seen = new Set<string>();
  for (const bin of candidates) {
    const norm = path.normalize(bin);
    if (seen.has(norm) || !fs.existsSync(norm)) continue;
    seen.add(norm);
    const info = await parseJavaVersion(norm);
    if (info) results.push(info);
  }
  return results.sort((a, b) => b.majorVersion - a.majorVersion);
}

export async function installTemurinJava(majorVersion: number): Promise<JavaRuntimeInfo> {
  const osSlug = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
  const archSlug = process.arch === 'arm64' ? 'aarch64' : 'x64';
  const apiUrl = `https://api.adoptium.net/v3/binary/latest/${majorVersion}/ga/${osSlug}/${archSlug}/jdk/hotspot/normal/eclipse`;

  const runtimesDir = path.join(getSharedGameDataDir(), 'runtimes');
  const destDir = path.join(runtimesDir, `temurin-${majorVersion}`);
  const tmpArchive = path.join(os.tmpdir(), `vie-temurin-${majorVersion}-${Date.now()}.zip`);

  const res = await fetch(apiUrl);
  if (!res.ok) {
    throw new Error(
      trMain(
        `Không thể tải Eclipse Temurin Java ${majorVersion} (HTTP ${res.status}).`,
        `Unable to download Eclipse Temurin Java ${majorVersion} (HTTP ${res.status}).`,
      ),
    );
  }
  fs.writeFileSync(tmpArchive, Buffer.from(await res.arrayBuffer()));
  try {
    fs.rmSync(destDir, { recursive: true, force: true });
    await extractZip(tmpArchive, destDir);
  } finally {
    try {
      fs.unlinkSync(tmpArchive);
    } catch {
      // ignore
    }
  }

  const found = await detectJavaRuntimes();
  const match = found.find((r) => r.majorVersion === majorVersion && r.path.startsWith(destDir));
  if (!match) {
    throw new Error(
      trMain(
        `Giải nén Java ${majorVersion} xong nhưng không tìm thấy tệp thực thi.`,
        `Extracted Java ${majorVersion}, but could not locate executable.`,
      ),
    );
  }
  return match;
}

export async function fetchMinecraftVersions(): Promise<MinecraftVersionItem[]> {
  const cacheFile = path.join(getSharedGameDataDir(), 'version_manifest_v2.json');
  try {
    const res = await fetch(MOJANG_MANIFEST_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      versions: Array<{ id: string; type: MinecraftVersionItem['type']; releaseTime: string }>;
    };
    fs.writeFileSync(cacheFile, JSON.stringify(data), 'utf-8');
    return data.versions.filter((v) => v.type === 'release').slice(0, 60);
  } catch {
    if (fs.existsSync(cacheFile)) {
      const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf-8')) as {
        versions: MinecraftVersionItem[];
      };
      return cached.versions.filter((v) => v.type === 'release').slice(0, 60);
    }
    return [
      { id: '1.21.11', type: 'release', releaseTime: '2026-01-01T00:00:00+00:00' },
      { id: '1.21.4', type: 'release', releaseTime: '2024-12-03T00:00:00+00:00' },
      { id: '1.21.1', type: 'release', releaseTime: '2024-08-08T00:00:00+00:00' },
      { id: '1.20.4', type: 'release', releaseTime: '2023-12-07T00:00:00+00:00' },
      { id: '1.20.1', type: 'release', releaseTime: '2023-06-12T00:00:00+00:00' },
    ];
  }
}

export async function fetchFabricLoaders(mcVersion: string): Promise<string[]> {
  const res = await fetch(`${FABRIC_META_URL}/versions/loader/${encodeURIComponent(mcVersion)}`);
  if (!res.ok) return [];
  const data = (await res.json()) as Array<{ loader: { version: string; stable: boolean } }>;
  return data.map((d) => d.loader.version).slice(0, 20);
}

function requiredJavaMajor(mcVersion: string): number {
  const parts = mcVersion.split('.').map((p) => Number.parseInt(p, 10));
  const minor = parts[1] ?? 21;
  const patch = parts[2] ?? 0;
  if (minor > 20 || (minor === 20 && patch >= 5)) return 21;
  if (minor >= 18) return 17;
  return 17;
}

async function ensureAuthlibInjectorJar(sharedDir: string): Promise<string> {
  const dest = path.join(sharedDir, 'authlib-injector.jar');
  if (fs.existsSync(dest)) return dest;
  const metaRes = await fetch(AUTHLIB_INJECTOR_URL);
  if (!metaRes.ok) {
    throw new Error(
      trMain('Không tải được thông tin authlib-injector.', 'Unable to download authlib-injector metadata.'),
    );
  }
  const meta = (await metaRes.json()) as { download_url: string };
  await downloadFile(meta.download_url, dest);
  return dest;
}

export function getRunningInstanceId(): string | null {
  return runningInstanceId;
}

export function getRunningGamePid(): number {
  return runningChild?.pid ?? 0;
}

export function stopRunningGame(): void {
  if (runningChild && !runningChild.killed) {
    try {
      runningChild.kill();
    } catch {
      // ignore
    }
  }
  if (runningBooster && !runningBooster.killed) {
    try {
      runningBooster.kill();
    } catch {
      // ignore
    }
  }
  runningChild = null;
  runningBooster = null;
  runningInstanceId = null;
}

export async function launchInstance(
  instanceId: string,
  callbacks: LaunchCallbacks,
  options?: { quickPlayServer?: string },
): Promise<{ ok: boolean; error?: string }> {
  if (runningChild) {
    return {
      ok: false,
      error: trMain(
        'Đang có một phiên Minecraft chạy. Hãy dừng trước khi khởi chạy phiên mới.',
        'A Minecraft session is already running. Stop it before starting a new one.',
      ),
    };
  }

  const inst = loadInstances().find((i) => i.id === instanceId);
  if (!inst) {
    return { ok: false, error: trMain('Không tìm thấy hồ sơ game.', 'Instance profile not found.') };
  }

  const settings = loadSettings();
  const sharedDir = getSharedGameDataDir();
  const librariesDir = path.join(sharedDir, 'libraries');
  const assetsDir = path.join(sharedDir, 'assets');
  const versionsDir = path.join(sharedDir, 'versions');
  const gameDir = path.join(settings.instancesDir, inst.id, '.minecraft');
  fs.mkdirSync(gameDir, { recursive: true });

  const emitProgress = (stage: LaunchProgress['stage'], message: string, percent: number, currentFile?: string) => {
    callbacks.onProgress({ instanceId: inst.id, stage, message, percent, currentFile });
  };
  const emitLog = (level: ConsoleLine['level'], text: string) => {
    callbacks.onConsole(makeConsoleLine(level, text));
  };

  try {
    // 1. Account & token refresh
    emitProgress('auth', trMain('Đang xác thực tài khoản...', 'Verifying account...'), 6);
    const accounts = loadAccountsMeta();
    let account: AccountProfile | undefined = accounts.find((a) => a.active) ?? accounts[0];
    if (!account) {
      throw new Error(
        trMain(
          'Chưa có tài khoản nào. Hãy thêm tài khoản Microsoft, mã phiên hoặc tài khoản ngoại tuyến trước khi chơi.',
          'No account configured. Add a Microsoft, Session Token, or Offline account first.',
        ),
      );
    }
    if (
      account.type === 'microsoft' &&
      (!account.tokenExpiresAt || account.tokenExpiresAt - Date.now() < 15 * 60 * 1000)
    ) {
      emitLog('system', trMain('Đang tự động làm mới phiên Microsoft...', 'Refreshing Microsoft session automatically...'));
      try {
        account = await refreshMicrosoftAccount(account.id);
      } catch (refreshErr) {
        const stillValid = Boolean(account.tokenExpiresAt && account.tokenExpiresAt > Date.now() + 60_000);
        if (!stillValid) {
          throw refreshErr;
        }
        emitLog(
          'warn',
          trMain(
            'Không thể làm mới phiên Microsoft ngay lúc này; tiếp tục dùng mã phiên hiện tại.',
            'Unable to refresh Microsoft session right now; continuing with current valid token.',
          ),
        );
      }
    }
    const secrets = getAccountSecrets(account.id);
    if (account.type !== 'offline' && (!secrets.accessToken || secrets.accessToken === '0')) {
      throw new Error(
        trMain(
          'Không tìm thấy mã phiên đăng nhập cho tài khoản này. Hãy đăng nhập lại trong mục Tài khoản.',
          'Missing stored access token for this account. Please sign in again on the Accounts page.',
        ),
      );
    }
    if (account.type === 'session_token' && account.tokenExpiresAt && account.tokenExpiresAt < Date.now()) {
      emitLog(
        'warn',
        trMain(
          'Mã phiên đang chọn đã hết hạn; máy chủ online có thể từ chối kết nối.',
          'Selected session token is expired; online servers may reject authentication.',
        ),
      );
    }
    const accessToken = secrets.accessToken ?? '0';

    // 2. Java runtime
    const needJava = requiredJavaMajor(inst.mcVersion);
    emitProgress('java', trMain(`Đang tìm kiếm Java ${needJava}...`, `Locating Java ${needJava}...`), 14);
    let runtimes = await detectJavaRuntimes();
    let javaInfo =
      runtimes.find((r) => settings.customJavaPath && path.normalize(r.path) === path.normalize(settings.customJavaPath)) ??
      runtimes.find((r) => r.majorVersion === needJava) ??
      runtimes.find((r) => r.majorVersion >= needJava);
    if (!javaInfo) {
      emitProgress('java', trMain(`Đang tải Eclipse Temurin Java ${needJava}...`, `Downloading Eclipse Temurin Java ${needJava}...`), 18);
      emitLog(
        'system',
        trMain(
          `Không tìm thấy Java ${needJava}, đang tải tự động từ Eclipse Adoptium...`,
          `Java ${needJava} not found; downloading automatically from Eclipse Adoptium...`,
        ),
      );
      javaInfo = await installTemurinJava(needJava);
    }
    emitLog(
      'system',
      trMain(
        `Sử dụng Java ${javaInfo.versionString} (${javaInfo.vendor}): ${javaInfo.path}`,
        `Using Java ${javaInfo.versionString} (${javaInfo.vendor}): ${javaInfo.path}`,
      ),
    );

    // 3. Manifest & Fabric profile merge
    emitProgress(
      'manifest',
      trMain(`Đang tải cấu hình Minecraft ${inst.mcVersion}...`, `Fetching Minecraft ${inst.mcVersion} manifest...`),
      26,
    );
    const manifestRes = await fetch(MOJANG_MANIFEST_URL);
    if (!manifestRes.ok) {
      throw new Error(
        trMain(
          `Không tải được danh sách phiên bản (HTTP ${manifestRes.status}).`,
          `Unable to fetch version manifest (HTTP ${manifestRes.status}).`,
        ),
      );
    }
    const manifest = (await manifestRes.json()) as {
      versions: Array<{ id: string; url: string; sha1?: string }>;
    };
    const metaEntry = manifest.versions.find((v) => v.id === inst.mcVersion);
    if (!metaEntry) {
      throw new Error(
        trMain(`Không tìm thấy phiên bản Minecraft ${inst.mcVersion}.`, `Minecraft version ${inst.mcVersion} not found.`),
      );
    }

    const vanillaJsonPath = path.join(versionsDir, inst.mcVersion, `${inst.mcVersion}.json`);
    await downloadFile(metaEntry.url, vanillaJsonPath, metaEntry.sha1);
    const vanillaJson = JSON.parse(fs.readFileSync(vanillaJsonPath, 'utf-8')) as VersionJson;

    let mergedLibs: VersionLibrary[] = [...vanillaJson.libraries];
    let mainClass = vanillaJson.mainClass;
    let fabricVersionUsed = inst.fabricVersion;

    if (inst.loader === 'fabric') {
      emitProgress(
        'manifest',
        trMain(`Đang tải hồ sơ Fabric cho ${inst.mcVersion}...`, `Fetching Fabric profile for ${inst.mcVersion}...`),
        32,
      );
      const loaders = fabricVersionUsed ? [fabricVersionUsed] : await fetchFabricLoaders(inst.mcVersion);
      if (!loaders.length) {
        throw new Error(
          trMain(
            `Chưa có Fabric Loader hỗ trợ Minecraft ${inst.mcVersion}.`,
            `No Fabric Loader build found for Minecraft ${inst.mcVersion}.`,
          ),
        );
      }
      fabricVersionUsed = loaders[0];
      const profileUrl = `${FABRIC_META_URL}/versions/loader/${encodeURIComponent(inst.mcVersion)}/${encodeURIComponent(fabricVersionUsed)}/profile/json`;
      const profRes = await fetch(profileUrl);
      if (!profRes.ok) {
        throw new Error(
          trMain(
            `Tải hồ sơ Fabric thất bại (HTTP ${profRes.status}).`,
            `Failed to fetch Fabric profile (HTTP ${profRes.status}).`,
          ),
        );
      }
      const fabricJson = (await profRes.json()) as VersionJson;
      mainClass = fabricJson.mainClass;
      mergedLibs = [...fabricJson.libraries, ...vanillaJson.libraries];
    }

    // 4. Client JAR + libraries
    const clientJarPath = path.join(versionsDir, inst.mcVersion, `${inst.mcVersion}.jar`);
    if (vanillaJson.downloads?.client) {
      emitProgress(
        'libraries',
        trMain(`Đang tải tệp trò chơi Minecraft ${inst.mcVersion}...`, `Downloading Minecraft ${inst.mcVersion} client...`),
        38,
        `${inst.mcVersion}.jar`,
      );
      await downloadFile(
        vanillaJson.downloads.client.url,
        clientJarPath,
        vanillaJson.downloads.client.sha1,
      );
    }

    const classpathEntries: string[] = [];
    const nativeJars: string[] = [];
    const libTasks: Array<{ url: string; dest: string; sha1?: string; isNative: boolean }> = [];
    const seenLibPaths = new Set<string>();
    const seenArtifactCoords = new Set<string>();

    const getArtifactKey = (coord?: string): string | null => {
      if (!coord) return null;
      const parts = coord.split(':');
      if (parts.length < 3) return null;
      return parts.length >= 4 ? `${parts[0]}:${parts[1]}:${parts[3]}` : `${parts[0]}:${parts[1]}`;
    };

    for (const lib of mergedLibs) {
      if (!rulesAllow(lib.rules)) continue;
      const artKey = getArtifactKey(lib.name);
      if (artKey && seenArtifactCoords.has(artKey)) {
        // Keep earlier entry (Fabric libraries take precedence over Vanilla duplicates)
        continue;
      }
      if (lib.downloads?.artifact) {
        const dest = path.join(librariesDir, lib.downloads.artifact.path);
        if (!seenLibPaths.has(dest)) {
          seenLibPaths.add(dest);
          if (artKey) seenArtifactCoords.add(artKey);
          libTasks.push({
            url: lib.downloads.artifact.url,
            dest,
            sha1: lib.downloads.artifact.sha1,
            isNative: false,
          });
          classpathEntries.push(dest);
        }
      } else if (lib.name) {
        const rel = mavenNameToPath(lib.name);
        const dest = path.join(librariesDir, rel);
        const base = lib.url ?? 'https://libraries.minecraft.net/';
        const fullUrl = `${base.replace(/\/+$/, '')}/${rel}`;
        if (!seenLibPaths.has(dest)) {
          seenLibPaths.add(dest);
          if (artKey) seenArtifactCoords.add(artKey);
          libTasks.push({ url: fullUrl, dest, isNative: false });
          classpathEntries.push(dest);
        }
      }
      const nativeKey = lib.natives?.[currentOsRuleName()];
      if (nativeKey && lib.downloads?.classifiers?.[nativeKey]) {
        const cls = lib.downloads.classifiers[nativeKey];
        const dest = path.join(librariesDir, cls.path);
        libTasks.push({ url: cls.url, dest, sha1: cls.sha1, isNative: true });
        nativeJars.push(dest);
      }
    }

    let libDone = 0;
    await runPool(libTasks, 12, async (task) => {
      await downloadFile(task.url, task.dest, task.sha1);
      libDone++;
      if (libDone % 5 === 0 || libDone === libTasks.length) {
        const pct = 40 + Math.round((libDone / Math.max(1, libTasks.length)) * 28);
        emitProgress(
          'libraries',
          trMain(
            `Đang tải thư viện (${libDone}/${libTasks.length})...`,
            `Downloading libraries (${libDone}/${libTasks.length})...`,
          ),
          pct,
          path.basename(task.dest),
        );
      }
    });

    // Verify libraries fast in C11 native core if manifest has SHA-1
    const verifyList = libTasks
      .filter((t) => t.sha1 && fs.existsSync(t.dest))
      .map((t) => ({ expectedSha1: t.sha1!, filePath: t.dest }));
    if (verifyList.length > 0) {
      const vr = await verifySha1Batch(verifyList, 6);
      if (vr && vr.failed > 0) {
        emitLog(
          'warn',
          trMain(
            `C11 SHA-1 phát hiện ${vr.failed} tệp lệch mã kiểm tra, đang tải lại...`,
            `C11 SHA-1 detected ${vr.failed} mismatched files; re-downloading...`,
          ),
        );
        for (const task of libTasks) {
          if (!task.sha1 || !fs.existsSync(task.dest)) continue;
          const actual = crypto.createHash('sha1').update(fs.readFileSync(task.dest)).digest('hex');
          if (actual.toLowerCase() !== task.sha1.toLowerCase()) {
            try {
              fs.unlinkSync(task.dest);
            } catch {
              // ignore
            }
            await downloadFile(task.url, task.dest, task.sha1);
          }
        }
      } else if (vr) {
        emitLog(
          'system',
          trMain(
            `Đã xác minh SHA-1 song song bằng C11: ${vr.matched}/${vr.total} thư viện hợp lệ.`,
            `Verified SHA-1 in parallel via C11: ${vr.matched}/${vr.total} libraries valid.`,
          ),
        );
      }
    }

    // 5. Assets
    const assetIndexId = vanillaJson.assetIndex?.id ?? vanillaJson.assets ?? inst.mcVersion;
    if (vanillaJson.assetIndex) {
      emitProgress('assets', trMain('Đang tải chỉ mục tài nguyên...', 'Downloading asset index...'), 70);
      const indexFile = path.join(assetsDir, 'indexes', `${assetIndexId}.json`);
      await downloadFile(vanillaJson.assetIndex.url, indexFile, vanillaJson.assetIndex.sha1);
      const indexJson = JSON.parse(fs.readFileSync(indexFile, 'utf-8')) as {
        objects: Record<string, { hash: string; size: number }>;
      };
      const entries = Object.values(indexJson.objects);
      const missingEntries = entries.filter((e) => {
        const sub = e.hash.slice(0, 2);
        return !fs.existsSync(path.join(assetsDir, 'objects', sub, e.hash));
      });
      if (missingEntries.length > 0) {
        let aDone = 0;
        await runPool(missingEntries, 16, async (entry) => {
          const sub = entry.hash.slice(0, 2);
          const dest = path.join(assetsDir, 'objects', sub, entry.hash);
          const url = `${RESOURCES_BASE_URL}/${sub}/${entry.hash}`;
          await downloadFile(url, dest, entry.hash);
          aDone++;
          if (aDone % 40 === 0 || aDone === missingEntries.length) {
            const pct = 72 + Math.round((aDone / Math.max(1, missingEntries.length)) * 18);
            emitProgress(
              'assets',
              trMain(
                `Đang tải tài nguyên game (${aDone}/${missingEntries.length})...`,
                `Downloading game assets (${aDone}/${missingEntries.length})...`,
              ),
              pct,
            );
          }
        });
      }
    }

    // 6. Extract native libraries via Rust engine (fallback tar)
    emitProgress('natives', trMain('Đang giải nén thư viện đồ họa...', 'Extracting native graphics libraries...'), 92);
    const nativesDir = path.join(versionsDir, inst.mcVersion, 'natives');
    fs.mkdirSync(nativesDir, { recursive: true });
    for (const nJar of nativeJars) {
      if (fs.existsSync(nJar)) {
        await extractZip(nJar, nativesDir, true);
      }
    }

    // 7. Hardware boost + JVM flags
    const hw = await probeHardware();
    if (settings.boost.gpuHighPerf) {
      await setGpuHighPerf(javaInfo.path);
    }
    if (settings.boost.disableFullscreenOpt) {
      await setDisableFso(javaInfo.path);
    }

    const effectiveBoost = {
      ...settings.boost,
      ramMb: inst.ramMb || settings.boost.ramMb,
      preset: inst.boostPreset || settings.boost.preset,
      customJvmArgs: inst.customJvmArgs || settings.boost.customJvmArgs,
    };
    if (effectiveBoost.autoTuneOnLaunch !== false) {
      try {
        const tuned = await rustTuneInGameFps(gameDir, effectiveBoost.preset, false);
        if (tuned.ok) {
          emitLog(
            'system',
            trMain(
              `Đã tự động tối ưu ${tuned.configsTuned?.length ?? tuned.appliedKeys.length} tệp cấu hình FPS (${effectiveBoost.preset}).`,
              `Auto-tuned ${tuned.configsTuned?.length ?? tuned.appliedKeys.length} FPS config files (${effectiveBoost.preset}).`,
            ),
          );
        }
      } catch {
        // non-fatal
      }
    }
    const jvmArgs = synthesizeJvmArgs(hw, effectiveBoost, javaInfo.majorVersion);

    if (process.platform === 'darwin') {
      jvmArgs.unshift('-XstartOnFirstThread');
    }

    if (account.type === 'authlib' && account.authServerUrl) {
      const injectorJar = await ensureAuthlibInjectorJar(sharedDir);
      jvmArgs.push(`-javaagent:${injectorJar}=${account.authServerUrl}`);
    }

    const cpSep = process.platform === 'win32' ? ';' : ':';
    classpathEntries.push(clientJarPath);

    jvmArgs.push(
      `-Djava.library.path=${nativesDir}`,
      `-Dminecraft.launcher.brand=VieLauncher`,
      `-Dminecraft.launcher.version=${app.getVersion()}`,
      '-cp',
      classpathEntries.join(cpSep),
      mainClass,
    );

    const userType = account.type === 'offline' ? 'legacy' : account.type === 'authlib' ? 'mojang' : 'msa';
    const gameArgs: string[] = [
      '--username', account.username,
      '--version', inst.loader === 'fabric' ? `fabric-${fabricVersionUsed}-${inst.mcVersion}` : inst.mcVersion,
      '--gameDir', gameDir,
      '--assetsDir', assetsDir,
      '--assetIndex', assetIndexId,
      '--uuid', account.uuid,
      '--accessToken', accessToken,
      '--userType', userType,
      '--versionType', 'release',
      '--width', String(inst.resolutionWidth || settings.defaultWidth),
      '--height', String(inst.resolutionHeight || settings.defaultHeight),
    ];

    const qpServer = options?.quickPlayServer?.trim();
    if (qpServer) {
      const parts = inst.mcVersion.split('.').map((p) => Number.parseInt(p, 10));
      const minor = parts[1] ?? 21;
      if (minor >= 20) {
        gameArgs.push('--quickPlayMultiplayer', qpServer);
      } else {
        const idx = qpServer.lastIndexOf(':');
        if (idx > 0) {
          gameArgs.push('--server', qpServer.slice(0, idx), '--port', qpServer.slice(idx + 1));
        } else {
          gameArgs.push('--server', qpServer, '--port', '25565');
        }
      }
      recordServerPlayed(qpServer, qpServer, inst.id);
    }

    emitProgress(
      'launching',
      trMain(
        'Đang khởi chạy Minecraft với nhân tăng tốc C11 + Rust...',
        'Launching Minecraft with C11 + Rust acceleration...',
      ),
      96,
    );
    emitLog(
      'system',
      trMain(
        `Khởi chạy ${inst.name} (${inst.mcVersion} / ${inst.loader}) với tài khoản ${account.username}.`,
        `Launching ${inst.name} (${inst.mcVersion} / ${inst.loader}) as ${account.username}.`,
      ),
    );
    emitLog(
      'system',
      trMain(`Cờ JVM: ${jvmArgs.slice(0, 8).join(' ')} ...`, `JVM flags: ${jvmArgs.slice(0, 8).join(' ')} ...`),
    );

    const childEnv: NodeJS.ProcessEnv = { ...process.env };
    if (effectiveBoost.gpuDriverEnv !== false) {
      childEnv.__GL_THREADED_OPTIMIZATIONS = '1';
      childEnv.__GL_SHADER_DISK_CACHE = '1';
      childEnv.__GL_SHADER_DISK_CACHE_SKIP_CLEANUP = '1';
      childEnv.MESA_GLTHREAD = 'true';
      childEnv.vblank_mode = '0';
    }

    const useGameMode =
      process.platform === 'linux' &&
      effectiveBoost.highPriority &&
      fs.existsSync('/usr/bin/gamemoderun');
    const spawnCmd = useGameMode ? '/usr/bin/gamemoderun' : javaInfo.path;
    const spawnArgs = useGameMode
      ? [javaInfo.path, ...jvmArgs, ...gameArgs]
      : [...jvmArgs, ...gameArgs];
    if (useGameMode) {
      emitLog(
        'system',
        trMain(
          'Đã kích hoạt Feral GameMode (/usr/bin/gamemoderun) cho Minecraft.',
          'Enabled Feral GameMode (/usr/bin/gamemoderun) for Minecraft.',
        ),
      );
    }

    const child = spawn(spawnCmd, spawnArgs, {
      cwd: gameDir,
      env: childEnv,
      windowsHide: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    runningChild = child;
    runningInstanceId = inst.id;
    callbacks.onStateChange?.(inst.id);

    const startTimeMs = Date.now();
    const updatedList = loadInstances().map((x) =>
      x.id === inst.id ? { ...x, lastPlayedAt: startTimeMs } : x,
    );
    saveInstances(updatedList);

    if (child.pid) {
      const launcherPids = [process.pid, ...app.getAppMetrics().map((m) => m.pid)];
      runningBooster = attachGameBooster(child.pid, settings.boost, launcherPids);
      if (runningBooster) {
        emitLog(
          'system',
          trMain(
            `Nhân C11 đã gắn vào tiến trình PID ${child.pid} (HighPriority=${settings.boost.highPriority}, PCore=${settings.boost.pinPCores}, Timer1ms=${settings.boost.timerResolution1ms}, PowerHigh=${settings.boost.highPerfPowerPlan}).`,
            `C11 booster attached to PID ${child.pid} (HighPriority=${settings.boost.highPriority}, PCore=${settings.boost.pinPCores}, Timer1ms=${settings.boost.timerResolution1ms}, PowerHigh=${settings.boost.highPerfPowerPlan}).`,
          ),
        );
      }
    }

    const forwardChunk = (chunk: Buffer, defaultLevel: ConsoleLine['level']) => {
      const lines = chunk.toString('utf-8').split(/\r?\n/);
      for (const line of lines) {
        if (!line.trim()) continue;
        let level: ConsoleLine['level'] = defaultLevel;
        if (/\/ERROR|Exception|FATAL/i.test(line)) level = 'error';
        else if (/\/WARN/i.test(line)) level = 'warn';
        emitLog(level, line);
      }
    };

    child.stdout?.on('data', (chunk: Buffer) => forwardChunk(chunk, 'info'));
    child.stderr?.on('data', (chunk: Buffer) => forwardChunk(chunk, 'warn'));

    child.on('exit', (code) => {
      const mins = Math.max(1, Math.round((Date.now() - startTimeMs) / 60000));
      const next = loadInstances().map((x) =>
        x.id === inst.id ? { ...x, playTimeMinutes: (x.playTimeMinutes ?? 0) + mins } : x,
      );
      saveInstances(next);
      void rustParseServers(gameDir).then((rep) => {
        if (rep?.logLatestServer) {
          recordServerPlayed(rep.logLatestServer, rep.logLatestServer, inst.id);
        }
      });
      emitLog(
        'system',
        trMain(
          `Minecraft đã thoát (mã trạng thái: ${code ?? 'không rõ'}).`,
          `Minecraft exited (code: ${code ?? 'unknown'}).`,
        ),
      );
      runningChild = null;
      if (runningBooster && !runningBooster.killed) {
        try {
          runningBooster.kill();
        } catch {
          // ignore
        }
      }
      runningBooster = null;
      runningInstanceId = null;
      callbacks.onStateChange?.(null);
      emitProgress(
        'exited',
        trMain(`Phiên chơi đã kết thúc (mã ${code ?? 0}).`, `Session ended (code ${code ?? 0}).`),
        0,
      );
    });

    child.on('error', (err) => {
      emitLog(
        'error',
        trMain(
          `Không thể khởi chạy tiến trình Java: ${err.message}`,
          `Failed to start Java process: ${err.message}`,
        ),
      );
      runningChild = null;
      if (runningBooster && !runningBooster.killed) {
        try {
          runningBooster.kill();
        } catch {
          // ignore
        }
      }
      runningBooster = null;
      runningInstanceId = null;
      callbacks.onStateChange?.(null);
      emitProgress('error', err.message, 0);
    });

    emitProgress('running', trMain(`Đang chạy ${inst.name}`, `Running ${inst.name}`), 100);
    return { ok: true };
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : trMain('Lỗi không xác định khi khởi chạy Minecraft.', 'Unexpected error while launching Minecraft.');
    emitLog('error', msg);
    emitProgress('error', msg, 0);
    return { ok: false, error: msg };
  }
}
