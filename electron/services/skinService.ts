import { app, dialog } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { MojangSkinState, SavedSkinItem, SkinVariant } from '@shared/types';
import { refreshMicrosoftAccount } from './authService';
import { getAccountSecrets, loadAccountsMeta, saveAccountsMeta } from './storageService';
import { trMain } from './i18nMain';

async function getValidMojangAccessToken(accountId: string, forceRefresh = false): Promise<string | undefined> {
  const account = loadAccountsMeta().find((a) => a.id === accountId);
  if (!account) return undefined;
  if (
    account.type === 'microsoft' &&
    (forceRefresh || (account.tokenExpiresAt !== undefined && account.tokenExpiresAt - Date.now() < 5 * 60 * 1000))
  ) {
    try {
      await refreshMicrosoftAccount(accountId);
    } catch {
      // fall through to stored token
    }
  }
  return getAccountSecrets(accountId).accessToken;
}

const MC_PROFILE_URL = 'https://api.minecraftservices.com/minecraft/profile';
const MC_SKINS_URL = 'https://api.minecraftservices.com/minecraft/profile/skins';
const MC_CAPES_URL = 'https://api.minecraftservices.com/minecraft/profile/capes/active';

function getSkinsDir(): string {
  const dir = path.join(app.getPath('userData'), 'skins');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getWardrobeFile(): string {
  return path.join(getSkinsDir(), 'wardrobe.json');
}

function getOfflineMapFile(): string {
  return path.join(getSkinsDir(), 'offline-assigned.json');
}

function readWardrobeRaw(): Array<Omit<SavedSkinItem, 'dataUrl'>> {
  const file = getWardrobeFile();
  if (!fs.existsSync(file)) return [];
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8')) as Array<Omit<SavedSkinItem, 'dataUrl'>>;
  } catch {
    return [];
  }
}

function writeWardrobeRaw(items: Array<Omit<SavedSkinItem, 'dataUrl'>>): void {
  fs.writeFileSync(getWardrobeFile(), JSON.stringify(items, null, 2), 'utf-8');
}

function readOfflineSkinMap(): Record<string, { skinId: string; variant: SkinVariant }> {
  const file = getOfflineMapFile();
  if (!fs.existsSync(file)) return {};
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8')) as Record<string, { skinId: string; variant: SkinVariant }>;
  } catch {
    return {};
  }
}

function writeOfflineSkinMap(map: Record<string, { skinId: string; variant: SkinVariant }>): void {
  fs.writeFileSync(getOfflineMapFile(), JSON.stringify(map, null, 2), 'utf-8');
}

