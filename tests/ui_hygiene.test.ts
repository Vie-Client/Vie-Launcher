import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  formatTranslation,
  translate,
  translations,
  type TranslationKey,
} from '../src/i18n/translations';

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const VN_DIACRITIC_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđĐ]/;
const PLACEHOLDER_RE = /\{([a-zA-Z0-9_]+)\}/g;

const ALLOWED_IDENTICAL_PROPER_NOUN_KEYS = new Set<TranslationKey>([
  'aboutTitle',
  'navVieClient',
  'viePageTitle',
  'accountsExploreTitle',
  'navVie',
  'tplPvpTitle',
  'tplNamePvp',
  'boostCpuLabel',
  'boostRamLabel',
  'homeTelemetryEngine',
  'accountTypeMicrosoft',
  'accountTypeAuthlib',
  'mediaKindVideo',
]);

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function extractPlaceholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER_RE)].map((m) => m[1]).sort();
}

describe('UI Hygiene & Complete VI/EN Localization', () => {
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

  it('maintains 100% VI/EN key parity, placeholder parity, pure EN, and localized VI', () => {
    const viKeys = Object.keys(translations.vi).sort() as TranslationKey[];
    const enKeys = Object.keys(translations.en).sort() as TranslationKey[];
    expect(viKeys).toEqual(enKeys);

    const identicalNonProperKeys: string[] = [];
    const vietnameseLeakInEnglish: string[] = [];

    for (const k of viKeys) {
      const viVal = translations.vi[k];
      const enVal = translations.en[k];
      expect(viVal.trim().length, `empty vi key ${k}`).toBeGreaterThan(0);
      expect(enVal.trim().length, `empty en key ${k}`).toBeGreaterThan(0);
      expect(extractPlaceholders(viVal), `placeholder mismatch on ${k}`).toEqual(
        extractPlaceholders(enVal),
      );
      if (VN_DIACRITIC_RE.test(enVal)) {
        vietnameseLeakInEnglish.push(`${k}: ${enVal}`);
      }
      if (viVal === enVal && !ALLOWED_IDENTICAL_PROPER_NOUN_KEYS.has(k)) {
        identicalNonProperKeys.push(`${k}: ${viVal}`);
      }
    }

    expect(vietnameseLeakInEnglish).toEqual([]);
    expect(identicalNonProperKeys).toEqual([]);
    expect(VN_DIACRITIC_RE.test(translations.vi.activeProfile)).toBe(true);
    expect(VN_DIACRITIC_RE.test(translations.vi.playNow)).toBe(true);
    expect(VN_DIACRITIC_RE.test(translations.vi.accountsSub)).toBe(true);

    expect(formatTranslation('Xin chào {name} ({count})', { name: 'Vie', count: 3 })).toBe(
      'Xin chào Vie (3)',
    );
    expect(translate('en', 'toastProfileCreated', { name: 'PvP' })).toBe('Created profile PvP.');
    expect(translate('vi', 'toastProfileCreated', { name: 'PvP' })).toBe('Đã tạo hồ sơ PvP.');
  });

  it('contains zero hardcoded Vietnamese literals in src/ outside translations.ts', () => {
    const srcRoot = path.resolve(__dirname, '..', 'src');
    const files = walk(srcRoot).filter((f) => path.basename(f) !== 'translations.ts');
    const offenders: string[] = [];

    for (const file of files) {
      const lines = fs.readFileSync(file, 'utf-8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        // Allow explicit language switcher button label 'Tiếng Việt'
        const scrubbed = line.replace(/'Tiếng Việt'/g, '');
        if (VN_DIACRITIC_RE.test(scrubbed)) {
          offenders.push(`${path.relative(srcRoot, file)}:${idx + 1}: ${line.trim()}`);
        }
      });
    }

    expect(offenders).toEqual([]);
  });

  it('routes every Vietnamese user-facing string in electron/ through trMain()', () => {
    const electronRoot = path.resolve(__dirname, '..', 'electron');
    const files = walk(electronRoot);
    const offenders: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      // Strip trMain('...vi...', '...en...') calls and legacy profile name migration check
      const withoutLocalized = content
        .replace(/trMain\(\s*(?:`[^`]*`|'[^']*'|"[^"]*")\s*,/gs, 'trMain("",')
        .replace(/'Vie Lạc Việt 1\.21\.11'/g, '');
      const lines = withoutLocalized.split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (VN_DIACRITIC_RE.test(line)) {
          offenders.push(`${path.relative(electronRoot, file)}:${idx + 1}: ${line.trim()}`);
        }
      });
    }

    expect(offenders).toEqual([]);
  });
});
