import { BrowserWindow, session } from 'electron';
import crypto from 'node:crypto';
import type {
  AccountProfile,
  MicrosoftDeviceFlow,
  MicrosoftPollResult,
} from '@shared/types';
import {
  deleteAccountSecrets,
  getAccountSecrets,
  loadAccountsMeta,
  loadSettings,
  saveAccountsMeta,
  setAccountSecrets,
} from './storageService';
import { trMain } from './i18nMain';

// Public Entra v2.0 Minecraft launcher client ID (device code + refresh_token flow).
// Users can still override with their own Azure app registration in Settings.
export const DEFAULT_AZURE_CLIENT_ID = 'c36a9fb6-4f2a-41ff-90bd-ae7cc92031eb';
// Legacy Microsoft Live SDK v1 client ID for interactive BrowserWindow OAuth2.
const LIVE_OAUTH_CLIENT_ID = '00000000402b5328';
const LIVE_AUTHORIZE_URL = 'https://login.live.com/oauth20_authorize.srf';
const LIVE_TOKEN_URL = 'https://login.live.com/oauth20_token.srf';
const LIVE_REDIRECT_URI = 'https://login.live.com/oauth20_desktop.srf';
const LIVE_SCOPE = 'service::user.auth.xboxlive.com::MBI_SSL';

const MS_DEVICE_CODE_URL = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode';
const MS_TOKEN_URL = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token';
const XBL_AUTH_URL = 'https://user.auth.xboxlive.com/user/authenticate';
const XSTS_AUTH_URL = 'https://xsts.auth.xboxlive.com/xsts/authorize';
const MC_LOGIN_XBOX_URL = 'https://api.minecraftservices.com/authentication/login_with_xbox';
const MC_PROFILE_URL = 'https://api.minecraftservices.com/minecraft/profile';
const MS_OAUTH_PARTITION = 'persist:vie-microsoft-oauth';
const AUTH_FETCH_TIMEOUT_MS = 18000;

let activeMsLoginWin: BrowserWindow | null = null;

function cleanChromeUserAgent(rawUa: string): string {
  return rawUa
    .replace(/\s*Electron\/[^\s]+/gi, '')
    .replace(/\s*vie-launcher\/[^\s]+/gi, '')
    .replace(/\s*Vie\s*Launcher\/[^\s]+/gi, '')
    .trim();
}

export function formatUuidDashes(raw: string): string {
  const clean = raw.replace(/-/g, '').toLowerCase();
  if (clean.length !== 32) return raw;
  return `${clean.slice(0, 8)}-${clean.slice(8, 12)}-${clean.slice(12, 16)}-${clean.slice(16, 20)}-${clean.slice(20)}`;
}

/** Exact Minecraft OfflinePlayer UUIDv3 parity. */
export function generateOfflineUuid(username: string): string {
  const hash = crypto.createHash('md5').update(`OfflinePlayer:${username}`, 'utf-8').digest();
  hash[6] = (hash[6] & 0x0f) | 0x30; // version 3
  hash[8] = (hash[8] & 0x3f) | 0x80; // variant IETF
  return formatUuidDashes(hash.toString('hex'));
}