function fileToDataUrl(filePath: string): string {
  const buf = fs.readFileSync(filePath);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

function validateMinecraftSkinPng(buf: Buffer): { width: number; height: number } {
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 32 || !buf.subarray(0, 8).equals(pngSig)) {
    throw new Error(trMain('Tệp không phải định dạng ảnh PNG hợp lệ.', 'File is not a valid PNG image.'));
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (!((width === 64 && (height === 64 || height === 32)) || (width === 128 && height === 128))) {
    throw new Error(
      trMain(
        `Kích thước trang phục không hợp lệ (${width}x${height}). Cần ảnh 64x64 hoặc 64x32.`,
        `Invalid skin dimensions (${width}x${height}). Expected 64x64 or 64x32.`,
      ),
    );
  }
  return { width, height };
}

export function listWardrobeSkins(): SavedSkinItem[] {
  const raw = readWardrobeRaw();
  const out: SavedSkinItem[] = [];
  for (const item of raw) {
    if (!fs.existsSync(item.filePath)) continue;
    try {
      out.push({ ...item, dataUrl: fileToDataUrl(item.filePath) });
    } catch {
      // skip unreadable file
    }
  }
  return out.sort((a, b) => b.createdAt - a.createdAt);
}

function saveSkinBuffer(buf: Buffer, name: string, variant: SkinVariant, source: SavedSkinItem['source']): SavedSkinItem {
  validateMinecraftSkinPng(buf);
  const id = `skin-${crypto.randomBytes(6).toString('hex')}`;
  const filePath = path.join(getSkinsDir(), `${id}.png`);
  fs.writeFileSync(filePath, buf);
  const entry: Omit<SavedSkinItem, 'dataUrl'> = {
    id,
    name: name.trim() || trMain('Trang phục mới', 'New skin'),
    variant,
    filePath,
    source,
    createdAt: Date.now(),
  };
  const all = readWardrobeRaw();
  all.unshift(entry);
  writeWardrobeRaw(all);
  return { ...entry, dataUrl: fileToDataUrl(filePath) };
}

export async function importSkinFromFile(name?: string, variant: SkinVariant = 'classic'): Promise<SavedSkinItem | null> {
  const res = await dialog.showOpenDialog({
    title: trMain('Chọn tệp trang phục Minecraft (.png 64x64 hoặc 64x32)', 'Select Minecraft skin PNG (64x64 or 64x32)'),
    filters: [{ name: trMain('Ảnh trang phục Minecraft (PNG)', 'Minecraft Skin PNG'), extensions: ['png'] }],
    properties: ['openFile'],
  });
  if (res.canceled || res.filePaths.length === 0) return null;
  const src = res.filePaths[0];
  const buf = fs.readFileSync(src);
  const baseName = name && name.trim() ? name.trim() : path.basename(src, '.png');
  return saveSkinBuffer(buf, baseName, variant, 'upload');
}

export async function importSkinByUsername(usernameRaw: string, variant: SkinVariant = 'classic'): Promise<SavedSkinItem> {
  const username = usernameRaw.trim();
  if (!/^[a-zA-Z0-9_]{3,16}$/.test(username)) {
    throw new Error(trMain('Tên người chơi không hợp lệ (3–16 ký tự).', 'Invalid player name (3–16 characters).'));
  }
  const url = `https://mc-heads.net/skin/${encodeURIComponent(username)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      trMain(
        `Không tải được trang phục của ${username} (HTTP ${res.status}).`,
        `Unable to fetch skin for ${username} (HTTP ${res.status}).`,
      ),
    );
  }
  const buf = Buffer.from(await res.arrayBuffer());
  return saveSkinBuffer(buf, username, variant, 'username');
}

export function deleteWardrobeSkin(skinId: string): SavedSkinItem[] {
  const all = readWardrobeRaw();
  const target = all.find((s) => s.id === skinId);
  if (target && fs.existsSync(target.filePath)) {
    try {
      fs.unlinkSync(target.filePath);
    } catch {
      // ignore
    }
  }
  writeWardrobeRaw(all.filter((s) => s.id !== skinId));
  return listWardrobeSkins();
}

export async function getActiveAccountSkin(accountId: string): Promise<MojangSkinState> {
  const account = loadAccountsMeta().find((a) => a.id === accountId);
  if (!account) {
    return { variant: 'classic', capes: [], supportsUpload: false };
  }

  if (account.type === 'offline' || account.type === 'authlib') {
    const map = readOfflineSkinMap();
    const assigned = map[accountId];
    if (assigned) {
      const skin = readWardrobeRaw().find((s) => s.id === assigned.skinId);
      if (skin && fs.existsSync(skin.filePath)) {
        return {
          activeSkinDataUrl: fileToDataUrl(skin.filePath),
          variant: assigned.variant,
          capes: [],
          supportsUpload: true,
        };
      }
    }
    return { variant: 'classic', capes: [], supportsUpload: true };
  }

  const initialToken = await getValidMojangAccessToken(accountId);
  if (!initialToken) {
    return { variant: 'classic', capes: [], supportsUpload: false };
  }

  try {
    let res = await fetch(MC_PROFILE_URL, {
      headers: { Authorization: `Bearer ${initialToken}` },
      signal: AbortSignal.timeout(12000),
    });
    if (res.status === 401 && account.type === 'microsoft') {
      const refreshedToken = await getValidMojangAccessToken(accountId, true);
      if (refreshedToken) {
        res = await fetch(MC_PROFILE_URL, {
          headers: { Authorization: `Bearer ${refreshedToken}` },
          signal: AbortSignal.timeout(12000),
        });
      }
    }
    if (!res.ok) {
      return { variant: 'classic', capes: [], supportsUpload: true };
    }
    const data = (await res.json()) as {
      skins?: Array<{ url: string; state: string; variant?: string }>;
      capes?: Array<{ id: string; alias: string; state: string; url: string }>;
    };
    const activeSkin = data.skins?.find((s) => s.state === 'ACTIVE') ?? data.skins?.[0];
    let activeSkinDataUrl: string | undefined;
    if (activeSkin?.url) {
      try {
        const imgRes = await fetch(activeSkin.url);
        if (imgRes.ok) {
          const imgBuf = Buffer.from(await imgRes.arrayBuffer());
          activeSkinDataUrl = `data:image/png;base64,${imgBuf.toString('base64')}`;
        }
      } catch {
        // fallback to URL
      }
    }
    return {
      activeSkinDataUrl,
      activeSkinUrl: activeSkin?.url,
      variant: activeSkin?.variant?.toLowerCase() === 'slim' ? 'slim' : 'classic',
      capes: data.capes ?? [],
      supportsUpload: true,
    };
  } catch {
    return { variant: 'classic', capes: [], supportsUpload: true };
  }
}

export async function applySkinToAccount(
  accountId: string,
  skinId: string,
  variant: SkinVariant,
): Promise<{ ok: boolean; message: string; avatarUrl?: string }> {
  const account = loadAccountsMeta().find((a) => a.id === accountId);
  if (!account) throw new Error(trMain('Không tìm thấy tài khoản.', 'Account not found.'));
  const skin = readWardrobeRaw().find((s) => s.id === skinId);
  if (!skin || !fs.existsSync(skin.filePath)) {
    throw new Error(trMain('Không tìm thấy tệp trang phục trong tủ.', 'Skin file not found in wardrobe.'));
  }

  if (account.type === 'offline' || account.type === 'authlib') {
    const map = readOfflineSkinMap();
    map[accountId] = { skinId, variant };
    writeOfflineSkinMap(map);
    return {
      ok: true,
      message: trMain(
        `Đã lưu trang phục "${skin.name}" cho hồ sơ cục bộ ${account.username}.`,
        `Saved skin "${skin.name}" for local profile ${account.username}.`,
      ),
    };
  }

  let token = await getValidMojangAccessToken(accountId);
  if (!token) {
    throw new Error(
      trMain(
        'Không tìm thấy mã phiên để tải trang phục lên Mojang.',
        'No access token available to upload skin to Mojang.',
      ),
    );
  }

  const pngBuf = fs.readFileSync(skin.filePath);
  const uploadWithToken = (accessTok: string) => {
    const form = new FormData();
    form.append('variant', variant);
    form.append('file', new Blob([pngBuf], { type: 'image/png' }), `${skin.id}.png`);
    return fetch(MC_SKINS_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessTok}` },
      body: form,
      signal: AbortSignal.timeout(15000),
    });
  };

  let res = await uploadWithToken(token);
  if (res.status === 401 && account.type === 'microsoft') {
    const refreshed = await getValidMojangAccessToken(accountId, true);
    if (refreshed) {
      token = refreshed;
      res = await uploadWithToken(token);
    }
  }
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(
      trMain(
        `Tải trang phục lên Mojang thất bại (HTTP ${res.status}): ${txt.slice(0, 120)}`,
        `Mojang skin upload failed (HTTP ${res.status}): ${txt.slice(0, 120)}`,
      ),
    );
  }

  // Bust avatar cache
  const nextAvatar = `https://mc-heads.net/avatar/${account.uuid.replace(/-/g, '')}/64?t=${Date.now()}`;
  const updated = loadAccountsMeta().map((a) => (a.id === accountId ? { ...a, avatarUrl: nextAvatar } : a));
  saveAccountsMeta(updated);

  const variantLabel = variant === 'slim' ? trMain('Thon gọn', 'Slim') : trMain('Cổ điển', 'Classic');
  return {
    ok: true,
    message: trMain(
      `Đã cập nhật trang phục "${skin.name}" (${variantLabel}) lên Mojang cho ${account.username}.`,
      `Updated skin "${skin.name}" (${variantLabel}) on Mojang for ${account.username}.`,
    ),
    avatarUrl: nextAvatar,
  };
}

export async function setActiveCape(accountId: string, capeId: string | null): Promise<{ ok: boolean }> {
  const account = loadAccountsMeta().find((a) => a.id === accountId);
  let token = await getValidMojangAccessToken(accountId);
  if (!token) {
    throw new Error(
      trMain('Tài khoản này chưa hỗ trợ áo choàng Mojang.', 'This account does not support Mojang capes.'),
    );
  }
  const sendReq = (accessTok: string) =>
    capeId
      ? fetch(MC_CAPES_URL, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${accessTok}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ capeId }),
          signal: AbortSignal.timeout(12000),
        })
      : fetch(MC_CAPES_URL, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessTok}` },
          signal: AbortSignal.timeout(12000),
        });
  let res = await sendReq(token);
  if (res.status === 401 && account?.type === 'microsoft') {
    const refreshed = await getValidMojangAccessToken(accountId, true);
    if (refreshed) {
      token = refreshed;
      res = await sendReq(token);
    }
  }
  if (!res.ok) {
    throw new Error(
      trMain(`Không thể thay đổi áo choàng (HTTP ${res.status}).`, `Unable to update cape (HTTP ${res.status}).`),
    );
  }
  return { ok: true };
}
