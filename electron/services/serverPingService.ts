import { app } from 'electron';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import type { ServerEntry, ServerPingResult } from '@shared/types';
import { rustParseServers } from './nativeBridge';
import { trMain } from './i18nMain';
import { loadInstances, loadSettings } from './storageService';

function getServersStorePath(): string {
  const dir = path.join(app.getPath('userData'), 'data');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'recent-servers.json');
}

function readStoredServers(): ServerEntry[] {
  const file = getServersStorePath();
  if (!fs.existsSync(file)) return [];
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8')) as ServerEntry[];
  } catch {
    return [];
  }
}

function writeStoredServers(items: ServerEntry[]): void {
  fs.writeFileSync(getServersStorePath(), JSON.stringify(items, null, 2), 'utf-8');
}

function encodeVarInt(value: number): Buffer {
  const bytes: number[] = [];
  let v = value >>> 0;
  do {
    let temp = v & 0x7f;
    v >>>= 7;
    if (v !== 0) temp |= 0x80;
    bytes.push(temp);
  } while (v !== 0);
  return Buffer.from(bytes);
}

function decodeVarInt(buf: Buffer, offset = 0): { value: number; length: number } | null {
  let numRead = 0;
  let result = 0;
  while (true) {
    if (offset + numRead >= buf.length) return null;
    const read = buf[offset + numRead];
    result |= (read & 0x7f) << (7 * numRead);
    numRead++;
    if (numRead > 5) return null;
    if ((read & 0x80) === 0) break;
  }
  return { value: result, length: numRead };
}

function parseHostPort(addr: string): { host: string; port: number } {
  const trimmed = addr.trim();
  const idx = trimmed.lastIndexOf(':');
  if (idx > 0 && !trimmed.includes(']')) {
    const portNum = Number.parseInt(trimmed.slice(idx + 1), 10);
    if (Number.isFinite(portNum) && portNum > 0 && portNum <= 65535) {
      return { host: trimmed.slice(0, idx), port: portNum };
    }
  }
  return { host: trimmed, port: 25565 };
}

async function resolveMinecraftAddress(host: string, port: number): Promise<{ host: string; port: number }> {
  if (port !== 25565 || net.isIP(host) !== 0) {
    return { host, port };
  }
  try {
    const records = await dns.resolveSrv(`_minecraft._tcp.${host}`);
    if (records.length > 0) {
      records.sort((a, b) => a.priority - b.priority || b.weight - a.weight);
      return { host: records[0].name, port: records[0].port };
    }
  } catch {
    // no SRV record — use original host:port
  }
  return { host, port };
}

function extractMotdText(description: unknown): string {
  if (typeof description === 'string') return description.replace(/§[0-9a-fk-or]/gi, '');
  if (description && typeof description === 'object') {
    const obj = description as { text?: string; extra?: Array<{ text?: string } | string> };
    let out = obj.text ?? '';
    if (Array.isArray(obj.extra)) {
      for (const part of obj.extra) {
        if (typeof part === 'string') out += part;
        else if (part?.text) out += part.text;
      }
    }
    return out.replace(/§[0-9a-fk-or]/gi, '').trim();
  }
  return '';
}

export async function pingServer(ipRaw: string): Promise<ServerPingResult> {
  const ip = ipRaw.trim();
  const initial = parseHostPort(ip);
  const { host, port } = await resolveMinecraftAddress(initial.host, initial.port);

  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    let recvBuf = Buffer.alloc(0);
    const startMs = Date.now();

    const finish = (res: ServerPingResult) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(res);
    };

    socket.setTimeout(4000);
    socket.on('timeout', () => finish({ ip, online: false, latencyMs: -1 }));
    socket.on('error', () => finish({ ip, online: false, latencyMs: -1 }));

    socket.connect(port, host, () => {
      const hostBuf = Buffer.from(host, 'utf-8');
      const portBuf = Buffer.alloc(2);
      portBuf.writeUInt16BE(port, 0);

      const handshakePayload = Buffer.concat([
        encodeVarInt(0x00), // Packet ID: Handshake
        encodeVarInt(769), // Protocol version
        encodeVarInt(hostBuf.length),
        hostBuf,
        portBuf,
        encodeVarInt(1), // Next state: status
      ]);
      const handshakePkt = Buffer.concat([encodeVarInt(handshakePayload.length), handshakePayload]);
      const statusReqPkt = Buffer.from([0x01, 0x00]);
      socket.write(Buffer.concat([handshakePkt, statusReqPkt]));
    });

    socket.on('data', (chunk: Buffer) => {
      recvBuf = Buffer.concat([recvBuf, chunk]);
      const pktLen = decodeVarInt(recvBuf, 0);
      if (!pktLen) return;
      if (recvBuf.length < pktLen.length + pktLen.value) return;

      const body = recvBuf.subarray(pktLen.length, pktLen.length + pktLen.value);
      const pktId = decodeVarInt(body, 0);
      if (!pktId || pktId.value !== 0) {
        finish({ ip, online: false, latencyMs: -1 });
        return;
      }
      const strLen = decodeVarInt(body, pktId.length);
      if (!strLen) {
        finish({ ip, online: false, latencyMs: -1 });
        return;
      }
      const jsonStr = body.subarray(pktId.length + strLen.length, pktId.length + strLen.length + strLen.value).toString('utf-8');
      const latencyMs = Math.max(1, Date.now() - startMs);
      try {
        const parsed = JSON.parse(jsonStr) as {
          version?: { name?: string };
          players?: { online?: number; max?: number };
          description?: unknown;
          favicon?: string;
        };
        finish({
          ip,
          online: true,
          latencyMs,
          playersOnline: parsed.players?.online,
          playersMax: parsed.players?.max,
          version: parsed.version?.name,
          motd: extractMotdText(parsed.description),
          favicon: parsed.favicon,
        });
      } catch {
        finish({ ip, online: false, latencyMs: -1 });
      }
    });
  });
}