export function extractJwtExpiryMs(token: string): number | undefined {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return undefined;
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf-8');
    const payload = JSON.parse(payloadJson) as { exp?: number };
    if (typeof payload.exp === 'number' && Number.isFinite(payload.exp)) {
      return payload.exp * 1000;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function parseSessionTokenInput(rawInput: string): string {
  const trimmed = rawInput.trim().replace(/^["']+|["']+$/g, '').trim();
  if (!trimmed) {
    throw new Error(trMain('Mã phiên đăng nhập đang trống.', 'Session token input is empty.'));
  }

  // JSON format { "accessToken": "..." } or { "access_token": "..." }
  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed) as { accessToken?: string; access_token?: string; token?: string };
      const tok = obj.accessToken ?? obj.access_token ?? obj.token;
      if (tok && tok.trim().length > 10) return tok.trim();
    } catch {
      // fall through
    }
  }

  // Query-like format: access_token=... or accessToken=...
  const kvMatch = trimmed.match(/(?:access_token|accessToken|token)\s*[:=]\s*["']?([A-Za-z0-9._-]{20,})["']?/i);
  if (kvMatch && kvMatch[1]) {
    return kvMatch[1].trim();
  }

  // colon-separated username:uuid:token or uuid:token
  if (trimmed.includes(':') && !trimmed.includes(' ')) {
    const parts = trimmed.split(':');
    const last = parts[parts.length - 1];
    if (parts.length >= 2 && last.length > 20) {
      return last.trim();
    }
  }

  const cleaned = trimmed.replace(/^Bearer\s+/i, '').replace(/\s+/g, '').trim();
  if (cleaned.length < 16) {
    throw new Error(trMain('Mã phiên quá ngắn hoặc sai định dạng.', 'Session token is too short or malformed.'));
  }
  return cleaned;
}

export function formatXstsError(xErr?: number, fallbackStatus = 401): string {
  switch (xErr) {
    case 2148916233:
      return trMain(
        'Tài khoản Microsoft này chưa có hồ sơ Xbox. Hãy đăng nhập tại xbox.com để tạo Gamertag rồi thử lại.',
        'This Microsoft account has no Xbox profile. Sign in at xbox.com to create a Gamertag, then retry.',
      );
    case 2148916235:
      return trMain(
        'Xbox Live chưa được hỗ trợ tại quốc gia/khu vực của tài khoản này.',
        'Xbox Live is not available in this account’s country or region.',
      );
    case 2148916236:
    case 2148916237:
      return trMain(
        'Tài khoản cần xác minh độ tuổi người lớn trên Xbox Live trước khi đăng nhập.',
        'This account requires adult age verification on Xbox Live before signing in.',
      );
    case 2148916238:
      return trMain(
        'Tài khoản trẻ em cần được thêm vào nhóm Gia đình (Microsoft Family) bởi người lớn mới chơi được Minecraft.',
        'Child accounts must be added to a Microsoft Family group by an adult before playing Minecraft.',
      );
    default: {
      const viSuffix = xErr ? `, XErr ${xErr}` : '';
      const enSuffix = xErr ? `, XErr ${xErr}` : '';
      return trMain(
        `Xác thực XSTS thất bại (HTTP ${fallbackStatus}${viSuffix}). Kiểm tra tài khoản Xbox của bạn.`,
        `XSTS authorization failed (HTTP ${fallbackStatus}${enSuffix}). Check your Xbox account.`,
      );
    }
  }
}

function buildAvatarUrl(username: string, uuid: string): string {
  const cleanUuid = uuid.replace(/-/g, '');
  if (cleanUuid.length === 32) {
    return `https://mc-heads.net/avatar/${cleanUuid}/64`;
  }
  return `https://mc-heads.net/avatar/${encodeURIComponent(username)}/64`;
}

function upsertAccount(profile: AccountProfile): AccountProfile {
  const accounts = loadAccountsMeta();
  const next = accounts.map((a) => ({ ...a, active: false }));
  const idx = next.findIndex((a) => a.id === profile.id);
  const finalProfile = { ...profile, active: true, lastUsedAt: Date.now() };
  if (idx >= 0) {
    next[idx] = finalProfile;
  } else {
    next.push(finalProfile);
  }
  saveAccountsMeta(next);
  return finalProfile;
}

export function listAccounts(): AccountProfile[] {
  return loadAccountsMeta();
}

export function setActiveAccount(id: string): AccountProfile[] {
  const accounts = loadAccountsMeta();
  const next = accounts.map((a) => ({
    ...a,
    active: a.id === id,
    lastUsedAt: a.id === id ? Date.now() : a.lastUsedAt,
  }));
  saveAccountsMeta(next);
  return next;
}

export function removeAccount(id: string): AccountProfile[] {
  const accounts = loadAccountsMeta().filter((a) => a.id !== id);
  if (accounts.length > 0 && !accounts.some((a) => a.active)) {
    accounts[0].active = true;
  }
  saveAccountsMeta(accounts);
  deleteAccountSecrets(id);
  return accounts;
}

export function addOfflineAccount(usernameRaw: string): AccountProfile {
  const username = usernameRaw.trim();
  if (!/^[a-zA-Z0-9_]{3,16}$/.test(username)) {
    throw new Error(
      trMain(
        'Tên người chơi chỉ gồm chữ cái, số, dấu gạch dưới (3–16 ký tự).',
        'Player name must contain only letters, digits, or underscores (3–16 characters).',
      ),
    );
  }
  const uuid = generateOfflineUuid(username);
  const id = `offline:${username.toLowerCase()}`;
  const profile: AccountProfile = {
    id,
    type: 'offline',
    username,
    uuid,
    avatarUrl: buildAvatarUrl(username, uuid),
    createdAt: Date.now(),
    lastUsedAt: Date.now(),
    active: true,
  };
  setAccountSecrets(id, { accessToken: '0' });
  return upsertAccount(profile);
}

async function fetchMinecraftProfile(accessToken: string): Promise<{ id: string; name: string }> {
  const res = await fetch(MC_PROFILE_URL, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(AUTH_FETCH_TIMEOUT_MS),
  });
  if (res.status === 404) {
    throw new Error(
      trMain(
        'Tài khoản Microsoft này chưa sở hữu Minecraft: Java Edition hoặc chưa kích hoạt Xbox Game Pass.',
        'This Microsoft account does not own Minecraft: Java Edition or an active Xbox Game Pass.',
      ),
    );
  }
  if (!res.ok) {
    throw new Error(
      trMain(
        `Mã phiên không hợp lệ hoặc đã hết hạn (HTTP ${res.status}).`,
        `Invalid or expired session token (HTTP ${res.status}).`,
      ),
    );
  }
  const data = (await res.json()) as { id?: string; name?: string };
  if (!data.id || !data.name) {
    throw new Error(
      trMain(
        'Tài khoản này chưa sở hữu hồ sơ Minecraft hợp lệ.',
        'This account does not own a valid Minecraft profile.',
      ),
    );
  }
  return { id: formatUuidDashes(data.id), name: data.name };
}

export async function addSessionTokenAccount(rawInput: string): Promise<AccountProfile> {
  const token = parseSessionTokenInput(rawInput);
  const mcProfile = await fetchMinecraftProfile(token);
  const id = `session:${mcProfile.id}`;
  const expiresAt = extractJwtExpiryMs(token);
  const profile: AccountProfile = {
    id,
    type: 'session_token',
    username: mcProfile.name,
    uuid: mcProfile.id,
    avatarUrl: buildAvatarUrl(mcProfile.name, mcProfile.id),
    tokenExpiresAt: expiresAt,
    createdAt: Date.now(),
    lastUsedAt: Date.now(),
    active: true,
  };
  setAccountSecrets(id, { accessToken: token });
  return upsertAccount(profile);
}

export async function verifySessionToken(
  id: string,
): Promise<{ valid: boolean; account?: AccountProfile; error?: string }> {
  const secrets = getAccountSecrets(id);
  if (!secrets.accessToken || secrets.accessToken === '0') {
    return {
      valid: false,
      error: trMain('Không tìm thấy mã phiên lưu trong kho bảo mật.', 'No stored session token found.'),
    };
  }
  try {
    const mcProfile = await fetchMinecraftProfile(secrets.accessToken);
    const accounts = loadAccountsMeta();
    const updated = accounts.map((a) =>
      a.id === id
        ? {
            ...a,
            username: mcProfile.name,
            uuid: mcProfile.id,
            tokenExpiresAt: extractJwtExpiryMs(secrets.accessToken!),
            avatarUrl: buildAvatarUrl(mcProfile.name, mcProfile.id),
          }
        : a,
    );
    saveAccountsMeta(updated);
    return { valid: true, account: updated.find((a) => a.id === id) };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : trMain('Xác minh thất bại.', 'Verification failed.'),
    };
  }
}

export function exportSessionToken(id: string): string {
  const secrets = getAccountSecrets(id);
  if (!secrets.accessToken || secrets.accessToken === '0') {
    throw new Error(
      trMain('Tài khoản này không có mã phiên để sao chép.', 'This account has no session token to copy.'),
    );
  }
  return secrets.accessToken;
}

export function getAzureClientId(): string {
  const custom = loadSettings().azureClientId.trim();
  // Never feed legacy Live SDK v1 ID into Entra v2.0 devicecode endpoint (causes AADSTS700016).
  if (custom.length > 8 && custom.toLowerCase() !== LIVE_OAUTH_CLIENT_ID) {
    return custom;
  }
  return DEFAULT_AZURE_CLIENT_ID;
}

export async function startMicrosoftDeviceLogin(): Promise<MicrosoftDeviceFlow> {
  const clientId = getAzureClientId();
  const body = new URLSearchParams({
    client_id: clientId,
    scope: 'XboxLive.signin offline_access',
  });
  const res = await fetch(MS_DEVICE_CODE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body,
    signal: AbortSignal.timeout(AUTH_FETCH_TIMEOUT_MS),
  });
  const data = (await res.json().catch(() => ({}))) as {
    device_code?: string;
    user_code?: string;
    verification_uri?: string;
    expires_in?: number;
    interval?: number;
    error_description?: string;
  };
  if (!res.ok || !data.device_code || !data.user_code) {
    throw new Error(
      data.error_description ??
        trMain(
          `Không thể tạo mã thiết bị Microsoft (HTTP ${res.status}).`,
          `Unable to generate Microsoft device code (HTTP ${res.status}).`,
        ),
    );
  }
  return {
    deviceCode: data.device_code,
    userCode: data.user_code,
    verificationUri: data.verification_uri ?? 'https://www.microsoft.com/link',
    expiresIn: data.expires_in ?? 900,
    interval: data.interval ?? 5,
  };
}

