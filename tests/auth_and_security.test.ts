import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: { getPath: () => '/tmp/vie-test' },
  safeStorage: {
    isEncryptionAvailable: () => false,
    encryptString: (s: string) => Buffer.from(s, 'utf-8'),
    decryptString: (b: Buffer) => b.toString('utf-8'),
  },
}));

import {
  DEFAULT_AZURE_CLIENT_ID,
  extractJwtExpiryMs,
  formatXstsError,
  generateOfflineUuid,
  getAzureClientId,
  parseSessionTokenInput,
} from '../electron/services/authService';
import { sanitizeGameLog } from '../electron/services/fpsOptimizer';

describe('Auth & Security', () => {
  it('generates exact Minecraft OfflinePlayer UUIDv3', () => {
    // Canonical OfflinePlayer:Steve UUIDv3 used by Mojang servers
    expect(generateOfflineUuid('Steve')).toBe('5627dd98-e6be-3c21-b8a8-e92344183641');
    // Deterministic & proper v3 / IETF variant nibbles
    const lacViet = generateOfflineUuid('LacViet');
    expect(lacViet).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-3[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('extracts JWT expiry timestamp in milliseconds', () => {
    const expSec = 1800000000;
    const header = Buffer.from(JSON.stringify({ alg: 'RS256' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ exp: expSec })).toString('base64url');
    const fakeJwt = `${header}.${payload}.signaturevaluehere`;
    expect(extractJwtExpiryMs(fakeJwt)).toBe(expSec * 1000);
    expect(extractJwtExpiryMs('not-a-jwt')).toBeUndefined();
  });

  it('parses session token from raw string, JSON, query, and colon format', () => {
    const tok = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3OCJ9.sigpart1234567890';
    expect(parseSessionTokenInput(tok)).toBe(tok);
    expect(parseSessionTokenInput(`Bearer ${tok}`)).toBe(tok);
    expect(parseSessionTokenInput(`"${tok}"`)).toBe(tok);
    expect(parseSessionTokenInput(`access_token=${tok}`)).toBe(tok);
    expect(parseSessionTokenInput(JSON.stringify({ accessToken: tok }))).toBe(tok);
    expect(parseSessionTokenInput(`PlayerOne:0000000000000000:${tok}`)).toBe(tok);
    expect(parseSessionTokenInput(`0000000000000000:${tok}`)).toBe(tok);
    expect(() => parseSessionTokenInput('   ')).toThrow();
  });

  it('uses a valid Entra v2.0 GUID client ID and maps XSTS error codes clearly', () => {
    expect(DEFAULT_AZURE_CLIENT_ID).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    expect(DEFAULT_AZURE_CLIENT_ID).not.toBe('00000000402b5328');
    expect(getAzureClientId()).toBe(DEFAULT_AZURE_CLIENT_ID);
    expect(formatXstsError(2148916233)).toMatch(/Xbox/i);
    expect(formatXstsError(2148916238)).toMatch(/Family/i);
  });

  it('redacts tokens, JWTs, emails, IPv4, and user paths in crash logs', () => {
    const sample =
      '--username Alice --accessToken SuperSecretToken123 ' +
      'Authorization: Bearer abc.def.ghi ' +
      'jwt=eyJhbGciOiJSUzI1NiJ9.eyJleHAiOjE4MDAwMDAwMDB9.abcdefghijklmno ' +
      'mail=player@example.com ip=203.0.113.42 path=C:\\Users\\Alice\\AppData\\Roaming\\foo';
    const clean = sanitizeGameLog(sample);
    expect(clean).not.toContain('SuperSecretToken123');
    expect(clean).not.toContain('eyJhbGciOiJSUzI1NiJ9');
    expect(clean).not.toContain('player@example.com');
    expect(clean).not.toContain('203.0.113.42');
    expect(clean).not.toContain('Users\\Alice\\');
    expect(clean).toContain('[REDACTED_TOKEN]');
    expect(clean).toContain('[REDACTED_JWT]');
    expect(clean).toContain('[REDACTED_EMAIL]');
    expect(clean).toContain('[REDACTED_IP]');
    expect(clean).toContain('Users\\[USER]\\');
  });
});
