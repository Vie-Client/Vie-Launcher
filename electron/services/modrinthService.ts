import { dialog } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  FpsPackResult,
  InstalledMod,
  LoaderType,
  ModrinthProject,
} from '@shared/types';
import { CURATED_FPS_MOD_SLUGS } from './fpsOptimizer';
import { loadInstances, loadSettings } from './storageService';

const MODRINTH_API = 'https://api.modrinth.com/v2';
const USER_AGENT = 'VieLauncher/1.0.0 (GPLv3 OSS)';

export function getInstanceModsDir(instanceId: string): string {
  const settings = loadSettings();
  const dir = path.join(settings.instancesDir, instanceId, '.minecraft', 'mods');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export async function searchModrinth(
  query: string,
  mcVersion: string,
  loader: LoaderType,
  limit = 20,
): Promise<ModrinthProject[]> {
  const facets: string[][] = [[`versions:${mcVersion}`], ['project_type:mod']];
  if (loader === 'fabric') {
    facets.push(['categories:fabric']);
  }
  const url = new URL(`${MODRINTH_API}/search`);
  url.searchParams.set('query', query.trim());
  url.searchParams.set('facets', JSON.stringify(facets));
  url.searchParams.set('limit', String(limit));

  const res = await fetch(url.toString(), { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) {
    throw new Error(`Không thể kết nối Modrinth (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as {
    hits: Array<{
      project_id: string;
      slug: string;
      title: string;
      description: string;
      author: string;
      downloads: number;
      icon_url?: string;
      categories?: string[];
      latest_version?: string;
    }>;
  };
  return data.hits.map((h) => ({
    projectId: h.project_id,
    slug: h.slug,
    title: h.title,
    description: h.description,
    author: h.author,
    downloads: h.downloads,
    iconUrl: h.icon_url ?? '',
    categories: h.categories ?? [],
    latestVersion: h.latest_version,
  }));
}

interface ModrinthVersionFile {
  hashes?: { sha512?: string; sha1?: string };
  url: string;
  filename: string;
  primary: boolean;
  size: number;
}

export async function installModrinthMod(
  instanceId: string,
  slugOrId: string,
): Promise<InstalledMod> {
  const inst = loadInstances().find((i) => i.id === instanceId);
  if (!inst) throw new Error('Không tìm thấy hồ sơ game.');

  const url = new URL(`${MODRINTH_API}/project/${encodeURIComponent(slugOrId)}/version`);
  url.searchParams.set('game_versions', JSON.stringify([inst.mcVersion]));
  url.searchParams.set('loaders', JSON.stringify([inst.loader === 'fabric' ? 'fabric' : 'vanilla']));

  const res = await fetch(url.toString(), { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) {
    throw new Error(`Không tải được phiên bản mod "${slugOrId}" (HTTP ${res.status}).`);
  }
  const versions = (await res.json()) as Array<{ files: ModrinthVersionFile[]; name: string }>;
  if (!versions.length) {
    throw new Error(`Chưa có bản "${slugOrId}" tương thích Minecraft ${inst.mcVersion} (${inst.loader}).`);
  }
  const primaryFile = versions[0].files.find((f) => f.primary) ?? versions[0].files[0];
  if (!primaryFile) throw new Error('Phiên bản mod không chứa tệp JAR.');

  const modsDir = getInstanceModsDir(instanceId);
  const destPath = path.join(modsDir, primaryFile.filename);

  const jarRes = await fetch(primaryFile.url, { headers: { 'User-Agent': USER_AGENT } });
  if (!jarRes.ok) {
    throw new Error(`Tải tệp JAR thất bại (HTTP ${jarRes.status}).`);
  }
  const buf = Buffer.from(await jarRes.arrayBuffer());
  if (primaryFile.hashes?.sha512) {
    const actual = crypto.createHash('sha512').update(buf).digest('hex');
    if (actual.toLowerCase() !== primaryFile.hashes.sha512.toLowerCase()) {
      throw new Error(`Sai lệch mã kiểm tra SHA-512 cho tệp ${primaryFile.filename}.`);
    }
  }
  fs.writeFileSync(destPath, buf);
  const stat = fs.statSync(destPath);
  return {
    filename: primaryFile.filename,
    displayName: primaryFile.filename.replace(/\.jar(\.disabled)?$/i, ''),
    sizeBytes: stat.size,
    enabled: true,
    modifiedAt: stat.mtimeMs,
  };
}

export async function installFpsPack(instanceId: string): Promise<FpsPackResult> {
  const existing = listInstalledMods(instanceId).map((m) => m.filename.toLowerCase());
  const installed: string[] = [];
  const skipped: string[] = [];
  const failed: string[] = [];

  for (const slug of CURATED_FPS_MOD_SLUGS) {
    const token = slug.replace(/-/g, '').toLowerCase();
    if (existing.some((f) => f.replace(/[-_]/g, '').includes(token))) {
      skipped.push(slug);
      continue;
    }
    try {
      const mod = await installModrinthMod(instanceId, slug);
      installed.push(mod.filename);
    } catch {
      failed.push(slug);
    }
  }
  return { installed, skipped, failed };
}

export function listInstalledMods(instanceId: string): InstalledMod[] {
  const modsDir = getInstanceModsDir(instanceId);
  if (!fs.existsSync(modsDir)) return [];
  return fs
    .readdirSync(modsDir)
    .filter((f) => f.endsWith('.jar') || f.endsWith('.jar.disabled'))
    .map((filename) => {
      const stat = fs.statSync(path.join(modsDir, filename));
      const enabled = filename.endsWith('.jar');
      return {
        filename,
        displayName: filename.replace(/\.jar(\.disabled)?$/i, ''),
        sizeBytes: stat.size,
        enabled,
        modifiedAt: stat.mtimeMs,
      };
    })
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export function toggleMod(instanceId: string, filename: string): InstalledMod[] {
  const modsDir = getInstanceModsDir(instanceId);
  const src = path.join(modsDir, path.basename(filename));
  if (fs.existsSync(src)) {
    const dst = filename.endsWith('.disabled')
      ? src.slice(0, -'.disabled'.length)
      : `${src}.disabled`;
    fs.renameSync(src, dst);
  }
  return listInstalledMods(instanceId);
}

export function removeMod(instanceId: string, filename: string): InstalledMod[] {
  const modsDir = getInstanceModsDir(instanceId);
  const target = path.join(modsDir, path.basename(filename));
  if (fs.existsSync(target)) {
    fs.unlinkSync(target);
  }
  return listInstalledMods(instanceId);
}

export async function importLocalModJar(instanceId: string): Promise<InstalledMod | null> {
  const res = await dialog.showOpenDialog({
    title: 'Chọn tệp mod (.jar) để thêm vào hồ sơ',
    filters: [{ name: 'Minecraft Mod JAR', extensions: ['jar'] }],
    properties: ['openFile'],
  });
  if (res.canceled || res.filePaths.length === 0) return null;
  const src = res.filePaths[0];
  const filename = path.basename(src);
  const dst = path.join(getInstanceModsDir(instanceId), filename);
  fs.copyFileSync(src, dst);
  const stat = fs.statSync(dst);
  return {
    filename,
    displayName: filename.replace(/\.jar$/i, ''),
    sizeBytes: stat.size,
    enabled: true,
    modifiedAt: stat.mtimeMs,
  };
}