async function authenticateXboxLive(msAccessToken: string, authMode: 'azure' | 'live') {
  const primaryTicket = authMode === 'live' ? msAccessToken : `d=${msAccessToken}`;
  const fallbackTicket = authMode === 'live' ? `d=${msAccessToken}` : msAccessToken;

  const callXbl = (rpsTicket: string) =>
    fetch(XBL_AUTH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        Properties: {
          AuthMethod: 'RPS',
          SiteName: 'user.auth.xboxlive.com',
          RpsTicket: rpsTicket,
        },
        RelyingParty: 'http://auth.xboxlive.com',
        TokenType: 'JWT',
      }),
      signal: AbortSignal.timeout(AUTH_FETCH_TIMEOUT_MS),
    });

  let xblRes = await callXbl(primaryTicket);
  if (xblRes.status === 400 || xblRes.status === 401) {
    const retryRes = await callXbl(fallbackTicket);
    if (retryRes.ok) {
      xblRes = retryRes;
    }
  }
  if (!xblRes.ok) {
    throw new Error(
      trMain(
        `Xác thực Xbox Live thất bại (HTTP ${xblRes.status}).`,
        `Xbox Live authentication failed (HTTP ${xblRes.status}).`,
      ),
    );
  }
  const xblData = (await xblRes.json()) as {
    Token?: string;
    DisplayClaims?: { xui?: Array<{ uhs?: string }> };
  };
  const userHash = xblData.DisplayClaims?.xui?.[0]?.uhs;
  if (!xblData.Token || !userHash) {
    throw new Error(
      trMain(
        'Phản hồi Xbox Live thiếu mã định danh người dùng (uhs).',
        'Xbox Live response did not include user hash (uhs).',
      ),
    );
  }
  return { token: xblData.Token, userHash };
}

