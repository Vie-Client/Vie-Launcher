import { dialog } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type {
  FpsPackResult,
  InstalledMod,
  LoaderType,
  ModrinthProject,
} from '@shared/types';
import { CURATED_FPS_MOD_SLUGS, KNOWN_LIBRARY_MOD_IDS } from './fpsOptimizer';
import { trMain } from './i18nMain';
import { loadInstances, loadSettings } from './storageService';

const MODRINTH_API = 'https://api.modrinth.com/v2';
const USER_AGENT = 'VieLauncher/1.0.0 (GPLv3 OSS)';
const MOD_INDEX_FILE = '.vie-mods-index.json';
const MAX_DEP_DEPTH = 5;

export interface ModIndexEntry {
  filename: string;
  projectId: string;
  slug?: string;
  versionId: string;
  modId?: string;
  version?: string;
  isLibrary: boolean;
  installedAt: number;
}

type ModIndexMap = Record<string, ModIndexEntry>;

export interface FabricJarMeta {
  modId: string;
  name: string;
  version: string;
  provides: string[];
  depends: Record<string, string | string[]>;
  breaks: Record<string, string | string[]>;
}

interface ModrinthVersionFile {
  hashes?: { sha512?: string; sha1?: string };
  url: string;
  filename: string;
  primary: boolean;
  size: number;
}

interface ModrinthDependency {
  version_id: string | null;
  project_id: string | null;
  file_name: string | null;
  dependency_type: 'required' | 'optional' | 'incompatible' | 'embedded';
}

interface ModrinthVersion {
  id: string;
  project_id: string;
  name: string;
  version_number: string;
  version_type?: 'release' | 'beta' | 'alpha';
  game_versions?: string[];
  loaders?: string[];
  files: ModrinthVersionFile[];
  dependencies?: ModrinthDependency[];
}

