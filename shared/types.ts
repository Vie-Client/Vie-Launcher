export type AccountType = 'microsoft' | 'session_token' | 'authlib' | 'offline';
export type LoaderType = 'vanilla' | 'fabric';
export type BoostPreset = 'balanced' | 'competitive' | 'low_end' | 'turbo';
export type SoundTheme = 'apple' | 'tactile' | 'off';
export type LanguageCode = 'vi' | 'en';
export type SkinVariant = 'classic' | 'slim';
export type VieTier = 'paid' | 'free' | 'none';

export interface VieDiscordUser {
  id: string;
  username: string;
  globalName: string;
  avatarUrl: string;
  isAdmin: boolean;
  isSeller: boolean;
  blacklisted: boolean;
  blacklistReason?: string;
}

export interface VieLicenseStatus {
  hasKey: boolean;
  code: string;
  plan: string;
  tier: VieTier;
  status: string;
  expiresAt: string | number | null;
  hwidBound: boolean;
  isFreeTier: boolean;
}

export interface VieClientSession {
  authenticated: boolean;
  user?: VieDiscordUser;
  license?: VieLicenseStatus;
  adoptTag?: Record<string, unknown> | null;
  clientInfo?: {
    version: string;
    downloadEnabled: boolean;
    maintenanceNotice: string;
  };
  error?: string;
}

export interface VieInstalledModInfo {
  installed: boolean;
  filename?: string;
  sizeBytes?: number;
  tierHint?: VieTier;
}
export type NavPage =
  | 'home'
  | 'vie'
  | 'instances'
  | 'accounts'
  | 'skins'
  | 'mods'
  | 'boost'
  | 'console'
  | 'settings';

export interface AccountProfile {
  id: string;
  type: AccountType;
  username: string;
  uuid: string;
  avatarUrl: string;
  authServerUrl?: string;
  tokenExpiresAt?: number;
  createdAt: number;
  lastUsedAt: number;
  active: boolean;
}

export interface MicrosoftDeviceFlow {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
}

export interface MicrosoftPollResult {
  status: 'pending' | 'complete' | 'error';
  slowDown?: boolean;
  account?: AccountProfile;
  error?: string;
}

export interface SavedSkinItem {
  id: string;
  name: string;
  variant: SkinVariant;
  filePath: string;
  dataUrl: string;
  source: 'upload' | 'username' | 'mojang';
  createdAt: number;
}

export interface MojangCape {
  id: string;
  alias: string;
  state: string;
  url: string;
}

export interface MojangSkinState {
  activeSkinDataUrl?: string;
  activeSkinUrl?: string;
  variant: SkinVariant;
  capes: MojangCape[];
  supportsUpload: boolean;
}

export interface ServerEntry {
  id: string;
  name: string;
  ip: string;
  iconDataUrl?: string;
  instanceId: string;
  instanceName: string;
  lastPlayedAt?: number;
  source: 'recent' | 'saved' | 'log' | 'pinned';
}

export interface ServerPingResult {
  ip: string;
  online: boolean;
  latencyMs: number;
  playersOnline?: number;
  playersMax?: number;
  version?: string;
  motd?: string;
  favicon?: string;
}

export interface FpsTuneReport {
  ok: boolean;
  preset: string;
  optionsTuned: boolean;
  sodiumTuned: boolean;
  hasBackup: boolean;
  restored: boolean;
  appliedKeys: string[];
  configsTuned?: string[];
}

export interface LiveTelemetry {
  ok: boolean;
  cpuLoadPct: number;
  totalRamMb: number;
  availRamMb: number;
  usedRamMb: number;
  gamePid: number;
  gameRamMb: number;
  timerResUs: number;
  sampledAtMs: number;
}

export interface FullStackBoostResult {
  ok: boolean;
  preset: BoostPreset;
  modsInstalled: string[];
  modsSkipped: string[];
  modsFailed: string[];
  tuneReport: FpsTuneReport;
  gpuHighPerf: boolean;
  disableFso: boolean;
}

export interface InstanceConfig {
  id: string;
  name: string;
  mcVersion: string;
  loader: LoaderType;
  fabricVersion?: string;
  ramMb: number;
  boostPreset: BoostPreset;
  customJvmArgs: string;
  resolutionWidth: number;
  resolutionHeight: number;
  createdAt: number;
  lastPlayedAt?: number;
  playTimeMinutes: number;
  iconVariant: 'dragon' | 'lotus' | 'drum' | 'jade';
}