async function exchangeMsTokenForMinecraft(
  msAccessToken: string,
  authMode: 'azure' | 'live' = 'azure',
): Promise<{
  mcAccessToken: string;
  username: string;
  uuid: string;
}> {
  const xbl = await authenticateXboxLive(msAccessToken, authMode);

  const xstsRes = await fetch(XSTS_AUTH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      Properties: { SandboxId: 'RETAIL', UserTokens: [xbl.token] },
      RelyingParty: 'rp://api.minecraftservices.com/',
      TokenType: 'JWT',
    }),
    signal: AbortSignal.timeout(AUTH_FETCH_TIMEOUT_MS),
  });
  const xstsData = (await xstsRes.json().catch(() => ({}))) as { Token?: string; XErr?: number };
  if (!xstsRes.ok || !xstsData.Token) {
    throw new Error(formatXstsError(xstsData.XErr, xstsRes.status));
  }

  const mcRes = await fetch(MC_LOGIN_XBOX_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ identityToken: `XBL3.0 x=${xbl.userHash};${xstsData.Token}` }),
    signal: AbortSignal.timeout(AUTH_FETCH_TIMEOUT_MS),
  });
  if (!mcRes.ok) {
    throw new Error(
      trMain(
        `Đăng nhập dịch vụ Minecraft thất bại (HTTP ${mcRes.status}).`,
        `Minecraft Services sign-in failed (HTTP ${mcRes.status}).`,
      ),
    );
  }
  const mcData = (await mcRes.json()) as { access_token?: string };
  if (!mcData.access_token) {
    throw new Error(
      trMain(
        'Dịch vụ Minecraft không trả về mã phiên hợp lệ.',
        'Minecraft Services did not return a valid access token.',
      ),
    );
  }
  const profile = await fetchMinecraftProfile(mcData.access_token);
  return { mcAccessToken: mcData.access_token, username: profile.name, uuid: profile.id };
}

