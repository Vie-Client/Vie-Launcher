/// <reference types="vite/client" />
import type { VieLauncherAPI } from '@shared/types';

declare global {
  interface Window {
    vieLauncher: VieLauncherAPI;
  }
}

export {};
