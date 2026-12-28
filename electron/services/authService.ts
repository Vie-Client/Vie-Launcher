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

// Default public Azure app ID (users can override with their own in Settings)
const DEFAULT_AZURE_CLIENT_ID = '00000000402b5328';
const MS_DEVICE_CODE_URL = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode';
const MS_TOKEN_URL = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token';
const XBL_AUTH_URL = 'https://user.auth.xboxlive.com/user/authenticate';
const XSTS_AUTH_URL = 'https://xsts.auth.xboxlive.com/xsts/authorize';
const MC_LOGIN_XBOX_URL = 'https://api.minecraftservices.com/authentication/login_with_xbox';
const MC_PROFILE_URL = 'https://api.minecraftservices.com/minecraft/profile';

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
  const trimmed = rawInput.trim();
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

  // colon-separated username:uuid:token
  if (trimmed.includes(':') && !trimmed.includes(' ')) {
    const parts = trimmed.split(':');
    const last = parts[parts.length - 1];
    if (parts.length >= 3 && last.length > 20) {
      return last.trim();
    }
  }

  return trimmed.replace(/^Bearer\s+/i, '').trim();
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
    headers: { Authorization: `Bearer ${accessToken}` },
  });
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

function getAzureClientId(): string {
  const custom = loadSettings().azureClientId.trim();
  return custom.length > 8 ? custom : DEFAULT_AZURE_CLIENT_ID;
}

export async function startMicrosoftDeviceLogin(): Promise<MicrosoftDeviceFlow> {
  const clientId = getAzureClientId();
  const body = new URLSearchParams({
    client_id: clientId,
    scope: 'XboxLive.signin offline_access',
  });
  const res = await fetch(MS_DEVICE_CODE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = (await res.json()) as {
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

async function exchangeMsTokenForMinecraft(msAccessToken: string): Promise<{
  mcAccessToken: string;
  username: string;
  uuid: string;
}> {
  const xblRes = await fetch(XBL_AUTH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      Properties: {
        AuthMethod: 'RPS',
        SiteName: 'user.auth.xboxlive.com',
        RpsTicket: `d=${msAccessToken}`,
      },
      RelyingParty: 'http://auth.xboxlive.com',
      TokenType: 'JWT',
    }),
  });
  if (!xblRes.ok) {
    throw new Error(
      trMain(
        `Xác thực Xbox Live thất bại (HTTP ${xblRes.status}).`,
        `Xbox Live authentication failed (HTTP ${xblRes.status}).`,
      ),
    );
  }
  const xblData = (await xblRes.json()) as {
    Token: string;
    DisplayClaims: { xui: Array<{ uhs: string }> };
  };
  const userHash = xblData.DisplayClaims.xui[0].uhs;

  const xstsRes = await fetch(XSTS_AUTH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      Properties: { SandboxId: 'RETAIL', UserTokens: [xblData.Token] },
      RelyingParty: 'rp://api.minecraftservices.com/',
      TokenType: 'JWT',
    }),
  });
  if (!xstsRes.ok) {
    throw new Error(
      trMain(
        `Xác thực XSTS thất bại (HTTP ${xstsRes.status}). Kiểm tra tài khoản Xbox của bạn.`,
        `XSTS authorization failed (HTTP ${xstsRes.status}). Check your Xbox account.`,
      ),
    );
  }
  const xstsData = (await xstsRes.json()) as { Token: string };

  const mcRes = await fetch(MC_LOGIN_XBOX_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identityToken: `XBL3.0 x=${userHash};${xstsData.Token}` }),
  });
  if (!mcRes.ok) {
    throw new Error(
      trMain(
        `Đăng nhập dịch vụ Minecraft thất bại (HTTP ${mcRes.status}).`,
        `Minecraft Services sign-in failed (HTTP ${mcRes.status}).`,
      ),
    );
  }
  const mcData = (await mcRes.json()) as { access_token: string };
  const profile = await fetchMinecraftProfile(mcData.access_token);
  return { mcAccessToken: mcData.access_token, username: profile.name, uuid: profile.id };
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
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!res.ok) {
    if (data.error === 'authorization_pending' || data.error === 'slow_down') {
      return { status: 'pending' };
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
    const mc = await exchangeMsTokenForMinecraft(data.access_token);
    const id = `ms:${mc.uuid}`;
    const profile: AccountProfile = {
      id,
      type: 'microsoft',
      username: mc.username,
      uuid: mc.uuid,
      avatarUrl: buildAvatarUrl(mc.username, mc.uuid),
      tokenExpiresAt: extractJwtExpiryMs(mc.mcAccessToken) ?? Date.now() + 23 * 3600 * 1000,
      createdAt: Date.now(),
      lastUsedAt: Date.now(),
      active: true,
    };
    setAccountSecrets(id, {
      accessToken: mc.mcAccessToken,
      refreshToken: data.refresh_token,
    });
    return { status: 'complete', account: upsertAccount(profile) };
  } catch (err) {
    return {
      status: 'error',
      error: err instanceof Error ? err.message : trMain('Lỗi đổi mã phiên Minecraft.', 'Failed to exchange Minecraft token.'),
    };
  }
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
  const clientId = getAzureClientId();
  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: 'refresh_token',
    refresh_token: secrets.refreshToken,
    scope: 'XboxLive.signin offline_access',
  });
  const res = await fetch(MS_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description ??
        trMain('Không thể làm mới phiên đăng nhập Microsoft.', 'Unable to refresh Microsoft session.'),
    );
  }
  const mc = await exchangeMsTokenForMinecraft(data.access_token);
  const profile: AccountProfile = {
    id,
    type: 'microsoft',
    username: mc.username,
    uuid: mc.uuid,
    avatarUrl: buildAvatarUrl(mc.username, mc.uuid),
    tokenExpiresAt: extractJwtExpiryMs(mc.mcAccessToken) ?? Date.now() + 23 * 3600 * 1000,
    createdAt: loadAccountsMeta().find((a) => a.id === id)?.createdAt ?? Date.now(),
    lastUsedAt: Date.now(),
    active: true,
  };
  setAccountSecrets(id, {
    accessToken: mc.mcAccessToken,
    refreshToken: data.refresh_token ?? secrets.refreshToken,
  });
  return upsertAccount(profile);
}