function saveMicrosoftAccount(
  mc: { mcAccessToken: string; username: string; uuid: string },
  refreshToken: string | undefined,
  authMode: 'azure' | 'live',
  existingId?: string,
): AccountProfile {
  const id = existingId ?? `ms:${mc.uuid}`;
  const existing = loadAccountsMeta().find((a) => a.id === id);
  const profile: AccountProfile = {
    id,
    type: 'microsoft',
    username: mc.username,
    uuid: mc.uuid,
    avatarUrl: buildAvatarUrl(mc.username, mc.uuid),
    tokenExpiresAt: extractJwtExpiryMs(mc.mcAccessToken) ?? Date.now() + 23 * 3600 * 1000,
    createdAt: existing?.createdAt ?? Date.now(),
    lastUsedAt: Date.now(),
    active: true,
  };
  setAccountSecrets(id, {
    accessToken: mc.mcAccessToken,
    refreshToken,
    msAuthMode: authMode,
  });
  return upsertAccount(profile);
}

export async function loginMicrosoftInteractive(
  parentWindow: BrowserWindow | null,
): Promise<AccountProfile> {
  if (activeMsLoginWin && !activeMsLoginWin.isDestroyed()) {
    activeMsLoginWin.focus();
    throw new Error(
      trMain(
        'Cửa sổ đăng nhập Microsoft đang mở. Vui lòng hoàn tất trong cửa sổ đó.',
        'Microsoft sign-in window is already open. Please finish signing in there.',
      ),
    );
  }

  const authUrl =
    `${LIVE_AUTHORIZE_URL}` +
    `?client_id=${encodeURIComponent(LIVE_OAUTH_CLIENT_ID)}` +
    `&response_type=code` +
    `&scope=${encodeURIComponent(LIVE_SCOPE)}` +
    `&redirect_uri=${encodeURIComponent(LIVE_REDIRECT_URI)}` +
    `&prompt=select_account`;

  const code = await new Promise<string>((resolve, reject) => {
    let finished = false;
    const oauthSession = session.fromPartition(MS_OAUTH_PARTITION);
    const win = new BrowserWindow({
      width: 520,
      height: 700,
      parent: parentWindow ?? undefined,
      modal: false,
      autoHideMenuBar: true,
      backgroundColor: '#0A0A0D',
      title: trMain('Đăng nhập Microsoft — Vie Launcher', 'Microsoft Sign-In — Vie Launcher'),
      webPreferences: {
        partition: MS_OAUTH_PARTITION,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    activeMsLoginWin = win;
    win.webContents.setUserAgent(cleanChromeUserAgent(win.webContents.getUserAgent()));

    const cleanup = () => {
      try {
        oauthSession.webRequest.onBeforeRedirect(null);
      } catch {
        // ignore
      }
      if (activeMsLoginWin === win) activeMsLoginWin = null;
      if (!win.isDestroyed()) win.destroy();
    };

    const doneOk = (authCode: string) => {
      if (finished) return;
      finished = true;
      cleanup();
      resolve(authCode);
    };

    const doneErr = (err: Error) => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(err);
    };

    const inspectUrl = (rawUrl: string): boolean => {
      if (finished || !rawUrl.startsWith(LIVE_REDIRECT_URI)) return false;
      try {
        const parsed = new URL(rawUrl);
        const err = parsed.searchParams.get('error');
        if (err) {
          const desc = parsed.searchParams.get('error_description') || err;
          doneErr(
            new Error(
              trMain(`Đăng nhập Microsoft bị hủy: ${desc}`, `Microsoft sign-in cancelled: ${desc}`),
            ),
          );
          return true;
        }
        const authCode = parsed.searchParams.get('code');
        if (authCode) {
          doneOk(authCode);
          return true;
        }
      } catch {
        // ignore invalid url
      }
      return false;
    };

    oauthSession.webRequest.onBeforeRedirect(
      { urls: ['https://login.live.com/*'] },
      (details) => {
        if (details.redirectURL) inspectUrl(details.redirectURL);
      },
    );

    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https:\/\/(login\.live\.com|login\.microsoftonline\.com|account\.live\.com)/i.test(url)) {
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
    win.on('closed', () => {
      if (!finished) {
        finished = true;
        cleanup();
        reject(new Error(trMain('Đã đóng cửa sổ đăng nhập Microsoft.', 'Microsoft sign-in window closed.')));
      }
    });

    void win.loadURL(authUrl);
  });

  const tokenBody = new URLSearchParams({
    client_id: LIVE_OAUTH_CLIENT_ID,
    code,
    grant_type: 'authorization_code',
    redirect_uri: LIVE_REDIRECT_URI,
    scope: LIVE_SCOPE,
  });
  const tokenRes = await fetch(LIVE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: tokenBody,
    signal: AbortSignal.timeout(AUTH_FETCH_TIMEOUT_MS),
  });
  const tokenData = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    error_description?: string;
    error?: string;
  };
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(
      tokenData.error_description ??
        tokenData.error ??
        trMain(
          `Đổi mã xác thực Microsoft thất bại (HTTP ${tokenRes.status}).`,
          `Microsoft OAuth code exchange failed (HTTP ${tokenRes.status}).`,
        ),
    );
  }
  const mc = await exchangeMsTokenForMinecraft(tokenData.access_token, 'live');
  return saveMicrosoftAccount(mc, tokenData.refresh_token, 'live');
}

