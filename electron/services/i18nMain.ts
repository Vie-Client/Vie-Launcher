import { loadSettings } from './storageService';

export function isEnglish(): boolean {
  try {
    return loadSettings()?.language === 'en';
  } catch {
    return false;
  }
}

export function trMain(vi: string, en: string): string {
  return isEnglish() ? en : vi;
}
