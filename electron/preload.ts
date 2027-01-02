import { contextBridge, ipcRenderer } from 'electron';
import type { ConsoleLine, LaunchProgress, VieLauncherAPI } from '@shared/types';

const api: VieLauncherAPI = {
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window:maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  openFolder: (dirPath) => ipcRenderer.invoke('shell:openFolder', dirPath),

  probeHardware: () => ipcRenderer.invoke('hw:probe'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (partial) => ipcRenderer.invoke('settings:update', partial),
  updateBoostSettings: (partial) => ipcRenderer.invoke('boost:update', partial),
  previewJvmArgs: (instanceId) => ipcRenderer.invoke('boost:previewJvm', instanceId),
  autoOptimizeBoost: () => ipcRenderer.invoke('boost:autoOptimize'),
  trimLauncherMemory: () => ipcRenderer.invoke('boost:trimMemory'),
  tuneInGameFps: (instanceId, preset, restore) =>
    ipcRenderer.invoke('boost:tuneInGameFps', instanceId, preset, restore),
  inspectInGameFps: (instanceId) => ipcRenderer.invoke('boost:inspectInGameFps', instanceId),
  sampleTelemetry: () => ipcRenderer.invoke('hw:telemetry'),
  applyFullStackBoost: (instanceId, preset) =>
    ipcRenderer.invoke('boost:applyFullStack', instanceId, preset),

  fetchMinecraftVersions: () => ipcRenderer.invoke('mc:versions'),
  fetchFabricLoaders: (mcVersion) => ipcRenderer.invoke('mc:fabricLoaders', mcVersion),
  detectJavaRuntimes: () => ipcRenderer.invoke('java:detect'),
  installTemurinJava: (majorVersion) => ipcRenderer.invoke('java:install', majorVersion),

  listInstances: () => ipcRenderer.invoke('instances:list'),
  createInstance: (input) => ipcRenderer.invoke('instances:create', input),
  updateInstance: (id, patch) => ipcRenderer.invoke('instances:update', id, patch),
  deleteInstance: (id) => ipcRenderer.invoke('instances:delete', id),
  duplicateInstance: (id) => ipcRenderer.invoke('instances:duplicate', id),
  openInstanceFolder: (id) => ipcRenderer.invoke('instances:openFolder', id),

  listAccounts: () => ipcRenderer.invoke('accounts:list'),
  setActiveAccount: (id) => ipcRenderer.invoke('accounts:setActive', id),
  removeAccount: (id) => ipcRenderer.invoke('accounts:remove', id),
  addOfflineAccount: (username) => ipcRenderer.invoke('accounts:addOffline', username),
  addSessionTokenAccount: (rawInput) => ipcRenderer.invoke('accounts:addSession', rawInput),
  verifySessionToken: (id) => ipcRenderer.invoke('accounts:verifySession', id),
  exportSessionToken: (id) => ipcRenderer.invoke('accounts:exportToken', id),
  startMicrosoftDeviceLogin: () => ipcRenderer.invoke('accounts:msStart'),
  pollMicrosoftDeviceLogin: (deviceCode) => ipcRenderer.invoke('accounts:msPoll', deviceCode),
  loginMicrosoftInteractive: () => ipcRenderer.invoke('accounts:msInteractive'),
  refreshMicrosoftAccount: (id) => ipcRenderer.invoke('accounts:msRefresh', id),
  addAuthlibAccount: (serverUrl, username, password) =>
    ipcRenderer.invoke('accounts:addAuthlib', serverUrl, username, password),

  listWardrobeSkins: () => ipcRenderer.invoke('skins:listWardrobe'),
  importSkinFromFile: (name, variant) => ipcRenderer.invoke('skins:importFile', name, variant),
  importSkinByUsername: (username, variant) => ipcRenderer.invoke('skins:importUsername', username, variant),
  deleteWardrobeSkin: (skinId) => ipcRenderer.invoke('skins:delete', skinId),
  getActiveAccountSkin: (accountId) => ipcRenderer.invoke('skins:getActiveAccount', accountId),
  applySkinToAccount: (accountId, skinId, variant) =>
    ipcRenderer.invoke('skins:applyToAccount', accountId, skinId, variant),
  setActiveCape: (accountId, capeId) => ipcRenderer.invoke('skins:setCape', accountId, capeId),

  discoverRecentServers: () => ipcRenderer.invoke('servers:discover'),
  pingServer: (ip) => ipcRenderer.invoke('servers:ping', ip),
  pinServer: (name, ip, instanceId) => ipcRenderer.invoke('servers:pin', name, ip, instanceId),
  removePinnedServer: (id) => ipcRenderer.invoke('servers:removePinned', id),

  searchModrinth: (query, mcVersion, loader, limit) =>
    ipcRenderer.invoke('mods:search', query, mcVersion, loader, limit),
  installModrinthMod: (instanceId, slugOrId) => ipcRenderer.invoke('mods:install', instanceId, slugOrId),
  installFpsPack: (instanceId) => ipcRenderer.invoke('mods:installFpsPack', instanceId),
  listInstalledMods: (instanceId) => ipcRenderer.invoke('mods:list', instanceId),
  toggleMod: (instanceId, filename) => ipcRenderer.invoke('mods:toggle', instanceId, filename),
  removeMod: (instanceId, filename) => ipcRenderer.invoke('mods:remove', instanceId, filename),
  importLocalModJar: (instanceId) => ipcRenderer.invoke('mods:importLocal', instanceId),

  launchInstance: (instanceId, quickPlayServer) => ipcRenderer.invoke('game:launch', instanceId, quickPlayServer),
  stopRunningGame: () => ipcRenderer.invoke('game:stop'),
  getRunningInstanceId: () => ipcRenderer.invoke('game:runningId'),
  sanitizeLogText: (raw) => ipcRenderer.invoke('logs:sanitize', raw),

  getVieSession: () => ipcRenderer.invoke('vie:getSession'),
  loginVieDiscord: () => ipcRenderer.invoke('vie:loginDiscord'),
  refreshVieSession: () => ipcRenderer.invoke('vie:refreshSession'),
  logoutVieDiscord: () => ipcRenderer.invoke('vie:logoutDiscord'),
  claimVieFreeLicense: () => ipcRenderer.invoke('vie:claimFree'),
  getInstalledVieClient: (instanceId) => ipcRenderer.invoke('vie:getInstalled', instanceId),
  installVieClient: (instanceId) => ipcRenderer.invoke('vie:install', instanceId),

  onLaunchProgress: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, payload: LaunchProgress) => cb(payload);
    ipcRenderer.on('event:launchProgress', handler);
    return () => ipcRenderer.removeListener('event:launchProgress', handler);
  },
  onConsoleLine: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, payload: ConsoleLine) => cb(payload);
    ipcRenderer.on('event:consoleLine', handler);
    return () => ipcRenderer.removeListener('event:consoleLine', handler);
  },
};

contextBridge.exposeInMainWorld('vieLauncher', api);