export async function pollMicrosoftDeviceLogin(deviceCode: string): Promise<MicrosoftPollResult> {
  const clientId = getAzureClientId();
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    client_id: clientId,
    device_code: deviceCode,
  });
  const res = await fetch(MS_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body,
    signal: AbortSignal.timeout(AUTH_FETCH_TIMEOUT_MS),
  });
  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!res.ok) {
    if (data.error === 'authorization_pending') {
      return { status: 'pending' };
    }
    if (data.error === 'slow_down') {
      return { status: 'pending', slowDown: true };
    }
    if (data.error === 'expired_token') {
      return {
        status: 'error',
        error: trMain('Mã đăng nhập đã hết hạn. Vui lòng tạo mã mới.', 'Login code expired. Please generate a new code.'),
      };
    }
    if (data.error === 'authorization_declined' || data.error === 'access_denied') {
      return {
        status: 'error',
        error: trMain('Bạn đã từ chối đăng nhập Microsoft.', 'Microsoft sign-in was declined.'),
      };
    }
    return {
      status: 'error',
      error: data.error_description ?? data.error ?? trMain('Đăng nhập thất bại.', 'Sign-in failed.'),
    };
  }
  if (!data.access_token) {
    return {
      status: 'error',
      error: trMain('Không nhận được mã truy cập từ Microsoft.', 'No access token received from Microsoft.'),
    };
  }
  try {
    const mc = await exchangeMsTokenForMinecraft(data.access_token, 'azure');
    return { status: 'complete', account: saveMicrosoftAccount(mc, data.refresh_token, 'azure') };
  } catch (err) {
    return {
      status: 'error',
      error: err instanceof Error ? err.message : trMain('Lỗi đổi mã phiên Minecraft.', 'Failed to exchange Minecraft token.'),
    };
  }
}

async function requestMicrosoftRefresh(
  refreshToken: string,
  mode: 'azure' | 'live',
): Promise<{ ok: boolean; accessToken?: string; refreshToken?: string; error?: string }> {
  const url = mode === 'live' ? LIVE_TOKEN_URL : MS_TOKEN_URL;
  const body =
    mode === 'live'
      ? new URLSearchParams({
          client_id: LIVE_OAUTH_CLIENT_ID,
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
          redirect_uri: LIVE_REDIRECT_URI,
          scope: LIVE_SCOPE,
        })
      : new URLSearchParams({
          client_id: getAzureClientId(),
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
          scope: 'XboxLive.signin offline_access',
        });

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body,
    signal: AbortSignal.timeout(AUTH_FETCH_TIMEOUT_MS),
  });
  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    error_description?: string;
    error?: string;
  };
  if (!res.ok || !data.access_token) {
    return { ok: false, error: data.error_description ?? data.error ?? `HTTP ${res.status}` };
  }
  return { ok: true, accessToken: data.access_token, refreshToken: data.refresh_token };
}

