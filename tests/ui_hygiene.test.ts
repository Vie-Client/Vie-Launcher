import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { translations } from '../src/i18n/translations';

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const VN_DIACRITIC_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđĐ]/;

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('UI Hygiene & Vietnamese Typography', () => {
  it('contains zero raw Unicode emojis across all src/ UI files', () => {
    const files = walk(path.resolve(__dirname, '..', 'src'));
    expect(files.length).toBeGreaterThan(5);
    const offenders: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      if (EMOJI_RE.test(content)) {
        offenders.push(path.basename(file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it('maintains 100% VI/EN translation key parity and proper Vietnamese diacritics', () => {
    const viKeys = Object.keys(translations.vi).sort();
    const enKeys = Object.keys(translations.en).sort();
    expect(viKeys).toEqual(enKeys);

    for (const [k, val] of Object.entries(translations.vi)) {
      expect(val.trim().length, `empty vi key ${k}`).toBeGreaterThan(0);
    }
    expect(VN_DIACRITIC_RE.test(translations.vi.activeProfile)).toBe(true);
    expect(VN_DIACRITIC_RE.test(translations.vi.playNow)).toBe(true);
    expect(VN_DIACRITIC_RE.test(translations.vi.accountsSub)).toBe(true);
  });
});
