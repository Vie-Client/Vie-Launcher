import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getNativeCliPathForTests,
  getRustCliPathForTests,
  probeHardware,
  rustParseServers,
  rustTuneInGameFps,
  rustVerifyHashBatch,
  verifySha1Batch,
} from '../electron/services/nativeBridge';

function nbtString(s: string): Buffer {
  const b = Buffer.from(s, 'utf-8');
  const len = Buffer.alloc(2);
  len.writeUInt16BE(b.length, 0);
  return Buffer.concat([len, b]);
}

describe('C11 + Rust Native Engine Bridge', () => {
  it('finds both C11 and Rust compiled binaries and probes real hardware', async () => {
    const cCli = getNativeCliPathForTests();
    const rCli = getRustCliPathForTests();
    expect(cCli && fs.existsSync(cCli)).toBe(true);
    expect(rCli && fs.existsSync(rCli)).toBe(true);

    const hw = await probeHardware();
    expect(hw.ok).toBe(true);
    expect(hw.nativeActive).toBe(true);
    expect(hw.rustActive).toBe(true);
    expect(hw.logicalCores).toBeGreaterThanOrEqual(1);
    expect(hw.totalRamMb).toBeGreaterThanOrEqual(512);
  });

  it('verifies SHA-1 and SHA-512 hashes via Rust Rayon engine', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vie-hash-test-'));
    const f1 = path.join(tmpDir, 'ok.txt');
    const f2 = path.join(tmpDir, 'bad.txt');
    fs.writeFileSync(f1, 'abc', 'utf-8');
    fs.writeFileSync(f2, 'xyz', 'utf-8');

    try {
      const sha1Res = await verifySha1Batch(
        [
          { expectedSha1: 'a9993e364706816aba3e25717850c26c9cd0d89d', filePath: f1 },
          { expectedSha1: '0000000000000000000000000000000000000000', filePath: f2 },
        ],
        2,
      );
      expect(sha1Res?.total).toBe(2);
      expect(sha1Res?.matched).toBe(1);
      expect(sha1Res?.failed).toBe(1);

      const sha512Res = await rustVerifyHashBatch(
        [
          {
            expected:
              'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
            filePath: f1,
          },
        ],
        'sha512',
      );
      expect(sha512Res?.matched).toBe(1);
      expect(sha512Res?.failed).toBe(0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('parses binary NBT servers.dat + latest.log and tunes/restores FPS via Rust', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vie-rust-mc-'));
    try {
      const countBuf = Buffer.alloc(4);
      countBuf.writeInt32BE(1, 0);
      const nbt = Buffer.concat([
        Buffer.from([10]),
        nbtString(''),
        Buffer.from([9]),
        nbtString('servers'),
        Buffer.from([10]),
        countBuf,
        Buffer.from([8]),
        nbtString('name'),
        nbtString('DonutSMP'),
        Buffer.from([8]),
        nbtString('ip'),
        nbtString('donutsmp.net'),
        Buffer.from([0, 0]),
      ]);
      fs.writeFileSync(path.join(dir, 'servers.dat'), nbt);
      fs.writeFileSync(path.join(dir, 'options.txt'), 'enableVsync:true\nmaxFps:60\nlastServer:donutsmp.net\n');
      fs.mkdirSync(path.join(dir, 'logs'), { recursive: true });
      fs.writeFileSync(
        path.join(dir, 'logs', 'latest.log'),
        '[21:10:00] [Render thread/INFO]: Connecting to donutsmp.net, 25565\n',
      );

      const srv = await rustParseServers(dir);
      expect(srv?.ok).toBe(true);
      expect(srv?.savedServers[0]?.ip).toBe('donutsmp.net');
      expect(srv?.logLatestServer).toBe('donutsmp.net');

      const tuned = await rustTuneInGameFps(dir, 'competitive', false);
      expect(tuned.ok).toBe(true);
      expect(tuned.optionsTuned).toBe(true);
      expect(tuned.sodiumTuned).toBe(true);
      expect(fs.readFileSync(path.join(dir, 'options.txt'), 'utf-8')).toContain('maxFps:260');

      const restored = await rustTuneInGameFps(dir, 'competitive', true);
      expect(restored.restored).toBe(true);
      expect(fs.readFileSync(path.join(dir, 'options.txt'), 'utf-8')).toContain('enableVsync:true');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
