import { BrowserWindow, session } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  VieClientSession,
  VieInstalledModInfo,
  VieTier,
} from '@shared/types';
import {
  deleteAccountSecrets,
  getAccountSecrets,
  loadInstances,
  loadSettings,
  setAccountSecrets,
} from './storageService';
import { trMain } from './i18nMain';

const VIE_API_BASE = 'https://vieservices.top';
const DISCORD_CLIENT_ID = '1498673769944711208';
const DISCORD_REDIRECT_URI = 'https://vieservices.top/login';
const SECRET_SLOT = '__vie_discord__';
const OAUTH_PARTITION = 'persist:vie-discord-oauth';
let activeDiscordLoginWin: BrowserWindow | null = null;

function cleanChromeUserAgent(rawUa: string): string {
  return rawUa
    .replace(/\s*Electron\/[^\s]+/gi, '')
    .replace(/\s*vie-launcher\/[^\s]+/gi, '')
    .replace(/\s*Vie\s*Launcher\/[^\s]+/gi, '')
    .trim();
}

function getPlatformTag(): 'windows' | 'macos' | 'linux' {
  if (process.platform === 'win32') return 'windows';
  if (process.platform === 'darwin') return 'macos';
  return 'linux';
}

function getModsDir(instanceId: string): string {
  const dir = path.join(loadSettings().instancesDir, instanceId, '.minecraft', 'mods');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function detectTierFromFilename(filename: string): VieTier {
  const upper = filename.toUpperCase();
  if (upper.includes('FREETAG') || upper.includes('-FREE-')) return 'free';
  if (upper.includes('VIE-')) return 'paid';
  return 'none';
}

export function getInstalledVieClient(instanceId: string): VieInstalledModInfo {
  if (!instanceId) return { installed: false };
  const modsDir = path.join(loadSettings().instancesDir, instanceId, '.minecraft', 'mods');
  if (!fs.existsSync(modsDir)) return { installed: false };
  const entries = fs.readdirSync(modsDir);
  const hit = entries.find((f) => /^vie-loader.*\.jar(\.disabled)?$/i.test(f));
  if (!hit) return { installed: false };
  try {
    const st = fs.statSync(path.join(modsDir, hit));
    return {
      installed: true,
      filename: hit,
      sizeBytes: st.size,
      tierHint: detectTierFromFilename(hit),
    };
  } catch {
    return { installed: true, filename: hit, tierHint: detectTierFromFilename(hit) };
  }
}

async function fetchVieStatus(accessToken: string): Promise<VieClientSession> {
  const resp = await fetch(`${VIE_API_BASE}/v1/launcher/status`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(12000),
  });
  const body = (await resp.json().catch(() => null)) as {
    ok?: boolean;
    message?: string;
    data?: {
      user?: VieClientSession['user'];
      license?: VieClientSession['license'];
      adoptTag?: Record<string, unknown> | null;
      clientInfo?: VieClientSession['clientInfo'];
    };
  } | null;

  if (resp.status === 401) {
    deleteAccountSecrets(SECRET_SLOT);
    return {
      authenticated: false,
      error:
        body?.message ||
        trMain('Phiên Discord đã hết hạn, vui lòng đăng nhập lại.', 'Discord session expired. Please sign in again.'),
    };
  }
  if (!resp.ok || !body?.ok || !body.data) {
    return {
      authenticated: false,
      error:
        body?.message ||
        trMain(
          `Không kiểm tra được trạng thái Vie Client (HTTP ${resp.status}).`,
          `Unable to check Vie Client status (HTTP ${resp.status}).`,
        ),
    };
  }
  return {
    authenticated: true,
    user: body.data.user,
    license: body.data.license,
    adoptTag: body.data.adoptTag ?? null,
    clientInfo: body.data.clientInfo,
  };
}

export async function getVieSession(): Promise<VieClientSession> {
  const token = getAccountSecrets(SECRET_SLOT).accessToken;
  if (!token || token.length < 10) {
    return { authenticated: false };
  }
  try {
    return await fetchVieStatus(token);
  } catch (err) {
    return {
      authenticated: false,
      error:
        err instanceof Error
          ? err.message
          : trMain('Không thể kết nối tới vieservices.top.', 'Unable to connect to vieservices.top.'),
    };
  }
}

export async function refreshVieSession(): Promise<VieClientSession> {
  return getVieSession();
}

export async function logoutVieDiscord(): Promise<VieClientSession> {
  deleteAccountSecrets(SECRET_SLOT);
  try {
    await session.fromPartition(OAUTH_PARTITION).clearStorageData();
  } catch {
    // Ignore storage clear errors
  }
  return { authenticated: false };
}

