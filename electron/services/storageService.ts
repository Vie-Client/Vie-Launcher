import { app, safeStorage } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  AccountProfile,
  InstanceConfig,
  LauncherSettings,
} from '@shared/types';

export interface AccountSecrets {
  accessToken?: string;
  refreshToken?: string;
  clientToken?: string;
  authServerUrl?: string;
}

type SecretMap = Record<string, AccountSecrets>;

const FALLBACK_ALGO = 'aes-256-gcm';

function getFallbackKey(): Buffer {
  const seed = `${os.hostname()}|${os.userInfo().username}|vie-launcher-oss-v1`;
  return crypto.createHash('sha256').update(seed).digest();
}

function getDataDir(): string {
  const dir = path.join(app.getPath('userData'), 'data');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getDefaultInstancesDir(): string {
  return path.join(app.getPath('userData'), 'instances');
}

export function getDefaultSettings(): LauncherSettings {
  return {
    language: 'vi',
    reduceMotion: false,
    showStartupSplash: true,
    soundTheme: 'apple',
    soundVolume: 0.55,
    defaultWidth: 1280,
    defaultHeight: 720,
    azureClientId: '',
    customJavaPath: '',
    instancesDir: getDefaultInstancesDir(),
    boost: {
      preset: 'competitive',
      highPriority: true,
      pinPCores: true,
      timerResolution1ms: true,
      gpuHighPerf: true,
      disableFullscreenOpt: true,
      highPerfPowerPlan: false,
      lwjglNoChecks: true,
      hideToTrayOnLaunch: false,
      trimLauncherMemory: true,
      ramMb: 4096,
      customJvmArgs: '',
      autoTuneOnLaunch: true,
      gpuDriverEnv: true,
    },
  };
}

function readJson<T>(filename: string, fallback: T): T {
  try {
    const file = path.join(getDataDir(), filename);
    if (!fs.existsSync(file)) return fallback;
    const raw = fs.readFileSync(file, 'utf-8').replace(/^\uFEFF/, '');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(filename: string, data: T): void {
  const file = path.join(getDataDir(), filename);
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, file);
}

export function loadSettings(): LauncherSettings {
  const defaults = getDefaultSettings();
  const saved = readJson<Partial<LauncherSettings>>('settings.json', {});
  return {
    ...defaults,
    ...saved,
    boost: {
      ...defaults.boost,
      ...(saved.boost ?? {}),
    },
  };
}

export function saveSettings(settings: LauncherSettings): void {
  writeJson('settings.json', settings);
}

export function loadInstances(): InstanceConfig[] {
  const items = readJson<InstanceConfig[]>('instances.json', []);
  if (items.length > 0) {
    let migrated = false;
    const cleaned = items.map((inst) => {
      if (inst.name === 'Vie Lạc Việt 1.21.11') {
        migrated = true;
        return { ...inst, name: 'Vie 1.21.11' };
      }
      return inst;
    });
    if (migrated) saveInstances(cleaned);
    return cleaned;
  }
  const starter: InstanceConfig = {
    id: 'vie-1-21-11-fabric',
    name: 'Vie 1.21.11',
    mcVersion: '1.21.11',
    loader: 'fabric',
    ramMb: 4096,
    boostPreset: 'competitive',
    customJvmArgs: '',
    resolutionWidth: 1280,
    resolutionHeight: 720,
    createdAt: Date.now(),
    playTimeMinutes: 0,
    iconVariant: 'dragon',
  };
  saveInstances([starter]);
  return [starter];
}

export function saveInstances(instances: InstanceConfig[]): void {
  writeJson('instances.json', instances);
}

export function loadAccountsMeta(): AccountProfile[] {
  return readJson<AccountProfile[]>('accounts-meta.json', []);
}

export function saveAccountsMeta(accounts: AccountProfile[]): void {
  writeJson('accounts-meta.json', accounts);
}

function loadSecretMap(): SecretMap {
  const file = path.join(getDataDir(), 'tokens.enc');
  if (!fs.existsSync(file)) return {};
  try {
    const raw = fs.readFileSync(file);
    if (raw.length < 4) return {};
    const header = raw.subarray(0, 4).toString('ascii');
    if (header === 'SAF1') {
      if (!safeStorage.isEncryptionAvailable()) return {};
      const decrypted = safeStorage.decryptString(raw.subarray(4));
      return JSON.parse(decrypted) as SecretMap;
    }
    if (header === 'AES1') {
      const iv = raw.subarray(4, 16);
      const tag = raw.subarray(16, 32);
      const ct = raw.subarray(32);
      const decipher = crypto.createDecipheriv(FALLBACK_ALGO, getFallbackKey(), iv);
      decipher.setAuthTag(tag);
      const plain = Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf-8');
      return JSON.parse(plain) as SecretMap;
    }
    return {};
  } catch {
    return {};
  }
}

function saveSecretMap(map: SecretMap): void {
  const file = path.join(getDataDir(), 'tokens.enc');
  const plain = JSON.stringify(map);
  let out: Buffer;
  if (safeStorage.isEncryptionAvailable()) {
    out = Buffer.concat([Buffer.from('SAF1', 'ascii'), safeStorage.encryptString(plain)]);
  } else {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(FALLBACK_ALGO, getFallbackKey(), iv);
    const ct = Buffer.concat([cipher.update(plain, 'utf-8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    out = Buffer.concat([Buffer.from('AES1', 'ascii'), iv, tag, ct]);
  }
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, out);
  fs.renameSync(tmp, file);
}

export function getAccountSecrets(accountId: string): AccountSecrets {
  const map = loadSecretMap();
  return map[accountId] ?? {};
}

export function setAccountSecrets(accountId: string, secrets: AccountSecrets): void {
  const map = loadSecretMap();
  map[accountId] = secrets;
  saveSecretMap(map);
}

export function deleteAccountSecrets(accountId: string): void {
  const map = loadSecretMap();
  if (accountId in map) {
    delete map[accountId];
    saveSecretMap(map);
  }
}