export interface BoostSettings {
  preset: BoostPreset;
  highPriority: boolean;
  pinPCores: boolean;
  timerResolution1ms: boolean;
  gpuHighPerf: boolean;
  disableFullscreenOpt: boolean;
  highPerfPowerPlan: boolean;
  lwjglNoChecks: boolean;
  hideToTrayOnLaunch: boolean;
  trimLauncherMemory: boolean;
  ramMb: number;
  customJvmArgs: string;
  autoTuneOnLaunch?: boolean;
  gpuDriverEnv?: boolean;
}

export interface LauncherSettings {
  language: LanguageCode;
  reduceMotion: boolean;
  showStartupSplash?: boolean;
  soundTheme?: SoundTheme;
  soundVolume?: number;
  defaultWidth: number;
  defaultHeight: number;
  azureClientId: string;
  customJavaPath: string;
  instancesDir: string;
  boost: BoostSettings;
}

export interface HardwareInfo {
  ok: boolean;
  logicalCores: number;
  physicalCores: number;
  pCoreCount: number;
  eCoreCount: number;
  pCoreMask: string;
  totalRamMb: number;
  availRamMb: number;
  isHybridCpu: boolean;
  gpuName: string;
  osName: string;
  arch: string;
  nativeActive: boolean;
  rustActive: boolean;
}

export interface JavaRuntimeInfo {
  path: string;
  majorVersion: number;
  versionString: string;
  vendor: string;
  source: 'managed' | 'system' | 'env';
}

export interface MinecraftVersionItem {
  id: string;
  type: 'release' | 'snapshot' | 'old_beta' | 'old_alpha';
  releaseTime: string;
}

export interface LaunchProgress {
  instanceId: string;
  stage:
    | 'idle'
    | 'auth'
    | 'java'
    | 'manifest'
    | 'libraries'
    | 'assets'
    | 'natives'
    | 'launching'
    | 'running'
    | 'exited'
    | 'error';
  message: string;
  percent: number;
  currentFile?: string;
}

export interface ConsoleLine {
  id: number;
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'system';
  text: string;
}

export interface ModrinthProject {
  projectId: string;
  slug: string;
  title: string;
  description: string;
  author: string;
  downloads: number;
  iconUrl: string;
  categories: string[];
  latestVersion?: string;
}

export interface InstalledMod {
  filename: string;
  displayName: string;
  sizeBytes: number;
  enabled: boolean;
  modifiedAt: number;
  modId?: string;
  version?: string;
  isLibrary?: boolean;
  dependenciesInstalled?: string[];
}

export interface FpsPackResult {
  installed: string[];
  skipped: string[];
  failed: string[];
  librariesInstalled?: string[];
}

export interface VieLauncherAPI {
  // Window controls
  minimizeWindow: () => Promise<void>;
  maximizeWindow: () => Promise<void>;
  closeWindow: () => Promise<void>;
  openExternal: (url: string) => Promise<void>;
  openFolder: (dirPath?: string) => Promise<void>;

  // Hardware & Boost
  probeHardware: () => Promise<HardwareInfo>;
  getSettings: () => Promise<LauncherSettings>;
  updateSettings: (partial: Partial<LauncherSettings>) => Promise<LauncherSettings>;
  updateBoostSettings: (partial: Partial<BoostSettings>) => Promise<LauncherSettings>;
  previewJvmArgs: (instanceId?: string) => Promise<string[]>;
  autoOptimizeBoost: () => Promise<LauncherSettings>;
  trimLauncherMemory: () => Promise<boolean>;
  tuneInGameFps: (instanceId: string, preset: BoostPreset, restore?: boolean) => Promise<FpsTuneReport>;
  inspectInGameFps: (instanceId: string) => Promise<FpsTuneReport>;
  sampleTelemetry: () => Promise<LiveTelemetry>;
  applyFullStackBoost: (instanceId: string, preset: BoostPreset) => Promise<FullStackBoostResult>;

  // Versions & Java
  fetchMinecraftVersions: () => Promise<MinecraftVersionItem[]>;
  fetchFabricLoaders: (mcVersion: string) => Promise<string[]>;
  detectJavaRuntimes: () => Promise<JavaRuntimeInfo[]>;
  installTemurinJava: (majorVersion: number) => Promise<JavaRuntimeInfo>;

