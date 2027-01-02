import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  shell,
  Tray,
} from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  BoostPreset,
  BoostSettings,
  InstanceConfig,
  LauncherSettings,
  LoaderType,
  SkinVariant,
} from '@shared/types';
import {
  addAuthlibAccount,
  addOfflineAccount,
  addSessionTokenAccount,
  exportSessionToken,
  listAccounts,
  loginMicrosoftInteractive,
  pollMicrosoftDeviceLogin,
  refreshMicrosoftAccount,
  removeAccount,
  setActiveAccount,
  startMicrosoftDeviceLogin,
  verifySessionToken,
} from './services/authService';
import {
  recommendBoostSettings,
  sanitizeGameLog,
  synthesizeJvmArgs,
} from './services/fpsOptimizer';
import {
  detectJavaRuntimes,
  fetchFabricLoaders,
  fetchMinecraftVersions,
  getRunningGamePid,
  getRunningInstanceId,
  installTemurinJava,
  launchInstance,
  stopRunningGame,
} from './services/minecraftEngine';
import {
  importLocalModJar,
  installFpsPack,
  installModrinthMod,
  listInstalledMods,
  removeMod,
  searchModrinth,
  toggleMod,
} from './services/modrinthService';
import {
  probeHardware,
  rustInspectInGameFps,
  rustTuneInGameFps,
  sampleTelemetry,
  setDisableFso,
  setGpuHighPerf,
  trimMultiplePids,
} from './services/nativeBridge';
import {
  discoverRecentServers,
  pingServer,
  pinServer,
  removePinnedServer,
} from './services/serverPingService';
import {
  applySkinToAccount,
  deleteWardrobeSkin,
  getActiveAccountSkin,
  importSkinByUsername,
  importSkinFromFile,
  listWardrobeSkins,
  setActiveCape,
} from './services/skinService';
import {
  loadInstances,
  loadSettings,
  saveInstances,
  saveSettings,
} from './services/storageService';
import { trMain } from './services/i18nMain';
import {
  claimVieFreeLicense,
  getInstalledVieClient,
  getVieSession,
  installVieClient,
  loginVieDiscord,
  logoutVieDiscord,
  refreshVieSession,
} from './services/vieClientService';

const isSmokeTest = process.argv.includes('--vie-smoke-test');
const captureDirIdx = process.argv.indexOf('--vie-capture-dir');
const captureDir = captureDirIdx >= 0 ? process.argv[captureDirIdx + 1] : null;
let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;

function resolveAssetPath(filename: string): string {
  const candidates = [
    path.join(process.resourcesPath ?? '', 'assets', filename),
    path.resolve(__dirname, '..', 'assets', filename),
    path.resolve(process.cwd(), 'assets', filename),
  ];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return candidates[1];
}