export function loginVieDiscord(parentWindow: BrowserWindow | null): Promise<VieClientSession> {
  if (activeDiscordLoginWin && !activeDiscordLoginWin.isDestroyed()) {
    activeDiscordLoginWin.focus();
    return Promise.resolve({
      authenticated: false,
      error: trMain(
        'Cửa sổ đăng nhập Discord đang mở. Vui lòng hoàn tất trong cửa sổ đó.',
        'Discord sign-in window is already open. Please finish signing in there.',
      ),
    });
  }

  return new Promise((resolve) => {
    const state = crypto.randomBytes(16).toString('hex');
    const authUrl =
      `https://discord.com/api/oauth2/authorize` +
      `?client_id=${encodeURIComponent(DISCORD_CLIENT_ID)}` +
      `&redirect_uri=${encodeURIComponent(DISCORD_REDIRECT_URI)}` +
      `&response_type=token` +
      `&scope=${encodeURIComponent('identify email guilds.join')}` +
      `&state=${encodeURIComponent(state)}`;

    let finished = false;
    const oauthSession = session.fromPartition(OAUTH_PARTITION);
    const win = new BrowserWindow({
      width: 520,
      height: 740,
      parent: parentWindow ?? undefined,
      modal: false,
      autoHideMenuBar: true,
      backgroundColor: '#0A0A0D',
      title: trMain('Đăng nhập Discord — Vie Launcher', 'Discord Login — Vie Launcher'),
      webPreferences: {
        partition: OAUTH_PARTITION,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    activeDiscordLoginWin = win;
    win.webContents.setUserAgent(cleanChromeUserAgent(win.webContents.getUserAgent()));

    const cleanup = () => {
      try {
        oauthSession.webRequest.onBeforeRedirect(null);
      } catch {
        // ignore
      }
      if (activeDiscordLoginWin === win) activeDiscordLoginWin = null;
      if (!win.isDestroyed()) win.destroy();
    };

    const finish = (result: VieClientSession) => {
      if (finished) return;
      finished = true;
      cleanup();
      resolve(result);
    };

    const inspectUrl = (rawUrl: string) => {
      if (finished || !rawUrl.startsWith(DISCORD_REDIRECT_URI)) return false;
      const hashIdx = rawUrl.indexOf('#');
      const queryIdx = rawUrl.indexOf('?');
      const rawParams = hashIdx >= 0 ? rawUrl.slice(hashIdx + 1) : queryIdx >= 0 ? rawUrl.slice(queryIdx + 1) : '';
      if (!rawParams) return false;
      const params = new URLSearchParams(rawParams);
      const err = params.get('error');
      if (err) {
        finish({
          authenticated: false,
          error: trMain(
            `Đăng nhập Discord bị hủy: ${params.get('error_description') || err}`,
            `Discord sign-in cancelled: ${params.get('error_description') || err}`,
          ),
        });
        return true;
      }
      const token = params.get('access_token');
      const gotState = params.get('state');
      if (!token) return false;
      if (gotState !== state) {
        finish({
          authenticated: false,
          error: trMain('Sai mã xác thực OAuth2.', 'OAuth2 state mismatch.'),
        });
        return true;
      }
      setAccountSecrets(SECRET_SLOT, { accessToken: token });
      void fetchVieStatus(token)
        .then((sess) => finish(sess))
        .catch((e: unknown) =>
          finish({
            authenticated: false,
            error:
              e instanceof Error
                ? e.message
                : trMain('Xác minh Discord thất bại.', 'Discord verification failed.'),
          }),
        );
      return true;
    };

    // Intercept Location header before vieservices.top/login SPA clears #access_token fragment
    oauthSession.webRequest.onBeforeRedirect(
      { urls: ['https://discord.com/*', 'https://vieservices.top/*'] },
      (details) => {
        if (details.redirectURL) inspectUrl(details.redirectURL);
      },
    );

    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https:\/\/(discord\.com|discordapp\.com|vieservices\.top)/i.test(url)) {
        void win.loadURL(url);
      }
      return { action: 'deny' };
    });

    win.webContents.on('will-redirect', (event, url) => {
      if (inspectUrl(url)) event.preventDefault();
    });
    win.webContents.on('did-redirect-navigation', (_e, url) => {
      inspectUrl(url);
    });
    win.webContents.on('did-navigate', (_e, url) => {
      inspectUrl(url);
    });
    win.webContents.on('did-navigate-in-page', (_e, url) => {
      inspectUrl(url);
    });
    win.on('closed', () => {
      if (!finished) {
        finished = true;
        cleanup();
        resolve({
          authenticated: false,
          error: trMain('Đã đóng cửa sổ đăng nhập Discord.', 'Discord sign-in window closed.'),
        });
      }
    });

    void win.loadURL(authUrl);
  });
}