export async function refreshMicrosoftAccount(id: string): Promise<AccountProfile> {
  const secrets = getAccountSecrets(id);
  if (!secrets.refreshToken) {
    throw new Error(
      trMain(
        'Không có mã làm mới. Vui lòng đăng nhập lại tài khoản Microsoft.',
        'No refresh token found. Please sign in to Microsoft again.',
      ),
    );
  }

  const primaryMode: 'azure' | 'live' = secrets.msAuthMode ?? 'azure';
  const fallbackMode: 'azure' | 'live' = primaryMode === 'live' ? 'azure' : 'live';

  let usedMode: 'azure' | 'live' = primaryMode;
  let refreshed = await requestMicrosoftRefresh(secrets.refreshToken, primaryMode);
  if (!refreshed.ok && !secrets.msAuthMode) {
    const second = await requestMicrosoftRefresh(secrets.refreshToken, fallbackMode);
    if (second.ok) {
      refreshed = second;
      usedMode = fallbackMode;
    }
  }
  if (!refreshed.ok || !refreshed.accessToken) {
    throw new Error(
      refreshed.error ??
        trMain('Không thể làm mới phiên đăng nhập Microsoft.', 'Unable to refresh Microsoft session.'),
    );
  }

  const mc = await exchangeMsTokenForMinecraft(refreshed.accessToken, usedMode);
  return saveMicrosoftAccount(mc, refreshed.refreshToken ?? secrets.refreshToken, usedMode, id);
}

async function resolveAuthlibBaseUrl(rawUrl: string): Promise<string> {
  const cleaned = rawUrl.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(cleaned)) {
    throw new Error(
      trMain(
        'Địa chỉ máy chủ Authlib phải bắt đầu bằng http:// hoặc https://',
        'Authlib server URL must start with http:// or https://',
      ),
    );
  }
  // Support Authlib-Injector ALI discovery header (X-Authlib-Injector-API-Location)
  if (!/\/authserver$/i.test(cleaned)) {
    try {
      const probe = await fetch(cleaned, {
        method: 'GET',
        signal: AbortSignal.timeout(8000),
      });
      const ali = probe.headers.get('x-authlib-injector-api-location');
      if (ali && ali.trim()) {
        return new URL(ali.trim(), cleaned).toString().replace(/\/+$/, '');
      }
    } catch {
      // Fall back to user-supplied URL directly
    }
  }
  return cleaned;
}

export async function addAuthlibAccount(
  serverUrlRaw: string,
  username: string,
  password: string,
): Promise<AccountProfile> {
  const trimmedUser = username.trim();
  if (!trimmedUser || !password) {
    throw new Error(
      trMain('Vui lòng nhập đầy đủ tài khoản và mật khẩu Authlib.', 'Please enter Authlib username and password.'),
    );
  }
  const baseUrl = await resolveAuthlibBaseUrl(serverUrlRaw);
  const clientToken = crypto.randomUUID().replace(/-/g, '');
  const endpoint = baseUrl.endsWith('/authserver')
    ? `${baseUrl}/authenticate`
    : `${baseUrl}/authserver/authenticate`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      agent: { name: 'Minecraft', version: 1 },
      username: trimmedUser,
      password,
      clientToken,
      requestUser: true,
    }),
    signal: AbortSignal.timeout(AUTH_FETCH_TIMEOUT_MS),
  });
  const data = (await res.json().catch(() => ({}))) as {
    accessToken?: string;
    clientToken?: string;
    selectedProfile?: { id: string; name: string };
    availableProfiles?: Array<{ id: string; name: string }>;
    errorMessage?: string;
  };
  const chosen = data.selectedProfile ?? data.availableProfiles?.[0];
  if (!res.ok || !data.accessToken || !chosen) {
    throw new Error(
      data.errorMessage ??
        trMain(`Đăng nhập Authlib thất bại (HTTP ${res.status}).`, `Authlib sign-in failed (HTTP ${res.status}).`),
    );
  }
  const uuid = formatUuidDashes(chosen.id);
  const id = `authlib:${uuid}`;
  const profile: AccountProfile = {
    id,
    type: 'authlib',
    username: chosen.name,
    uuid,
    avatarUrl: buildAvatarUrl(chosen.name, uuid),
    authServerUrl: baseUrl,
    tokenExpiresAt: extractJwtExpiryMs(data.accessToken),
    createdAt: Date.now(),
    lastUsedAt: Date.now(),
    active: true,
  };
  setAccountSecrets(id, {
    accessToken: data.accessToken,
    clientToken: data.clientToken ?? clientToken,
    authServerUrl: baseUrl,
  });
  return upsertAccount(profile);
}
