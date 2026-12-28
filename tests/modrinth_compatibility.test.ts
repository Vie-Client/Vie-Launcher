import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vie-modrinth-test-'));

vi.mock('electron', () => ({
  app: {
    getPath: () => tempRoot,
  },
  dialog: {
    showOpenDialog: vi.fn(),
  },
}));

vi.mock('../electron/services/storageService', () => ({
  loadSettings: () => ({
    instancesDir: path.join(tempRoot, 'instances'),
  }),
  loadInstances: () => [
    {
      id: 'pvp-12111',
      name: 'Vie PvP 1.21.11',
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
    },
  ],
}));

import {
  inspectFabricJarBuffer,
  installFpsPack,
  installModrinthMod,
  listInstalledMods,
  selectPreferredVersion,
} from '../electron/services/modrinthService';

function buildMinimalJar(entries: Array<{ name: string; content: string; deflate?: boolean }>): Buffer {
  const localParts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf-8');
    const rawBuf = Buffer.from(entry.content, 'utf-8');
    const compMethod = entry.deflate ? 8 : 0;
    const dataBuf = entry.deflate ? zlib.deflateRawSync(rawBuf) : rawBuf;

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0, 6);
    lh.writeUInt16LE(compMethod, 8);
    lh.writeUInt32LE(0, 14);
    lh.writeUInt32LE(dataBuf.length, 18);
    lh.writeUInt32LE(rawBuf.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0, 8);
    cd.writeUInt16LE(compMethod, 10);
    cd.writeUInt32LE(0, 16);
    cd.writeUInt32LE(dataBuf.length, 20);
    cd.writeUInt32LE(rawBuf.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt32LE(offset, 42);

    localParts.push(lh, nameBuf, dataBuf);
    cdParts.push(cd, nameBuf);
    offset += lh.length + nameBuf.length + dataBuf.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

describe('Modrinth Dependency Resolver & Fabric JAR Inspector', () => {
  const origFetch = global.fetch;

  beforeEach(() => {
    fs.rmSync(path.join(tempRoot, 'instances'), { recursive: true, force: true });
  });

  afterEach(() => {
    global.fetch = origFetch;
  });

  it('extracts fabric.mod.json metadata from both stored and deflated JAR buffers', () => {
    const jarBuf = buildMinimalJar([
      {
        name: 'META-INF/MANIFEST.MF',
        content: 'Manifest-Version: 1.0\n',
      },
      {
        name: 'fabric.mod.json',
        deflate: true,
        content: JSON.stringify({
          schemaVersion: 1,
          id: 'cloth-config',
          version: '21.11.153',
          name: 'Cloth Config v21',
          provides: ['cloth-config2'],
          depends: { fabricloader: '>=0.16.0', minecraft: '1.21.11' },
        }),
      },
    ]);

    const meta = inspectFabricJarBuffer(jarBuf);
    expect(meta).not.toBeNull();
    expect(meta?.modId).toBe('cloth-config');
    expect(meta?.name).toBe('Cloth Config v21');
    expect(meta?.version).toBe('21.11.153');
    expect(meta?.provides).toEqual(['cloth-config2']);
  });

  it('prefers stable release versions over beta and alpha builds', () => {
    const chosen = selectPreferredVersion([
      {
        id: 'v-alpha',
        project_id: 'p1',
        name: 'Alpha',
        version_number: '1.0.0-alpha.1',
        version_type: 'alpha',
        files: [],
      },
      {
        id: 'v-beta',
        project_id: 'p1',
        name: 'Beta',
        version_number: '1.0.0-beta.1',
        version_type: 'beta',
        files: [],
      },
      {
        id: 'v-rel',
        project_id: 'p1',
        name: 'Release',
        version_number: '1.0.0',
        version_type: 'release',
        files: [],
      },
    ]);
    expect(chosen?.id).toBe('v-rel');
  });

  it('recursively installs required Modrinth libraries, replaces stale duplicate JARs, and never confuses sodium-extra with sodium', async () => {
    const modsDir = path.join(tempRoot, 'instances', 'pvp-12111', '.minecraft', 'mods');
    fs.mkdirSync(modsDir, { recursive: true });

    // Pre-populate sodium-extra + an outdated cloth-config JAR to test substring safety & stale deduplication
    fs.writeFileSync(
      path.join(modsDir, 'sodium-extra-0.9.5+mc1.21.11.jar'),
      buildMinimalJar([
        {
          name: 'fabric.mod.json',
          content: JSON.stringify({ id: 'sodium-extra', name: 'Sodium Extra', version: '0.9.5' }),
        },
      ]),
    );
    fs.writeFileSync(
      path.join(modsDir, 'moreculling-old.jar'),
      buildMinimalJar([
        {
          name: 'fabric.mod.json',
          content: JSON.stringify({ id: 'moreculling', name: 'More Culling', version: '1.5.0' }),
        },
      ]),
    );

    const jarPayloads: Record<string, Buffer> = {
      'https://cdn.modrinth.test/cloth-config-21.11.153.jar': buildMinimalJar([
        {
          name: 'fabric.mod.json',
          deflate: true,
          content: JSON.stringify({
            id: 'cloth-config',
            name: 'Cloth Config API',
            version: '21.11.153',
            provides: ['cloth-config2'],
          }),
        },
      ]),
      'https://cdn.modrinth.test/moreculling-1.6.2.jar': buildMinimalJar([
        {
          name: 'fabric.mod.json',
          deflate: true,
          content: JSON.stringify({
            id: 'moreculling',
            name: 'More Culling',
            version: '1.6.2',
            depends: { 'cloth-config': '>=21.11.0' },
          }),
        },
      ]),
      'https://cdn.modrinth.test/sodium-0.8.14.jar': buildMinimalJar([
        {
          name: 'fabric.mod.json',
          deflate: true,
          content: JSON.stringify({
            id: 'sodium',
            name: 'Sodium',
            version: '0.8.14+mc1.21.11',
          }),
        },
      ]),
    };

    const sha512 = (buf: Buffer) => crypto.createHash('sha512').update(buf).digest('hex');

    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (jarPayloads[url]) {
        const b = jarPayloads[url];
        return new Response(new Uint8Array(b), { status: 200 });
      }
      if (url.includes('/project/moreculling/version')) {
        const buf = jarPayloads['https://cdn.modrinth.test/moreculling-1.6.2.jar'];
        return new Response(
          JSON.stringify([
            {
              id: 'ver-moreculling',
              project_id: '51shyZVL',
              name: 'MoreCulling 1.6.2',
              version_number: '1.6.2',
              version_type: 'release',
              dependencies: [
                { project_id: '9s6osm5g', version_id: null, file_name: null, dependency_type: 'required' },
              ],
              files: [
                {
                  url: 'https://cdn.modrinth.test/moreculling-1.6.2.jar',
                  filename: 'moreculling-1.6.2.jar',
                  primary: true,
                  size: buf.length,
                  hashes: { sha512: sha512(buf) },
                },
              ],
            },
          ]),
          { status: 200 },
        );
      }
      if (url.includes('/project/9s6osm5g/version') || url.includes('/project/cloth-config/version')) {
        const buf = jarPayloads['https://cdn.modrinth.test/cloth-config-21.11.153.jar'];
        return new Response(
          JSON.stringify([
            {
              id: 'ver-cloth',
              project_id: '9s6osm5g',
              name: 'Cloth Config 21.11.153',
              version_number: '21.11.153',
              version_type: 'release',
              dependencies: [],
              files: [
                {
                  url: 'https://cdn.modrinth.test/cloth-config-21.11.153.jar',
                  filename: 'cloth-config-21.11.153.jar',
                  primary: true,
                  size: buf.length,
                  hashes: { sha512: sha512(buf) },
                },
              ],
            },
          ]),
          { status: 200 },
        );
      }
      if (url.includes('/project/sodium/version') || url.includes('/project/AANobbMI/version')) {
        const buf = jarPayloads['https://cdn.modrinth.test/sodium-0.8.14.jar'];
        return new Response(
          JSON.stringify([
            {
              id: 'ver-sodium',
              project_id: 'AANobbMI',
              name: 'Sodium 0.8.14',
              version_number: '0.8.14+mc1.21.11',
              version_type: 'release',
              dependencies: [],
              files: [
                {
                  url: 'https://cdn.modrinth.test/sodium-0.8.14.jar',
                  filename: 'sodium-0.8.14.jar',
                  primary: true,
                  size: buf.length,
                  hashes: { sha512: sha512(buf) },
                },
              ],
            },
          ]),
          { status: 200 },
        );
      }
      return new Response('Not mocked', { status: 404 });
    }) as typeof fetch;

    const installed = await installModrinthMod('pvp-12111', 'moreculling');
    expect(installed.filename).toBe('moreculling-1.6.2.jar');
    expect(installed.dependenciesInstalled).toEqual(['cloth-config-21.11.153.jar']);
    expect(fs.existsSync(path.join(modsDir, 'cloth-config-21.11.153.jar'))).toBe(true);
    // Old duplicate moreculling JAR must be removed automatically
    expect(fs.existsSync(path.join(modsDir, 'moreculling-old.jar'))).toBe(false);

    // installFpsPack must NOT skip sodium even though sodium-extra is already present
    const packRes = await installFpsPack('pvp-12111');
    expect(packRes.installed).toContain('sodium-0.8.14.jar');
    expect(packRes.skipped).toContain('sodium-extra');
    expect(packRes.skipped).toContain('moreculling');
    expect(packRes.skipped).toContain('cloth-config');

    const listed = listInstalledMods('pvp-12111');
    const clothEntry = listed.find((m) => m.modId === 'cloth-config');
    expect(clothEntry?.isLibrary).toBe(true);
    // Libraries sort below primary mods
    expect(listed[listed.length - 1].isLibrary).toBe(true);
  });
});