export async function addAuthlibAccount(
  serverUrlRaw: string,
  username: string,
  password: string,
): Promise<AccountProfile> {
  const baseUrl = serverUrlRaw.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(baseUrl)) {
    throw new Error(
      trMain(
        'Địa chỉ máy chủ Authlib phải bắt đầu bằng http:// hoặc https://',
        'Authlib server URL must start with http:// or https://',
      ),
    );
  }
  const clientToken = crypto.randomUUID().replace(/-/g, '');
  const endpoint = baseUrl.endsWith('/authserver')
    ? `${baseUrl}/authenticate`
    : `${baseUrl}/authserver/authenticate`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      agent: { name: 'Minecraft', version: 1 },
      username: username.trim(),
      password,
      clientToken,
      requestUser: true,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    accessToken?: string;
    clientToken?: string;
    selectedProfile?: { id: string; name: string };
    errorMessage?: string;
  };
  if (!res.ok || !data.accessToken || !data.selectedProfile) {
    throw new Error(
      data.errorMessage ??
        trMain(`Đăng nhập Authlib thất bại (HTTP ${res.status}).`, `Authlib sign-in failed (HTTP ${res.status}).`),
    );
  }
  const uuid = formatUuidDashes(data.selectedProfile.id);
  const id = `authlib:${uuid}`;
  const profile: AccountProfile = {
    id,
    type: 'authlib',
    username: data.selectedProfile.name,
    uuid,
    avatarUrl: buildAvatarUrl(data.selectedProfile.name, uuid),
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