export function recordServerPlayed(ip: string, name: string, instanceId: string): void {
  const cleanIp = ip.trim();
  if (!cleanIp) return;
  const inst = loadInstances().find((i) => i.id === instanceId);
  const stored = readStoredServers();
  const idx = stored.findIndex((s) => s.ip.toLowerCase() === cleanIp.toLowerCase());
  if (idx >= 0) {
    stored[idx] = {
      ...stored[idx],
      name: name || stored[idx].name,
      instanceId,
      instanceName: inst?.name ?? stored[idx].instanceName,
      lastPlayedAt: Date.now(),
    };
  } else {
    stored.unshift({
      id: `srv-${crypto.randomBytes(4).toString('hex')}`,
      name: name || cleanIp,
      ip: cleanIp,
      instanceId,
      instanceName: inst?.name ?? 'Minecraft',
      lastPlayedAt: Date.now(),
      source: 'recent',
    });
  }
  writeStoredServers(stored.slice(0, 30));
}

export function pinServer(name: string, ip: string, instanceId: string): ServerEntry[] {
  const cleanIp = ip.trim();
  if (!cleanIp) {
    throw new Error(trMain('Địa chỉ IP máy chủ không được để trống.', 'Server IP address cannot be empty.'));
  }
  const inst = loadInstances().find((i) => i.id === instanceId) ?? loadInstances()[0];
  const stored = readStoredServers().filter((s) => s.ip.toLowerCase() !== cleanIp.toLowerCase());
  stored.unshift({
    id: `pin-${crypto.randomBytes(4).toString('hex')}`,
    name: name.trim() || cleanIp,
    ip: cleanIp,
    instanceId: inst?.id ?? instanceId,
    instanceName: inst?.name ?? 'Minecraft',
    lastPlayedAt: Date.now(),
    source: 'pinned',
  });
  writeStoredServers(stored.slice(0, 30));
  return stored;
}

export function removePinnedServer(id: string): ServerEntry[] {
  const next = readStoredServers().filter((s) => s.id !== id);
  writeStoredServers(next);
  return next;
}

export async function discoverRecentServers(): Promise<ServerEntry[]> {
  const settings = loadSettings();
  const instances = loadInstances();
  const byIp = new Map<string, ServerEntry>();

  const put = (entry: ServerEntry) => {
    const key = entry.ip.toLowerCase();
    const existing = byIp.get(key);
    if (!existing) {
      byIp.set(key, entry);
      return;
    }
    const newerTime = Math.max(existing.lastPlayedAt ?? 0, entry.lastPlayedAt ?? 0);
    byIp.set(key, {
      ...existing,
      name: existing.source === 'pinned' || existing.name !== existing.ip ? existing.name : entry.name,
      iconDataUrl: existing.iconDataUrl ?? entry.iconDataUrl,
      lastPlayedAt: newerTime || undefined,
      source: existing.source === 'pinned' ? 'pinned' : entry.source === 'log' ? 'log' : existing.source,
    });
  };

  for (const s of readStoredServers()) {
    put(s);
  }

  for (const inst of instances) {
    const gameDir = path.join(settings.instancesDir, inst.id, '.minecraft');
    if (!fs.existsSync(gameDir)) continue;
    const report = await rustParseServers(gameDir);
    if (!report) continue;

    for (const saved of report.savedServers) {
      put({
        id: `saved-${inst.id}-${saved.ip}`,
        name: saved.name,
        ip: saved.ip,
        iconDataUrl: saved.icon,
        instanceId: inst.id,
        instanceName: inst.name,
        lastPlayedAt:
          report.lastServer?.toLowerCase() === saved.ip.toLowerCase()
            ? (report.logMtimeMs ?? inst.lastPlayedAt)
            : undefined,
        source: 'saved',
      });
    }

    if (report.logLatestServer) {
      put({
        id: `log-${inst.id}-${report.logLatestServer}`,
        name: report.logLatestServer,
        ip: report.logLatestServer,
        instanceId: inst.id,
        instanceName: inst.name,
        lastPlayedAt: report.logMtimeMs ?? Date.now(),
        source: 'log',
      });
    } else if (report.lastServer) {
      put({
        id: `last-${inst.id}-${report.lastServer}`,
        name: report.lastServer,
        ip: report.lastServer,
        instanceId: inst.id,
        instanceName: inst.name,
        lastPlayedAt: inst.lastPlayedAt,
        source: 'recent',
      });
    }
  }

  return [...byIp.values()].sort((a, b) => {
    if (a.source === 'pinned' && b.source !== 'pinned') return -1;
    if (b.source === 'pinned' && a.source !== 'pinned') return 1;
    return (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0);
  });
}