function refreshTrayMenu(): void {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: trMain('Mở Vie Launcher', 'Open Vie Launcher'),
      click: () => {
        mainWindow?.show();
        mainWindow?.focus();
      },
    },
    { type: 'separator' },
    {
      label: trMain('Thoát hoàn toàn', 'Quit Vie Launcher'),
      click: () => {
        stopRunningGame();
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray(): void {
  if (isSmokeTest || tray) return;
  try {
    const iconFile = resolveAssetPath(process.platform === 'win32' ? 'icon.ico' : 'icon.png');
    const img = fs.existsSync(iconFile) ? nativeImage.createFromPath(iconFile) : nativeImage.createEmpty();
    tray = new Tray(img);
    tray.setToolTip('Vie Launcher');
    refreshTrayMenu();
    tray.on('double-click', () => {
      mainWindow?.show();
      mainWindow?.focus();
    });
  } catch {
    // non-fatal on headless environments
  }
}

function createMainWindow(): void {
  const iconFile = resolveAssetPath(process.platform === 'win32' ? 'icon.ico' : 'icon.png');
  const isMac = process.platform === 'darwin';
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1060,
    minHeight: 680,
    frame: isMac ? true : false,
    titleBarStyle: isMac ? 'hiddenInset' : undefined,
    trafficLightPosition: isMac ? { x: 14, y: 12 } : undefined,
    show: !isSmokeTest,
    backgroundColor: '#0B0C0F',
    icon: fs.existsSync(iconFile) ? iconFile : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.resolve(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (captureDir) {
    mainWindow.webContents.once('did-finish-load', async () => {
      try {
        fs.mkdirSync(captureDir, { recursive: true });
        await new Promise((r) => setTimeout(r, 900));
        await mainWindow!.webContents.executeJavaScript('window.__vieShowSplash?.(false)');
        await new Promise((r) => setTimeout(r, 420));
        const pages = ['settings', 'home', 'vie', 'instances', 'mods', 'accounts', 'skins', 'boost'];
        for (const p of pages) {
          await mainWindow!.webContents.executeJavaScript(`window.__vieSetPage?.("${p}")`);
          await new Promise((r) => setTimeout(r, 520));
          const img = await mainWindow!.webContents.capturePage();
          fs.writeFileSync(path.join(captureDir, `${p}.png`), img.toPNG());
        }
        // Capture modals for dark-theme contrast audit
        await mainWindow!.webContents.executeJavaScript('window.__vieSetPage?.("instances")');
        await new Promise((r) => setTimeout(r, 250));
        for (const m of ['edit', 'create', 'account'] as const) {
          await mainWindow!.webContents.executeJavaScript(`window.__viePreviewModal?.("${m}")`);
          await new Promise((r) => setTimeout(r, 420));
          const mImg = await mainWindow!.webContents.capturePage();
          fs.writeFileSync(path.join(captureDir, `modal-${m}.png`), mImg.toPNG());
        }
        await mainWindow!.webContents.executeJavaScript('window.__viePreviewModal?.(null)');

        // Capture Apple Spotlight Command Palette
        await mainWindow!.webContents.executeJavaScript('window.__vieSetPage?.("boost"); window.__vieOpenCommandPalette?.(true)');
        await new Promise((r) => setTimeout(r, 380));
        const cpImg = await mainWindow!.webContents.capturePage();
        fs.writeFileSync(path.join(captureDir, 'command-palette.png'), cpImg.toPNG());
        await mainWindow!.webContents.executeJavaScript('window.__vieOpenCommandPalette?.(false)');

        // Capture game-launch loading overlay
        await mainWindow!.webContents.executeJavaScript('window.__vieSetPage?.("home"); window.__viePreviewLaunch?.(true)');
        await new Promise((r) => setTimeout(r, 380));
        const launchImg = await mainWindow!.webContents.capturePage();
        fs.writeFileSync(path.join(captureDir, 'launching.png'), launchImg.toPNG());
        await mainWindow!.webContents.executeJavaScript('window.__viePreviewLaunch?.(false)');

        // Capture 5 deterministic Blender Cycles cinema dragon + floating guardian keyframes (10.0s)
        const splashFrames: Array<[string, number, number]> = [
          ['splash-ascend-1.png', 0.60, 260],
          ['splash-ascend-fast.png', 2.73, 240],
          ['splash-stop.png', 4.60, 240],
          ['splash-orbit-front.png', 6.00, 240],
          ['splash-orbit-back.png', 8.00, 260],
        ];
        for (const [fname, seekSec, waitMs] of splashFrames) {
          await mainWindow!.webContents.executeJavaScript(`window.__vieShowSplash?.(true, false, ${seekSec})`);
          // Wait for cinema video seeked frame (or 3D fallback mesh) to finish rendering
          for (let tries = 0; tries < 40; tries++) {
            const ready = await mainWindow!.webContents.executeJavaScript(
              'document.querySelector("[data-dragon-loaded=\\"true\\"]") !== null',
            );
            if (ready) break;
            await new Promise((r) => setTimeout(r, 120));
          }
          await new Promise((r) => setTimeout(r, waitMs));
          const sImg = await mainWindow!.webContents.capturePage();
          fs.writeFileSync(path.join(captureDir, fname), sImg.toPNG());
        }

        // Capture live Spatial Vacuum Inhale -> Main Screen Window Pop transition!
        await mainWindow!.webContents.executeJavaScript(
          'window.__vieSetPage?.("home"); window.__vieShowSplash?.(true, false, null)',
        );
        await new Promise((r) => setTimeout(r, 380));
        await mainWindow!.webContents.executeJavaScript(
          '(document.querySelector("[role=\\"button\\"]") || document.body).click()',
        );
        await new Promise((r) => setTimeout(r, 185));
        const inhaleImg = await mainWindow!.webContents.capturePage();
        fs.writeFileSync(path.join(captureDir, 'transition-inhale.png'), inhaleImg.toPNG());
        await new Promise((r) => setTimeout(r, 185));
        const popImg = await mainWindow!.webContents.capturePage();
        fs.writeFileSync(path.join(captureDir, 'transition-pop.png'), popImg.toPNG());
        await new Promise((r) => setTimeout(r, 650));

        console.log(`[CAPTURE_OK] Saved ${pages.length + 7 + splashFrames.length} screenshots to ${captureDir}`);
        app.exit(0);
      } catch (err) {
        console.error('[CAPTURE_FAIL]', err);
        app.exit(6);
      }
    });
  } else if (isSmokeTest) {
    let smokeErrors = 0;
    mainWindow.webContents.on('render-process-gone', () => {
      smokeErrors++;
    });
    mainWindow.webContents.on('did-fail-load', (_e, code, desc) => {
      console.error(`[SMOKE_FAIL] did-fail-load: ${code} ${desc}`);
      app.exit(2);
    });
    mainWindow.webContents.once('did-finish-load', async () => {
      try {
        const hw = await probeHardware();
        if (!hw.ok || hw.logicalCores < 1 || hw.totalRamMb < 512) {
          console.error('[SMOKE_FAIL] invalid hardware probe', hw);
          app.exit(3);
          return;
        }
        const domCheck = (await mainWindow!.webContents.executeJavaScript(
          'document.getElementById("root") !== null && document.body.innerText.length > 0',
        )) as boolean;
        if (!domCheck) {
          // Wait briefly for React mount
          await new Promise((r) => setTimeout(r, 900));
        }
        const mounted = (await mainWindow!.webContents.executeJavaScript(
          'document.getElementById("root")?.children.length > 0',
        )) as boolean;
        if (!mounted || smokeErrors > 0) {
          console.error('[SMOKE_FAIL] React root did not mount cleanly');
          app.exit(4);
          return;
        }
        console.log(
          `[SMOKE_OK] Electron loaded, React mounted, native=${hw.nativeActive}, rust=${hw.rustActive}, cores=${hw.physicalCores}/${hw.logicalCores}, gpu=${hw.gpuName}`,
        );
        app.exit(0);
      } catch (err) {
        console.error('[SMOKE_FAIL]', err);
        app.exit(5);
      }
    });
  }
}

function registerIpcHandlers(): void {
  // Window
  ipcMain.handle('window:minimize', () => mainWindow?.minimize());
  ipcMain.handle('window:maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.handle('window:close', () => mainWindow?.close());
  ipcMain.handle('shell:openExternal', (_e, url: string) => {
    if (/^https?:\/\//i.test(url)) return shell.openExternal(url);
    return Promise.resolve();
  });
  ipcMain.handle('shell:openFolder', (_e, dirPath?: string) => {
    const target = dirPath && dirPath.trim() ? dirPath : loadSettings().instancesDir;
    fs.mkdirSync(target, { recursive: true });
    return shell.openPath(target);
  });

  // Hardware & Boost
  ipcMain.handle('hw:probe', () => probeHardware());
  ipcMain.handle('settings:get', () => loadSettings());
  ipcMain.handle('settings:update', (_e, partial: Partial<LauncherSettings>) => {
    const cur = loadSettings();
    const next: LauncherSettings = {
      ...cur,
      ...partial,
      boost: { ...cur.boost, ...(partial.boost ?? {}) },
    };
    saveSettings(next);
    if (partial.language && partial.language !== cur.language) {
      refreshTrayMenu();
    }
    return next;
  });
  ipcMain.handle('boost:update', (_e, partial: Partial<BoostSettings>) => {
    const cur = loadSettings();
    const next: LauncherSettings = { ...cur, boost: { ...cur.boost, ...partial } };
    saveSettings(next);
    return next;
  });
  ipcMain.handle('boost:previewJvm', async (_e, instanceId?: string) => {
    const hw = await probeHardware();
    const settings = loadSettings();
    const inst = instanceId ? loadInstances().find((i) => i.id === instanceId) : undefined;
    const effective: BoostSettings = {
      ...settings.boost,
      ramMb: inst?.ramMb ?? settings.boost.ramMb,
      preset: inst?.boostPreset ?? settings.boost.preset,
      customJvmArgs: inst?.customJvmArgs ?? settings.boost.customJvmArgs,
    };
    return synthesizeJvmArgs(hw, effective, 21);
  });
  ipcMain.handle('boost:autoOptimize', async () => {
    const hw = await probeHardware();
    const cur = loadSettings();
    const next: LauncherSettings = { ...cur, boost: recommendBoostSettings(hw) };
    saveSettings(next);
    return next;
  });
  ipcMain.handle('boost:trimMemory', async () => {
    const pids = [process.pid, ...app.getAppMetrics().map((m) => m.pid)];
    return (await trimMultiplePids(pids)) > 0;
  });
  ipcMain.handle('boost:tuneInGameFps', (_e, instanceId: string, preset: BoostPreset, restore = false) => {
    const gameDir = path.join(loadSettings().instancesDir, instanceId, '.minecraft');
    return rustTuneInGameFps(gameDir, preset, restore);
  });
  ipcMain.handle('boost:inspectInGameFps', (_e, instanceId: string) => {
    const gameDir = path.join(loadSettings().instancesDir, instanceId, '.minecraft');
    return rustInspectInGameFps(gameDir);
  });
  ipcMain.handle('hw:telemetry', () => sampleTelemetry(getRunningGamePid()));
  ipcMain.handle('boost:applyFullStack', async (_e, instanceId: string, preset: BoostPreset) => {
    const cur = loadSettings();
    const nextSettings: LauncherSettings = {
      ...cur,
      boost: {
        ...cur.boost,
        preset,
        highPriority: true,
        timerResolution1ms: true,
        gpuHighPerf: true,
        disableFullscreenOpt: true,
        lwjglNoChecks: true,
        autoTuneOnLaunch: true,
        gpuDriverEnv: true,
      },
    };
    saveSettings(nextSettings);

    const inst = loadInstances().find((i) => i.id === instanceId);
    const gameDir = path.join(nextSettings.instancesDir, instanceId, '.minecraft');
    let modsInstalled: string[] = [];
    let modsSkipped: string[] = [];
    let modsFailed: string[] = [];
    if (inst && inst.loader === 'fabric') {
      try {
        const pack = await installFpsPack(instanceId);
        modsInstalled = pack.installed;
        modsSkipped = pack.skipped;
        modsFailed = pack.failed;
      } catch {
        // non-fatal offline
      }
    }
    const tuneReport = await rustTuneInGameFps(gameDir, preset, false);
    let gpuHighPerf = false;
    let disableFso = false;
    try {
      const javas = await detectJavaRuntimes();
      const targetJava = javas.find((j) => j.majorVersion >= 21) ?? javas[0];
      if (targetJava) {
        gpuHighPerf = await setGpuHighPerf(targetJava.path);
        disableFso = await setDisableFso(targetJava.path);
      }
    } catch {
      // non-fatal
    }
    return {
      ok: tuneReport.ok,
      preset,
      modsInstalled,
      modsSkipped,
      modsFailed,
      tuneReport,
      gpuHighPerf,
      disableFso,
    };
  });

  // Versions & Java
  ipcMain.handle('mc:versions', () => fetchMinecraftVersions());
  ipcMain.handle('mc:fabricLoaders', (_e, mcVersion: string) => fetchFabricLoaders(mcVersion));
  ipcMain.handle('java:detect', () => detectJavaRuntimes());
  ipcMain.handle('java:install', (_e, major: number) => installTemurinJava(major));

  // Instances
  ipcMain.handle('instances:list', () => loadInstances());
  ipcMain.handle(
    'instances:create',
    async (
      _e,
      input: {
        name: string;
        mcVersion: string;
        loader: LoaderType;
        fabricVersion?: string;
        ramMb: number;
        boostPreset: BoostSettings['preset'];
        resolutionWidth?: number;
        resolutionHeight?: number;
        installFpsPack?: boolean;
        iconVariant?: InstanceConfig['iconVariant'];
      },
    ) => {
      const slug = input.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'instance';
      const id = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
      const settings = loadSettings();
      const created: InstanceConfig = {
        id,
        name: input.name.trim(),
        mcVersion: input.mcVersion,
        loader: input.loader,
        fabricVersion: input.fabricVersion,
        ramMb: input.ramMb,
        boostPreset: input.boostPreset,
        customJvmArgs: '',
        resolutionWidth: input.resolutionWidth ?? settings.defaultWidth,
        resolutionHeight: input.resolutionHeight ?? settings.defaultHeight,
        createdAt: Date.now(),
        playTimeMinutes: 0,
        iconVariant: input.iconVariant ?? 'dragon',
      };
      const all = loadInstances();
      saveInstances([created, ...all]);
      if (input.installFpsPack && input.loader === 'fabric') {
        try {
          await installFpsPack(created.id);
        } catch {
          // non-fatal during creation
        }
      }
      return created;
    },
  );
  ipcMain.handle('instances:update', (_e, id: string, patch: Partial<InstanceConfig>) => {
    const all = loadInstances();
    const updated = all.map((i) => (i.id === id ? { ...i, ...patch, id: i.id } : i));
    saveInstances(updated);
    return updated.find((i) => i.id === id);
  });
  ipcMain.handle('instances:delete', (_e, id: string) => {
    const all = loadInstances().filter((i) => i.id !== id);
    saveInstances(all);
  });
  ipcMain.handle('instances:duplicate', (_e, id: string) => {
    const all = loadInstances();
    const orig = all.find((i) => i.id === id);
    if (!orig) throw new Error(trMain('Không tìm thấy hồ sơ để nhân bản.', 'Profile not found to duplicate.'));
    const copy: InstanceConfig = {
      ...orig,
      id: `${orig.id}-copy-${crypto.randomBytes(2).toString('hex')}`,
      name: `${orig.name} (${trMain('Bản sao', 'Copy')})`,
      createdAt: Date.now(),
      playTimeMinutes: 0,
    };
    saveInstances([copy, ...all]);
    return copy;
  });
  ipcMain.handle('instances:openFolder', (_e, id: string) => {
    const dir = path.join(loadSettings().instancesDir, id, '.minecraft');
    fs.mkdirSync(dir, { recursive: true });
    return shell.openPath(dir);
  });

  // Accounts & Alting
  ipcMain.handle('accounts:list', () => listAccounts());
  ipcMain.handle('accounts:setActive', (_e, id: string) => setActiveAccount(id));
  ipcMain.handle('accounts:remove', (_e, id: string) => removeAccount(id));
  ipcMain.handle('accounts:addOffline', (_e, username: string) => addOfflineAccount(username));
  ipcMain.handle('accounts:addSession', (_e, raw: string) => addSessionTokenAccount(raw));
  ipcMain.handle('accounts:verifySession', (_e, id: string) => verifySessionToken(id));
  ipcMain.handle('accounts:exportToken', (_e, id: string) => exportSessionToken(id));
  ipcMain.handle('accounts:msStart', () => startMicrosoftDeviceLogin());
  ipcMain.handle('accounts:msPoll', (_e, deviceCode: string) => pollMicrosoftDeviceLogin(deviceCode));
  ipcMain.handle('accounts:msInteractive', () => loginMicrosoftInteractive(mainWindow));
  ipcMain.handle('accounts:msRefresh', (_e, id: string) => refreshMicrosoftAccount(id));
  ipcMain.handle('accounts:addAuthlib', (_e, serverUrl: string, username: string, password: string) =>
    addAuthlibAccount(serverUrl, username, password),
  );

  // Mods & Modrinth
  ipcMain.handle('mods:search', (_e, query: string, mcVersion: string, loader: LoaderType, limit?: number) =>
    searchModrinth(query, mcVersion, loader, limit),
  );
  ipcMain.handle('mods:install', (_e, instanceId: string, slugOrId: string) =>
    installModrinthMod(instanceId, slugOrId),
  );
  ipcMain.handle('mods:installFpsPack', (_e, instanceId: string) => installFpsPack(instanceId));
  ipcMain.handle('mods:list', (_e, instanceId: string) => listInstalledMods(instanceId));
  ipcMain.handle('mods:toggle', (_e, instanceId: string, filename: string) => toggleMod(instanceId, filename));
  ipcMain.handle('mods:remove', (_e, instanceId: string, filename: string) => removeMod(instanceId, filename));
  ipcMain.handle('mods:importLocal', (_e, instanceId: string) => importLocalModJar(instanceId));

  // Skin Studio
  ipcMain.handle('skins:listWardrobe', () => listWardrobeSkins());
  ipcMain.handle('skins:importFile', (_e, name?: string, variant?: SkinVariant) => importSkinFromFile(name, variant));
  ipcMain.handle('skins:importUsername', (_e, username: string, variant?: SkinVariant) => importSkinByUsername(username, variant));
  ipcMain.handle('skins:delete', (_e, skinId: string) => deleteWardrobeSkin(skinId));
  ipcMain.handle('skins:getActiveAccount', (_e, accountId: string) => getActiveAccountSkin(accountId));
  ipcMain.handle('skins:applyToAccount', (_e, accountId: string, skinId: string, variant: SkinVariant) =>
    applySkinToAccount(accountId, skinId, variant),
  );
  ipcMain.handle('skins:setCape', (_e, accountId: string, capeId: string | null) => setActiveCape(accountId, capeId));

  // Latest Servers & Ping
  ipcMain.handle('servers:discover', () => discoverRecentServers());
  ipcMain.handle('servers:ping', (_e, ip: string) => pingServer(ip));
  ipcMain.handle('servers:pin', async (_e, name: string, ip: string, instanceId: string) => {
    pinServer(name, ip, instanceId);
    return discoverRecentServers();
  });
  ipcMain.handle('servers:removePinned', async (_e, id: string) => {
    removePinnedServer(id);
    return discoverRecentServers();
  });

  // Launch & Logs
  ipcMain.handle('game:launch', (_e, instanceId: string, quickPlayServer?: string) =>
    launchInstance(
      instanceId,
      {
        onProgress: (p) => mainWindow?.webContents.send('event:launchProgress', p),
        onConsole: (line) => mainWindow?.webContents.send('event:consoleLine', line),
        onStateChange: (runningId) => {
          if (loadSettings().boost.hideToTrayOnLaunch && mainWindow) {
            if (runningId) mainWindow.hide();
            else {
              mainWindow.show();
              mainWindow.focus();
            }
          }
        },
      },
      { quickPlayServer },
    ),
  );
  ipcMain.handle('game:stop', () => stopRunningGame());
  ipcMain.handle('game:runningId', () => getRunningInstanceId());
  ipcMain.handle('logs:sanitize', (_e, raw: string) => sanitizeGameLog(raw));

  // Discord Verification & Vie Client
  ipcMain.handle('vie:getSession', () => getVieSession());
  ipcMain.handle('vie:loginDiscord', () => loginVieDiscord(mainWindow));
  ipcMain.handle('vie:refreshSession', () => refreshVieSession());
  ipcMain.handle('vie:logoutDiscord', () => logoutVieDiscord());
  ipcMain.handle('vie:claimFree', () => claimVieFreeLicense());
  ipcMain.handle('vie:getInstalled', (_e, instanceId: string) => getInstalledVieClient(instanceId));
  ipcMain.handle('vie:install', (_e, instanceId: string) => installVieClient(instanceId));
}

if (process.platform === 'linux') {
  app.commandLine.appendSwitch('ozone-platform-hint', 'auto');
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createMainWindow();
  createTray();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