export function getInstanceModsDir(instanceId: string): string {
  const settings = loadSettings();
  const dir = path.join(settings.instancesDir, instanceId, '.minecraft', 'mods');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function loadModIndex(modsDir: string): ModIndexMap {
  const idxPath = path.join(modsDir, MOD_INDEX_FILE);
  try {
    if (!fs.existsSync(idxPath)) return {};
    const parsed = JSON.parse(fs.readFileSync(idxPath, 'utf-8')) as ModIndexMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveModIndex(modsDir: string, index: ModIndexMap): void {
  const idxPath = path.join(modsDir, MOD_INDEX_FILE);
  try {
    fs.writeFileSync(idxPath, JSON.stringify(index, null, 2), 'utf-8');
  } catch {
    // non-fatal
  }
}

/**
 * Lightweight zero-dependency ZIP Central Directory reader to extract `fabric.mod.json`
 * from any `.jar` in `mods/`. Gives exact `id`, `provides`, `depends`, and `breaks`
 * so mods never collide on substring filenames (e.g. `sodium-extra` vs `sodium`).
 */
export function inspectFabricJarBuffer(buf: Buffer): FabricJarMeta | null {
  try {
    // Locate End of Central Directory (EOCD) signature 0x06054b50 within last 65KB
    const minPos = Math.max(0, buf.length - 65557);
    let eocdPos = -1;
    for (let i = buf.length - 22; i >= minPos; i--) {
      if (buf.readUInt32LE(i) === 0x06054b50) {
        eocdPos = i;
        break;
      }
    }
    if (eocdPos < 0) return null;

    const totalEntries = buf.readUInt16LE(eocdPos + 10);
    const cdOffset = buf.readUInt32LE(eocdPos + 16);
    if (cdOffset >= buf.length) return null;

    let ptr = cdOffset;
    for (let idx = 0; idx < totalEntries && ptr + 46 <= buf.length; idx++) {
      if (buf.readUInt32LE(ptr) !== 0x02014b50) break;
      const compression = buf.readUInt16LE(ptr + 10);
      const compSize = buf.readUInt32LE(ptr + 20);
      const nameLen = buf.readUInt16LE(ptr + 28);
      const extraLen = buf.readUInt16LE(ptr + 30);
      const commentLen = buf.readUInt16LE(ptr + 32);
      const localHeaderOffset = buf.readUInt32LE(ptr + 42);
      const entryName = buf.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf-8');
      ptr += 46 + nameLen + extraLen + commentLen;

      if (entryName !== 'fabric.mod.json') continue;
      if (localHeaderOffset + 30 > buf.length) return null;
      if (buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) return null;

      const lhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
      const lhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
      const dataEnd = dataStart + compSize;
      if (dataEnd > buf.length) return null;

      const slice = buf.subarray(dataStart, dataEnd);
      let rawJson: Buffer;
      if (compression === 0) {
        rawJson = slice;
      } else if (compression === 8) {
        rawJson = zlib.inflateRawSync(slice);
      } else {
        return null;
      }

      // Strip UTF-8 BOM and accidental control newlines inside strings that some modders ship in fabric.mod.json
      const sanitized = rawJson
        .toString('utf-8')
        .replace(/^\uFEFF/, '')
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ');
      const parsed = JSON.parse(sanitized) as {
        id?: string;
        name?: string;
        version?: string;
        provides?: unknown;
        depends?: Record<string, string | string[]>;
        breaks?: Record<string, string | string[]>;
        conflicts?: Record<string, string | string[]>;
      };
      if (!parsed || typeof parsed.id !== 'string' || !parsed.id.trim()) return null;

      const provides = Array.isArray(parsed.provides)
        ? parsed.provides.filter((x): x is string => typeof x === 'string')
        : [];
      return {
        modId: parsed.id.trim(),
        name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : parsed.id.trim(),
        version: typeof parsed.version === 'string' ? parsed.version : '',
        provides,
        depends: parsed.depends && typeof parsed.depends === 'object' ? parsed.depends : {},
        breaks: {
          ...(parsed.breaks && typeof parsed.breaks === 'object' ? parsed.breaks : {}),
          ...(parsed.conflicts && typeof parsed.conflicts === 'object' ? parsed.conflicts : {}),
        },
      };
    }
    return null;
  } catch {
    return null;
  }
}

function inspectFabricJarFile(jarPath: string): FabricJarMeta | null {
  try {
    if (!fs.existsSync(jarPath)) return null;
    const st = fs.statSync(jarPath);
    if (!st.isFile() || st.size <= 0 || st.size > 160 * 1024 * 1024) return null;
    return inspectFabricJarBuffer(fs.readFileSync(jarPath));
  } catch {
    return null;
  }
}

export function selectPreferredVersion(versions: ModrinthVersion[]): ModrinthVersion | null {
  if (!versions.length) return null;
  return (
    versions.find((v) => v.version_type === 'release') ??
    versions.find((v) => v.version_type === 'beta') ??
    versions[0]
  );
}

const PROJECT_ID_TO_MOD_IDS: Readonly<Record<string, readonly string[]>> = {
  P7dR8mSH: ['fabric-api', 'fabric'],
  '9s6osm5g': ['cloth-config', 'cloth-config2'],
  eXts2L7r: ['placeholder-api'],
  AANobbMI: ['sodium'],
  '1eAoo2KR': ['yet_another_config_lib_v3', 'yacl'],
  lhGA9TYQ: ['architectury'],
  Ha28R6CL: ['fabric-language-kotlin'],
  Y8uFrUil: ['ukulib'],
  Orvt0mRa: ['indium'],
  mOgUt4GM: ['modmenu'],
};

const SLUG_TO_MOD_IDS: Readonly<Record<string, readonly string[]>> = {
  'fabric-api': ['fabric-api', 'fabric'],
  'cloth-config': ['cloth-config', 'cloth-config2'],
  'placeholder-api': ['placeholder-api'],
  sodium: ['sodium'],
  lithium: ['lithium'],
  'ferrite-core': ['ferritecore'],
  immediatelyfast: ['immediatelyfast'],
  entityculling: ['entityculling'],
  moreculling: ['moreculling'],
  'reeses-sodium-options': ['reeses-sodium-options'],
  'sodium-extra': ['sodium-extra'],
  badoptimizations: ['badoptimizations'],
  krypton: ['krypton'],
  'dynamic-fps': ['dynamic_fps', 'dynamic-fps'],
  modmenu: ['modmenu'],
  yacl: ['yet_another_config_lib_v3', 'yacl'],
  'yet-another-config-lib': ['yet_another_config_lib_v3', 'yacl'],
  indium: ['indium'],
};

interface InstalledInventory {
  byFilename: Map<string, { enabled: boolean; meta: FabricJarMeta | null; entry?: ModIndexEntry }>;
  projectIds: Set<string>;
  modIds: Set<string>;
}

function scanInstalledInventory(modsDir: string, index: ModIndexMap): InstalledInventory {
  const byFilename = new Map<string, { enabled: boolean; meta: FabricJarMeta | null; entry?: ModIndexEntry }>();
  const projectIds = new Set<string>();
  const modIds = new Set<string>();

  if (!fs.existsSync(modsDir)) {
    return { byFilename, projectIds, modIds };
  }

  for (const filename of fs.readdirSync(modsDir)) {
    if (!filename.endsWith('.jar') && !filename.endsWith('.jar.disabled')) continue;
    const enabled = filename.endsWith('.jar');
    const fullPath = path.join(modsDir, filename);
    const meta = inspectFabricJarFile(fullPath);
    const entry = index[filename] ?? index[filename.replace(/\.disabled$/i, '')];
    byFilename.set(filename, { enabled, meta, entry });

    if (enabled) {
      if (entry?.projectId) projectIds.add(entry.projectId);
      if (entry?.modId) modIds.add(entry.modId.toLowerCase());
      if (meta) {
        modIds.add(meta.modId.toLowerCase());
        for (const p of meta.provides) modIds.add(p.toLowerCase());
      }
    }
  }
  return { byFilename, projectIds, modIds };
}

function needsLegacyIndium(mcVersion: string, sodiumVersionNumber: string): boolean {
  // Sodium 0.6+ (MC 1.21.1+ modern builds) embeds FRAPI natively; older Sodium 0.5.x needs Indium.
  const majorMinor = sodiumVersionNumber.trim().match(/^(\d+)\.(\d+)/);
  if (majorMinor) {
    const maj = Number(majorMinor[1]);
    const min = Number(majorMinor[2]);
    if (maj > 0 || (maj === 0 && min >= 6)) return false;
  }
  return /^1\.(18|19|20)(\.|$)/.test(mcVersion) || mcVersion === '1.21' || mcVersion === '1.21.1';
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
    throw new Error(
      trMain(`Không thể kết nối Modrinth (HTTP ${res.status}).`, `Unable to reach Modrinth (HTTP ${res.status}).`),
    );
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

async function fetchCompatibleVersion(
  slugOrProjectId: string,
  mcVersion: string,
  loader: LoaderType,
): Promise<ModrinthVersion> {
  const url = new URL(`${MODRINTH_API}/project/${encodeURIComponent(slugOrProjectId)}/version`);
  url.searchParams.set('game_versions', JSON.stringify([mcVersion]));
  url.searchParams.set('loaders', JSON.stringify([loader === 'fabric' ? 'fabric' : 'vanilla']));

  const res = await fetch(url.toString(), { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) {
    throw new Error(
      trMain(
        `Không tải được phiên bản mod "${slugOrProjectId}" (HTTP ${res.status}).`,
        `Unable to fetch mod versions for "${slugOrProjectId}" (HTTP ${res.status}).`,
      ),
    );
  }
  const versions = (await res.json()) as ModrinthVersion[];
  const chosen = selectPreferredVersion(versions);
  if (!chosen) {
    throw new Error(
      trMain(
        `Chưa có bản "${slugOrProjectId}" tương thích Minecraft ${mcVersion} (${loader}).`,
        `No "${slugOrProjectId}" build compatible with Minecraft ${mcVersion} (${loader}).`,
      ),
    );
  }
  return chosen;
}

async function fetchVersionById(versionId: string): Promise<ModrinthVersion> {
  const res = await fetch(`${MODRINTH_API}/version/${encodeURIComponent(versionId)}`, {
    headers: { 'User-Agent': USER_AGENT },
  });
  if (!res.ok) {
    throw new Error(
      trMain(
        `Không tải được thư viện phụ thuộc (${versionId}, HTTP ${res.status}).`,
        `Unable to fetch dependency version (${versionId}, HTTP ${res.status}).`,
      ),
    );
  }
  return (await res.json()) as ModrinthVersion;
}

interface InternalInstallContext {
  instanceId: string;
  mcVersion: string;
  loader: LoaderType;
  modsDir: string;
  index: ModIndexMap;
  inventory: InstalledInventory;
  visitedProjects: Set<string>;
  librariesInstalled: string[];
}

async function installResolvedVersion(
  ctx: InternalInstallContext,
  ver: ModrinthVersion,
  slugHint: string | undefined,
  isLibrary: boolean,
  depth: number,
): Promise<InstalledMod> {
  ctx.visitedProjects.add(ver.project_id);

  // 1. Refuse if Modrinth explicitly marks an incompatible dependency already active
  const incompatDeps = (ver.dependencies ?? []).filter((d) => d.dependency_type === 'incompatible');
  for (const inc of incompatDeps) {
    const knownIncompatIds = inc.project_id ? (PROJECT_ID_TO_MOD_IDS[inc.project_id] ?? []) : [];
    const hasIncompatModId = knownIncompatIds.some((id) => ctx.inventory.modIds.has(id.toLowerCase()));
    if ((inc.project_id && ctx.inventory.projectIds.has(inc.project_id)) || hasIncompatModId) {
      throw new Error(
        trMain(
          `Mod "${ver.name}" xung đột với một mod đã cài trong hồ sơ.`,
          `Mod "${ver.name}" conflicts with an already installed mod.`,
        ),
      );
    }
  }

  // 2. Recursively install all required library dependencies first
  if (depth < MAX_DEP_DEPTH) {
    const requiredDeps = (ver.dependencies ?? []).filter((d) => d.dependency_type === 'required');
    for (const dep of requiredDeps) {
      if (dep.project_id) {
        const mappedIds = PROJECT_ID_TO_MOD_IDS[dep.project_id] ?? [];
        const alreadyByModId = mappedIds.some((id) => ctx.inventory.modIds.has(id.toLowerCase()));
        if (
          ctx.visitedProjects.has(dep.project_id) ||
          ctx.inventory.projectIds.has(dep.project_id) ||
          alreadyByModId
        ) {
          continue;
        }
        const depVer = await fetchCompatibleVersion(dep.project_id, ctx.mcVersion, ctx.loader);
        if (!ctx.inventory.projectIds.has(depVer.project_id)) {
          const depMod = await installResolvedVersion(ctx, depVer, undefined, true, depth + 1);
          ctx.librariesInstalled.push(depMod.filename);
        }
      } else if (dep.version_id) {
        const depVer = await fetchVersionById(dep.version_id);
        const mappedIds = PROJECT_ID_TO_MOD_IDS[depVer.project_id] ?? [];
        const alreadyByModId = mappedIds.some((id) => ctx.inventory.modIds.has(id.toLowerCase()));
        if (
          !ctx.visitedProjects.has(depVer.project_id) &&
          !ctx.inventory.projectIds.has(depVer.project_id) &&
          !alreadyByModId
        ) {
          const depMod = await installResolvedVersion(ctx, depVer, undefined, true, depth + 1);
          ctx.librariesInstalled.push(depMod.filename);
        }
      }
    }
  }

  // 3. Download primary JAR and verify SHA-512
  const primaryFile = ver.files.find((f) => f.primary) ?? ver.files[0];
  if (!primaryFile) {
    throw new Error(trMain('Phiên bản mod không chứa tệp JAR.', 'Mod release does not contain a JAR file.'));
  }

  const jarRes = await fetch(primaryFile.url, { headers: { 'User-Agent': USER_AGENT } });
  if (!jarRes.ok) {
    throw new Error(
      trMain(`Tải tệp JAR thất bại (HTTP ${jarRes.status}).`, `Failed to download mod JAR (HTTP ${jarRes.status}).`),
    );
  }
  const buf = Buffer.from(await jarRes.arrayBuffer());
  if (primaryFile.hashes?.sha512) {
    const actual = crypto.createHash('sha512').update(buf).digest('hex');
    if (actual.toLowerCase() !== primaryFile.hashes.sha512.toLowerCase()) {
      throw new Error(
        trMain(
          `Sai lệch mã kiểm tra SHA-512 cho tệp ${primaryFile.filename}.`,
          `SHA-512 checksum mismatch for ${primaryFile.filename}.`,
        ),
      );
    }
  }

  const jarMeta = inspectFabricJarBuffer(buf);

  // 4. Remove stale/duplicate JARs of the exact same Modrinth project or Fabric modId (never touch vie_client)
  for (const [existingFile, info] of ctx.inventory.byFilename.entries()) {
    if (existingFile === primaryFile.filename) continue;
    const existingModId = info.meta?.modId?.toLowerCase();
    if (existingModId === 'vie_client' || existingFile.toLowerCase().includes('vie-loader')) continue;

    const sameProject = Boolean(info.entry?.projectId && info.entry.projectId === ver.project_id);
    const sameModId = Boolean(jarMeta?.modId && existingModId && existingModId === jarMeta.modId.toLowerCase());
    if (sameProject || sameModId) {
      try {
        const oldPath = path.join(ctx.modsDir, existingFile);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
        delete ctx.index[existingFile];
        ctx.inventory.byFilename.delete(existingFile);
      } catch {
        // non-fatal
      }
    }
  }

  const destPath = path.join(ctx.modsDir, primaryFile.filename);
  fs.writeFileSync(destPath, buf);
  const stat = fs.statSync(destPath);

  const detectedLib =
    isLibrary ||
    Boolean(jarMeta?.modId && KNOWN_LIBRARY_MOD_IDS.has(jarMeta.modId.toLowerCase())) ||
    Boolean(slugHint && KNOWN_LIBRARY_MOD_IDS.has(slugHint.toLowerCase()));

  const indexEntry: ModIndexEntry = {
    filename: primaryFile.filename,
    projectId: ver.project_id,
    slug: slugHint,
    versionId: ver.id,
    modId: jarMeta?.modId,
    version: jarMeta?.version || ver.version_number,
    isLibrary: detectedLib,
    installedAt: Date.now(),
  };
  ctx.index[primaryFile.filename] = indexEntry;
  ctx.inventory.byFilename.set(primaryFile.filename, {
    enabled: true,
    meta: jarMeta,
    entry: indexEntry,
  });
  ctx.inventory.projectIds.add(ver.project_id);
  if (jarMeta) {
    ctx.inventory.modIds.add(jarMeta.modId.toLowerCase());
    for (const p of jarMeta.provides) ctx.inventory.modIds.add(p.toLowerCase());
  }

  // 5. Legacy Sodium (<0.6 on MC <=1.21.1) needs Indium for Fabric Rendering API compatibility
  if (
    (jarMeta?.modId === 'sodium' || slugHint === 'sodium') &&
    needsLegacyIndium(ctx.mcVersion, ver.version_number) &&
    !ctx.inventory.modIds.has('indium') &&
    depth < MAX_DEP_DEPTH
  ) {
    try {
      const indiumVer = await fetchCompatibleVersion('indium', ctx.mcVersion, ctx.loader);
      if (!ctx.inventory.projectIds.has(indiumVer.project_id)) {
        const indMod = await installResolvedVersion(ctx, indiumVer, 'indium', true, depth + 1);
        ctx.librariesInstalled.push(indMod.filename);
      }
    } catch {
      // non-fatal if Indium has no build for that patch
    }
  }

  return {
    filename: primaryFile.filename,
    displayName: jarMeta?.name || primaryFile.filename.replace(/\.jar(\.disabled)?$/i, ''),
    sizeBytes: stat.size,
    enabled: true,
    modifiedAt: stat.mtimeMs,
    modId: jarMeta?.modId,
    version: jarMeta?.version || ver.version_number,
    isLibrary: detectedLib,
  };
}

export async function installModrinthMod(
  instanceId: string,
  slugOrId: string,
): Promise<InstalledMod> {
  const inst = loadInstances().find((i) => i.id === instanceId);
  if (!inst) throw new Error(trMain('Không tìm thấy hồ sơ game.', 'Instance profile not found.'));
  if (inst.loader !== 'fabric') {
    throw new Error(
      trMain(
        'Chỉ hồ sơ Fabric mới cài được mod. Hãy chuyển hồ sơ sang Fabric.',
        'Mods require a Fabric profile. Switch this instance to Fabric first.',
      ),
    );
  }

  const modsDir = getInstanceModsDir(instanceId);
  const index = loadModIndex(modsDir);
  const inventory = scanInstalledInventory(modsDir, index);
  const ctx: InternalInstallContext = {
    instanceId,
    mcVersion: inst.mcVersion,
    loader: inst.loader,
    modsDir,
    index,
    inventory,
    visitedProjects: new Set<string>(),
    librariesInstalled: [],
  };

  const ver = await fetchCompatibleVersion(slugOrId, inst.mcVersion, inst.loader);
  const installed = await installResolvedVersion(
    ctx,
    ver,
    slugOrId,
    KNOWN_LIBRARY_MOD_IDS.has(slugOrId.toLowerCase()),
    0,
  );
  saveModIndex(modsDir, ctx.index);
  return {
    ...installed,
    dependenciesInstalled: ctx.librariesInstalled,
  };
}

export async function installFpsPack(instanceId: string): Promise<FpsPackResult> {
  const inst = loadInstances().find((i) => i.id === instanceId);
  if (!inst) throw new Error(trMain('Không tìm thấy hồ sơ game.', 'Instance profile not found.'));
  if (inst.loader !== 'fabric') {
    throw new Error(
      trMain('Gói tối ưu FPS yêu cầu hồ sơ Fabric.', 'The FPS optimization pack requires a Fabric profile.'),
    );
  }

  const modsDir = getInstanceModsDir(instanceId);
  const index = loadModIndex(modsDir);
  const inventory = scanInstalledInventory(modsDir, index);
  const ctx: InternalInstallContext = {
    instanceId,
    mcVersion: inst.mcVersion,
    loader: inst.loader,
    modsDir,
    index,
    inventory,
    visitedProjects: new Set<string>(),
    librariesInstalled: [],
  };

  const installed: string[] = [];
  const skipped: string[] = [];
  const failed: string[] = [];

  for (const slug of CURATED_FPS_MOD_SLUGS) {
    const knownModIds = SLUG_TO_MOD_IDS[slug] ?? [slug];
    const alreadyPresentByModId = knownModIds.some((id) => ctx.inventory.modIds.has(id.toLowerCase()));
    if (alreadyPresentByModId) {
      skipped.push(slug);
      continue;
    }

    try {
      const ver = await fetchCompatibleVersion(slug, inst.mcVersion, inst.loader);
      if (ctx.inventory.projectIds.has(ver.project_id)) {
        skipped.push(slug);
        continue;
      }
      const mod = await installResolvedVersion(
        ctx,
        ver,
        slug,
        KNOWN_LIBRARY_MOD_IDS.has(slug.toLowerCase()),
        0,
      );
      installed.push(mod.filename);
    } catch {
      failed.push(slug);
    }
  }

  saveModIndex(modsDir, ctx.index);
  return {
    installed,
    skipped,
    failed,
    librariesInstalled: ctx.librariesInstalled,
  };
}

export function listInstalledMods(instanceId: string): InstalledMod[] {
  const modsDir = getInstanceModsDir(instanceId);
  if (!fs.existsSync(modsDir)) return [];
  const index = loadModIndex(modsDir);

  return fs
    .readdirSync(modsDir)
    .filter((f) => f.endsWith('.jar') || f.endsWith('.jar.disabled'))
    .map((filename) => {
      const fullPath = path.join(modsDir, filename);
      const stat = fs.statSync(fullPath);
      const enabled = filename.endsWith('.jar');
      const meta = inspectFabricJarFile(fullPath);
      const entry = index[filename] ?? index[filename.replace(/\.disabled$/i, '')];
      const modId = meta?.modId ?? entry?.modId;
      const isLibrary = Boolean(
        entry?.isLibrary || (modId && KNOWN_LIBRARY_MOD_IDS.has(modId.toLowerCase())),
      );
      return {
        filename,
        displayName: meta?.name || filename.replace(/\.jar(\.disabled)?$/i, ''),
        sizeBytes: stat.size,
        enabled,
        modifiedAt: stat.mtimeMs,
        modId,
        version: meta?.version ?? entry?.version,
        isLibrary,
      };
    })
    .sort((a, b) => {
      if (Boolean(a.isLibrary) !== Boolean(b.isLibrary)) {
        return a.isLibrary ? 1 : -1;
      }
      return a.displayName.localeCompare(b.displayName);
    });
}

export function toggleMod(instanceId: string, filename: string): InstalledMod[] {
  const modsDir = getInstanceModsDir(instanceId);
  const base = path.basename(filename);
  const src = path.join(modsDir, base);
  if (fs.existsSync(src)) {
    const dstName = base.endsWith('.disabled')
      ? base.slice(0, -'.disabled'.length)
      : `${base}.disabled`;
    fs.renameSync(src, path.join(modsDir, dstName));
  }
  return listInstalledMods(instanceId);
}

export function removeMod(instanceId: string, filename: string): InstalledMod[] {
  const modsDir = getInstanceModsDir(instanceId);
  const base = path.basename(filename);
  const target = path.join(modsDir, base);
  if (fs.existsSync(target)) {
    fs.unlinkSync(target);
  }
  const index = loadModIndex(modsDir);
  const cleanKey = base.replace(/\.disabled$/i, '');
  if (index[base] || index[cleanKey]) {
    delete index[base];
    delete index[cleanKey];
    saveModIndex(modsDir, index);
  }
  return listInstalledMods(instanceId);
}

export async function importLocalModJar(instanceId: string): Promise<InstalledMod | null> {
  const res = await dialog.showOpenDialog({
    title: trMain('Chọn tệp mod (.jar) để thêm vào hồ sơ', 'Select mod JAR (.jar) to add to profile'),
    filters: [{ name: trMain('Tệp Mod Minecraft (.jar)', 'Minecraft Mod JAR'), extensions: ['jar'] }],
    properties: ['openFile'],
  });
  if (res.canceled || res.filePaths.length === 0) return null;
  const src = res.filePaths[0];
  const filename = path.basename(src);
  const modsDir = getInstanceModsDir(instanceId);
  const dst = path.join(modsDir, filename);
  fs.copyFileSync(src, dst);
  const stat = fs.statSync(dst);
  const meta = inspectFabricJarFile(dst);
  return {
    filename,
    displayName: meta?.name || filename.replace(/\.jar$/i, ''),
    sizeBytes: stat.size,
    enabled: true,
    modifiedAt: stat.mtimeMs,
    modId: meta?.modId,
    version: meta?.version,
    isLibrary: Boolean(meta?.modId && KNOWN_LIBRARY_MOD_IDS.has(meta.modId.toLowerCase())),
  };
}