export async function claimVieFreeLicense(): Promise<{
  ok: boolean;
  message: string;
  session?: VieClientSession;
}> {
  const token = getAccountSecrets(SECRET_SLOT).accessToken;
  if (!token) {
    return {
      ok: false,
      message: trMain('Vui lòng đăng nhập Discord trước.', 'Please link your Discord account first.'),
    };
  }
  const resp = await fetch(`${VIE_API_BASE}/v1/launcher/claim-free`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(15000),
  });
  const body = (await resp.json().catch(() => null)) as {
    ok?: boolean;
    message?: string;
  } | null;
  const sess = await fetchVieStatus(token).catch(() => undefined);
  return {
    ok: Boolean(resp.ok && body?.ok),
    message:
      body?.message ||
      (resp.ok
        ? trMain('Đã kích hoạt bản quyền Vie Miễn phí.', 'Activated Vie Free license.')
        : trMain('Không nhận được mã bản quyền Miễn phí.', 'Unable to claim Free license.')),
    session: sess,
  };
}

export async function installVieClient(instanceId: string): Promise<{
  ok: boolean;
  filename?: string;
  tier?: VieTier;
  message: string;
}> {
  const token = getAccountSecrets(SECRET_SLOT).accessToken;
  if (!token) {
    return {
      ok: false,
      message: trMain('Vui lòng đăng nhập Discord trước.', 'Please link your Discord account first.'),
    };
  }
  const inst = loadInstances().find((i) => i.id === instanceId);
  if (!inst) {
    return {
      ok: false,
      message: trMain('Không tìm thấy hồ sơ game đang chọn.', 'Selected instance profile not found.'),
    };
  }
  if (inst.loader !== 'fabric') {
    return {
      ok: false,
      message: trMain(
        'Vie Client chỉ hỗ trợ hồ sơ dùng Fabric Loader.',
        'Vie Client requires a Fabric Loader profile.',
      ),
    };
  }

  const dlResp = await fetch(`${VIE_API_BASE}/v1/launcher/download-url`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ os: getPlatformTag() }),
    signal: AbortSignal.timeout(15000),
  });
  const dlBody = (await dlResp.json().catch(() => null)) as {
    ok?: boolean;
    message?: string;
    data?: { url: string; tier: VieTier; keyCode: string };
  } | null;

  if (!dlResp.ok || !dlBody?.ok || !dlBody.data?.url) {
    return {
      ok: false,
      message:
        dlBody?.message ||
        trMain(
          'Không lấy được đường dẫn tải Vie Client từ máy chủ.',
          'Unable to obtain Vie Client download link from server.',
        ),
    };
  }

  const resolvedDownloadUrl = new URL(dlBody.data.url, VIE_API_BASE).toString();
  const fileResp = await fetch(resolvedDownloadUrl, {
    signal: AbortSignal.timeout(60000),
  });
  if (!fileResp.ok) {
    const errText = await fileResp.text().catch(() => '');
    let msg = trMain(`Tải tệp thất bại (HTTP ${fileResp.status}).`, `Download failed (HTTP ${fileResp.status}).`);
    try {
      const parsed = JSON.parse(errText) as { message?: string };
      if (parsed.message) msg = parsed.message;
    } catch {
      // Keep generic HTTP error
    }
    return { ok: false, message: msg };
  }

  const buf = Buffer.from(await fileResp.arrayBuffer());
  // Verify authentic ZIP/JAR magic bytes (PK\x03\x04) and sane minimum size
  if (buf.length < 10240 || buf[0] !== 0x50 || buf[1] !== 0x4b || buf[2] !== 0x03 || buf[3] !== 0x04) {
    return {
      ok: false,
      message: trMain(
        'Tệp tải về không hợp lệ (không phải tệp JAR chuẩn).',
        'Downloaded file is invalid (not a valid JAR archive).',
      ),
    };
  }

  const disp = fileResp.headers.get('content-disposition') || '';
  const match = disp.match(/filename="([^"]+)"/i);
  const rawName = match?.[1] || `vie-loader-${getPlatformTag()}-${dlBody.data.keyCode}.jar`;
  const safeName = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '_');

  const modsDir = getModsDir(instanceId);
  const tmpPath = path.join(modsDir, `${safeName}.part`);
  fs.writeFileSync(tmpPath, buf);

  // Remove any previous vie-loader*.jar before moving the fresh verified loader in
  for (const existing of fs.readdirSync(modsDir)) {
    if (/^vie-loader.*\.jar(\.disabled)?$/i.test(existing) && existing !== safeName) {
      try {
        fs.unlinkSync(path.join(modsDir, existing));
      } catch {
        // Ignore locked file
      }
    }
  }
  const finalPath = path.join(modsDir, safeName);
  try {
    if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
    fs.renameSync(tmpPath, finalPath);
  } catch {
    fs.copyFileSync(tmpPath, finalPath);
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
  }

  const tierLabel =
    dlBody.data.tier === 'paid'
      ? trMain('TRẢ PHÍ', 'PAID')
      : dlBody.data.tier === 'free'
        ? trMain('MIỄN PHÍ', 'FREE')
        : dlBody.data.tier.toUpperCase();

  return {
    ok: true,
    filename: safeName,
    tier: dlBody.data.tier,
    message: trMain(
      `Đã cài đặt ${safeName} (${tierLabel}) vào ${inst.name}.`,
      `Installed ${safeName} (${tierLabel}) to ${inst.name}.`,
    ),
  };
}