  // Instances
  listInstances: () => Promise<InstanceConfig[]>;
  createInstance: (input: {
    name: string;
    mcVersion: string;
    loader: LoaderType;
    fabricVersion?: string;
    ramMb: number;
    boostPreset: BoostPreset;
    resolutionWidth?: number;
    resolutionHeight?: number;
    installFpsPack?: boolean;
    iconVariant?: InstanceConfig['iconVariant'];
  }) => Promise<InstanceConfig>;
  updateInstance: (id: string, patch: Partial<InstanceConfig>) => Promise<InstanceConfig>;
  deleteInstance: (id: string) => Promise<void>;
  duplicateInstance: (id: string) => Promise<InstanceConfig>;
  openInstanceFolder: (id: string) => Promise<void>;

  // Accounts & Alting
  listAccounts: () => Promise<AccountProfile[]>;
  setActiveAccount: (id: string) => Promise<AccountProfile[]>;
  removeAccount: (id: string) => Promise<AccountProfile[]>;
  addOfflineAccount: (username: string) => Promise<AccountProfile>;
  addSessionTokenAccount: (rawInput: string) => Promise<AccountProfile>;
  verifySessionToken: (id: string) => Promise<{ valid: boolean; account?: AccountProfile; error?: string }>;
  exportSessionToken: (id: string) => Promise<string>;
  startMicrosoftDeviceLogin: () => Promise<MicrosoftDeviceFlow>;
  pollMicrosoftDeviceLogin: (deviceCode: string) => Promise<MicrosoftPollResult>;
  loginMicrosoftInteractive: () => Promise<AccountProfile>;
  refreshMicrosoftAccount: (id: string) => Promise<AccountProfile>;
  addAuthlibAccount: (serverUrl: string, username: string, password: string) => Promise<AccountProfile>;

  // Skin Studio
  listWardrobeSkins: () => Promise<SavedSkinItem[]>;
  importSkinFromFile: (name?: string, variant?: SkinVariant) => Promise<SavedSkinItem | null>;
  importSkinByUsername: (username: string, variant?: SkinVariant) => Promise<SavedSkinItem>;
  deleteWardrobeSkin: (skinId: string) => Promise<SavedSkinItem[]>;
  getActiveAccountSkin: (accountId: string) => Promise<MojangSkinState>;
  applySkinToAccount: (accountId: string, skinId: string, variant: SkinVariant) => Promise<{ ok: boolean; message: string; avatarUrl?: string }>;
  setActiveCape: (accountId: string, capeId: string | null) => Promise<{ ok: boolean }>;

  // Latest Servers & Ping
  discoverRecentServers: () => Promise<ServerEntry[]>;
  pingServer: (ip: string) => Promise<ServerPingResult>;
  pinServer: (name: string, ip: string, instanceId: string) => Promise<ServerEntry[]>;
  removePinnedServer: (id: string) => Promise<ServerEntry[]>;

  // Mods & Modrinth
  searchModrinth: (query: string, mcVersion: string, loader: LoaderType, limit?: number) => Promise<ModrinthProject[]>;
  installModrinthMod: (instanceId: string, slugOrId: string) => Promise<InstalledMod>;
  installFpsPack: (instanceId: string) => Promise<FpsPackResult>;
  listInstalledMods: (instanceId: string) => Promise<InstalledMod[]>;
  toggleMod: (instanceId: string, filename: string) => Promise<InstalledMod[]>;
  removeMod: (instanceId: string, filename: string) => Promise<InstalledMod[]>;
  importLocalModJar: (instanceId: string) => Promise<InstalledMod | null>;

  // Launch & Console
  launchInstance: (instanceId: string, quickPlayServer?: string) => Promise<{ ok: boolean; error?: string }>;
  stopRunningGame: () => Promise<void>;
  getRunningInstanceId: () => Promise<string | null>;
  sanitizeLogText: (raw: string) => Promise<string>;

  // Discord Verification & Vie Client (Free/Paid loader installer)
  getVieSession: () => Promise<VieClientSession>;
  loginVieDiscord: () => Promise<VieClientSession>;
  refreshVieSession: () => Promise<VieClientSession>;
  logoutVieDiscord: () => Promise<VieClientSession>;
  claimVieFreeLicense: () => Promise<{ ok: boolean; message: string; session?: VieClientSession }>;
  getInstalledVieClient: (instanceId: string) => Promise<VieInstalledModInfo>;
  installVieClient: (instanceId: string) => Promise<{ ok: boolean; filename?: string; tier?: VieTier; message: string }>;

  // Event listeners
  onLaunchProgress: (cb: (progress: LaunchProgress) => void) => () => void;
  onConsoleLine: (cb: (line: ConsoleLine) => void) => () => void;
}
