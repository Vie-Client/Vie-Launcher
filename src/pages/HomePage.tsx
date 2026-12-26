import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Blocks,
  Cpu,
  Feather,
  Flame,
  FolderOpen,
  Gauge,
  Settings2,
  Shirt,
  SlidersHorizontal,
  Upload,
  Users,
  Zap,
} from 'lucide-react';
import type {
  AccountProfile,
  BoostPreset,
  HardwareInfo,
  InstanceConfig,
  LauncherSettings,
  LiveTelemetry,
  MojangSkinState,
  NavPage,
  VieClientSession,
  VieInstalledModInfo,
} from '@shared/types';
import defaultSkinUrl from '../assets/default-vie-skin.png';
import imgLiquidGlass from '../assets/showcase/ui-liquid-glass.webp';
import {
  MinecraftShaderBanner,
  SHADER_SCENES,
  type WorldSceneId,
} from '../components/home/MinecraftShaderBanner';
import { VieMark } from '../components/heritage/VietnameseMotifs';
import { InteractiveGlassCard } from '../components/ui/InteractiveGlass';
import { soundEngine } from '../audio/soundEngine';
import { RecentServersPanel } from '../components/servers/RecentServersPanel';
import { SkinPreviewCanvas } from '../components/skins/SkinPreviewCanvas';
import { useI18n } from '../i18n/I18nContext';

interface HomePageProps {
  instances: InstanceConfig[];
  selectedInstanceId: string;
  activeAccount: AccountProfile | null;
  hw: HardwareInfo | null;
  settings: LauncherSettings | null;
  reduceMotion?: boolean;
  isGameRunning?: boolean;
  sceneId: WorldSceneId;
  onSelectScene: (next: WorldSceneId) => void;
  popStage?: 'idle' | 'inhale' | 'pop';
  popEpoch?: number;
  vieSession?: VieClientSession;
  vieInstalled?: VieInstalledModInfo;
  vieBusy?: boolean;
  onLoginDiscord?: () => void;
  onInstallVieClient?: () => void;
  onJoinServer: (instanceId: string, ip: string) => void;
  onNavigate: (page: NavPage) => void;
  onEditInstance: (inst: InstanceConfig) => void;
  onTuneFps: (inst: InstanceConfig) => void;
  onQuickPreset: (preset: BoostPreset) => void;
  onInstallFpsPack: () => void;
  onImportMod: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function HomePage({
  instances,
  selectedInstanceId,
  activeAccount,
  hw,
  settings,
  reduceMotion = false,
  isGameRunning = false,
  sceneId,
  onSelectScene,
  popStage = 'idle',
  popEpoch = 0,
  vieSession,
  vieInstalled,
  vieBusy = false,
  onLoginDiscord,
  onInstallVieClient,
  onJoinServer,
  onNavigate,
  onEditInstance,
  onTuneFps,
  onQuickPreset,
  onInstallFpsPack,
  onImportMod,
  onNotify,
}: HomePageProps) {
  const { t } = useI18n();
  const [accountSkin, setAccountSkin] = useState<MojangSkinState | null>(null);
  const [telemetry, setTelemetry] = useState<LiveTelemetry | null>(null);

  useEffect(() => {
    if (!activeAccount) {
      setAccountSkin(null);
      return;
    }
    void window.vieLauncher.getActiveAccountSkin(activeAccount.id).then(setAccountSkin);
  }, [activeAccount?.id]);

  useEffect(() => {
    if (reduceMotion || isGameRunning) return;
    let alive = true;
    const poll = () => {
      void window.vieLauncher
        .sampleTelemetry()
        .then((res) => {
          if (alive && res?.ok) setTelemetry(res);
        })
        .catch(() => {});
    };
    poll();
    const timer = window.setInterval(poll, 2600);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [reduceMotion, isGameRunning]);

  const active = instances.find((i) => i.id === selectedInstanceId) ?? instances[0];
  const preset = active?.boostPreset ?? settings?.boost.preset ?? 'competitive';

  const presetOptions: Array<{
    id: BoostPreset;
    label: string;
    shortDesc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'turbo', label: t('turboMode'), shortDesc: t('modeTurboShort'), icon: Zap },
    { id: 'competitive', label: t('competitiveMode'), shortDesc: t('modeCompShort'), icon: Flame },
    { id: 'balanced', label: t('balancedMode'), shortDesc: t('modeBalShort'), icon: SlidersHorizontal },
    { id: 'low_end', label: t('lowEndMode'), shortDesc: t('modeLowShort'), icon: Feather },
  ];

  const sceneOptions: Array<{ id: WorldSceneId; label: string }> = [
    { id: 'sunset', label: t('sceneSunset') },
    { id: 'night', label: t('sceneNight') },
    { id: 'cherry', label: t('sceneCherry') },
    { id: 'dawn', label: t('sceneDawn') },
  ];

  const ease = [0.22, 1, 0.36, 1] as const;
  const isInhaling = !reduceMotion && popStage === 'inhale';
  const isPopping = !reduceMotion && popStage === 'pop';
  const popSpring = {
    type: 'spring' as const,
    stiffness: 420,
    damping: 25,
    mass: 0.82,
  };

  return (
    <div key={`home-pop-${popEpoch}`} className="flex min-h-full flex-col gap-3.5">
      {/* Top Real In-Game Minecraft Shader Hero Stage */}
      <motion.section
        initial={
          reduceMotion
            ? false
            : isPopping
              ? { opacity: 0.15, y: 54, scale: 0.72 }
              : { opacity: 0, y: 12 }
        }
        animate={
          isInhaling
            ? { opacity: 0, y: 64, scale: 0.68 }
            : { opacity: 1, y: 0, scale: 1 }
        }
        transition={isPopping ? { ...popSpring, delay: 0.01 } : { duration: 0.32, ease }}
        className="relative flex min-h-[308px] origin-center flex-col overflow-hidden rounded-2xl border border-white/[0.10] bg-[#0D0D12] shadow-[0_18px_42px_-24px_rgba(0,0,0,0.85)] md:flex-row"
      >
        {/* Animated Real Minecraft Shader Screenshot Banner (Mellow / Miniature MIT) */}
        <MinecraftShaderBanner
          sceneId={sceneId}
          paused={reduceMotion || isGameRunning}
        />

        {/* Studio scrims preserving real shader lighting & water reflections */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0A0A0D]/84 via-[#0A0A0D]/38 to-[#0A0A0D]/16"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0A0D]/82 via-transparent to-transparent"
        />

        {/* Top-right sleek frosted scene switcher with live mini-thumbnails */}
        <div className="absolute right-4 top-3.5 z-20 flex items-center gap-0.5 rounded-full border border-white/[0.14] bg-black/50 p-0.5 backdrop-blur-md">
          {sceneOptions.map((opt) => {
            const activeScene = sceneId === opt.id;
            return (
              <button
                key={opt.id}
                onClick={() => {
                  soundEngine.playClick();
                  onSelectScene(opt.id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full py-0.5 pl-1 pr-2 text-[10px] font-medium transition-colors duration-150 ${
                  activeScene
                    ? 'bg-white/[0.22] text-white shadow-sm'
                    : 'text-ink-secondary hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                <img
                  src={SHADER_SCENES[opt.id]}
                  alt=""
                  className="h-3.5 w-5 rounded-[3px] object-cover ring-1 ring-white/20"
                />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        {/* Left 68%: Instance Identity + Spec Pills + Frosted Toolbar */}
        <div className="relative z-10 flex flex-1 flex-col justify-between p-5 md:w-[68%] md:p-6">
          <div>
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.05, duration: 0.28, ease }}
              className="mb-3 flex flex-wrap items-center gap-2"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-black/45 px-2.5 py-1 text-[11px] font-medium text-ink-secondary backdrop-blur-md">
                <VieMark size={16} />
                <span>{t('activeProfile')}</span>
              </div>
              {vieSession?.authenticated ? (
                <button
                  onClick={() => onNavigate('accounts')}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold backdrop-blur-md transition-colors ${
                    vieSession.license?.tier === 'paid'
                      ? 'border-bronze/50 bg-bronze-soft/90 text-bronze-bright hover:bg-bronze/25'
                      : vieSession.license?.tier === 'free'
                        ? 'border-jade/40 bg-jade-soft/90 text-[#6EE7B7] hover:bg-jade/25'
                        : 'border-white/[0.14] bg-black/50 text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      vieSession.license?.tier === 'paid'
                        ? 'bg-bronze-bright'
                        : vieSession.license?.tier === 'free'
                          ? 'bg-jade'
                          : 'bg-ink-muted'
                    }`}
                  />
                  <span>
                    {vieSession.license?.tier === 'paid'
                      ? `Vie ${t('vieTierPaid')}`
                      : vieSession.license?.tier === 'free'
                        ? `Vie ${t('vieTierFree')}`
                        : t('vieTierNone')}
                  </span>
                </button>
              ) : (
                <button
                  onClick={onLoginDiscord}
                  disabled={vieBusy}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.14] bg-black/45 px-2.5 py-1 text-[10px] font-medium text-ink-secondary backdrop-blur-md transition-colors hover:border-bronze/40 hover:text-ink-primary disabled:opacity-50"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-ink-muted" />
                  <span>{t('vieLoginDiscord')}</span>
                </button>
              )}
            </motion.div>

            <motion.h1
              initial={reduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.32, ease }}
              className="text-[32px] font-bold leading-[1.08] tracking-[-0.025em] text-ink-primary drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]"
            >
              {active ? active.name : t('emptyInstances')}
            </motion.h1>

            {active && (
              <motion.div
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.16, duration: 0.28, ease }}
                className="mt-3.5 flex flex-wrap items-center gap-2 text-[12px]"
              >
                <span className="rounded-md border border-white/[0.14] bg-black/50 px-2.5 py-0.5 font-medium text-ink-primary backdrop-blur-md">
                  {active.mcVersion}
                </span>
                <span className="rounded-md border border-bronze/40 bg-bronze-soft/90 px-2.5 py-0.5 font-medium text-bronze-bright backdrop-blur-md">
                  {active.loader === 'fabric' ? 'Fabric' : 'Vanilla'}
                </span>
                <span className="rounded-md border border-white/[0.14] bg-black/50 px-2.5 py-0.5 text-ink-secondary backdrop-blur-md">
                  {Math.round(active.ramMb / 1024)} GB RAM
                </span>
                {active.playTimeMinutes > 0 && (
                  <span className="pl-1 text-ink-primary/75 drop-shadow-sm">
                    {active.playTimeMinutes} {t('playedMinutes')}
                  </span>
                )}
              </motion.div>
            )}
          </div>

          {/* Bottom Frosted Glass Operational Toolbar */}
          {active && (
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.22, duration: 0.28, ease }}
              className="mt-8 flex flex-wrap items-center gap-1.5 whitespace-nowrap"
            >
              <motion.button
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.96 }}
                disabled={vieBusy}
                onClick={onInstallVieClient}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-bronze/45 bg-bronze-soft/85 px-2 text-[11px] font-semibold text-bronze-bright backdrop-blur-md transition-colors hover:bg-bronze/25 disabled:opacity-50"
              >
                <VieMark size={13} />
                <span>
                  {!vieSession?.authenticated
                    ? 'Vie Client'
                    : vieInstalled?.installed
                      ? t('vieUpdateClient')
                      : t('vieInstallClient')}
                </span>
              </motion.button>
              <motion.button
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.96 }}
                onClick={onInstallFpsPack}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-jade/35 bg-jade/18 px-2 text-[11px] font-medium text-[#A7F3D0] backdrop-blur-md transition-colors hover:bg-jade/28"
              >
                <Blocks className="h-3 w-3" />
                <span>{t('installFpsPack')}</span>
              </motion.button>
              <motion.button
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => onTuneFps(active)}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-white/[0.14] bg-white/[0.10] px-2 text-[11px] font-medium text-ink-primary backdrop-blur-md transition-colors hover:bg-white/[0.18]"
              >
                <Zap className="h-3 w-3 text-bronze" />
                <span>{t('tuneInGameShort')}</span>
              </motion.button>
              <motion.button
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.96 }}
                onClick={onImportMod}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-white/[0.12] bg-black/50 px-2 text-[11px] font-medium text-ink-secondary backdrop-blur-md transition-colors hover:border-white/[0.22] hover:text-ink-primary"
              >
                <Upload className="h-3 w-3" />
                <span>{t('importModJar')}</span>
              </motion.button>
              <motion.button
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => void window.vieLauncher.openInstanceFolder(active.id)}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-white/[0.12] bg-black/50 px-2 text-[11px] font-medium text-ink-secondary backdrop-blur-md transition-colors hover:border-white/[0.22] hover:text-ink-primary"
              >
                <FolderOpen className="h-3 w-3" />
                <span>{t('openFolder')}</span>
              </motion.button>
              <motion.button
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => onEditInstance(active)}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-white/[0.12] bg-black/50 px-2 text-[11px] font-medium text-ink-secondary backdrop-blur-md transition-colors hover:border-white/[0.22] hover:text-ink-primary"
              >
                <Settings2 className="h-3 w-3" />
                <span>{t('editInstance')}</span>
              </motion.button>
            </motion.div>
          )}
        </div>

        {/* Right 32%: Live WebGL 3D Character floating over the live Minecraft world */}
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.14, duration: 0.36, ease }}
          className="relative z-10 flex flex-col items-center justify-end gap-2 px-4 pb-4 pt-12 md:w-[32%]"
        >
          <div className="flex flex-1 items-center justify-center pt-1">
            <div className="relative flex items-center justify-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1.5 h-4 w-24 rounded-full bg-black/60 blur-md"
              />
              <SkinPreviewCanvas
                skinSrc={accountSkin?.activeSkinDataUrl ?? defaultSkinUrl}
                variant={accountSkin?.variant ?? 'classic'}
                showOuterLayer
                animateWalk={!reduceMotion && !isGameRunning}
                width={172}
                height={186}
              />
            </div>
          </div>

          <div className="flex w-full max-w-[270px] items-center justify-between gap-2 rounded-xl border border-white/[0.12] bg-black/55 px-3 py-2 backdrop-blur-md">
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold text-ink-primary">
                {activeAccount ? activeAccount.username : t('guestAccountLabel')}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-ink-muted">
                {activeAccount ? activeAccount.type.replace('_', ' ') : 'Offline preview'}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => onNavigate('skins')}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-white/[0.12] bg-white/[0.08] px-2 text-[11px] font-medium text-ink-primary transition-colors hover:bg-white/[0.16]"
                title={t('changeSkin')}
              >
                <Shirt className="h-3 w-3 text-bronze" />
                <span>{t('changeSkin')}</span>
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => onNavigate('accounts')}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.10] bg-white/[0.05] text-ink-secondary transition-colors hover:bg-white/[0.14] hover:text-ink-primary"
                title={t('switchAlt')}
              >
                <Users className="h-3.5 w-3.5" />
              </motion.button>
            </div>
          </div>
        </motion.div>
      </motion.section>

      {/* Bottom 2-Col Operational Deck */}
      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
        <motion.div
          initial={
            reduceMotion
              ? false
              : isPopping
                ? { opacity: 0.1, x: 76, y: -44, scale: 0.72 }
                : { opacity: 0, y: 14 }
          }
          animate={
            isInhaling
              ? { opacity: 0, x: 84, y: -52, scale: 0.68 }
              : { opacity: 1, x: 0, y: 0, scale: 1 }
          }
          transition={isPopping ? { ...popSpring, delay: 0.055 } : { delay: 0.14, duration: 0.34, ease }}
          className="min-w-0 origin-top-right lg:col-span-7"
        >
          <RecentServersPanel
            instances={instances}
            selectedInstanceId={selectedInstanceId}
            onJoinServer={onJoinServer}
            onNotify={onNotify}
          />
        </motion.div>

        <motion.div
          initial={
            reduceMotion
              ? false
              : isPopping
                ? { opacity: 0.1, x: -76, y: -44, scale: 0.72 }
                : false
          }
          animate={
            isInhaling
              ? { opacity: 0, x: -84, y: -52, scale: 0.68 }
              : { opacity: 1, x: 0, y: 0, scale: 1 }
          }
          transition={isPopping ? { ...popSpring, delay: 0.085 } : { duration: 0.28, ease }}
          className="flex origin-top-left lg:col-span-5"
        >
        <InteractiveGlassCard
          reduceMotion={reduceMotion}
          className="panel flex w-full flex-col justify-between rounded-xl p-4"
        >
          <div className="relative z-20">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gauge className="h-4 w-4 text-jade" />
                <h2 className="text-[13px] font-semibold text-ink-primary">
                  {t('quickBoostTitle')}
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded border border-jade/30 bg-jade-soft px-2 py-0.5 text-[10px] font-semibold text-[#6EE7B7]">
                <span className="vie-status-ping h-1.5 w-1.5 rounded-full bg-jade text-jade" />
                {t('boostActiveBadge')}
              </span>
            </div>

            {/* Compact obsidian-bronze Vie Client Readiness tile with real GUI backdrop */}
            <div className="panel-vie-pass relative mt-3 flex items-center justify-between gap-2 overflow-hidden rounded-lg px-3 py-2.5">
              <img
                src={imgLiquidGlass}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#170C0E]/92 via-[#151218]/78 to-[#1B150E]/88"
              />
              <div className="relative z-10 flex min-w-0 items-center gap-2">
                <VieMark size={20} />
                <span className="truncate text-[11.5px] font-semibold text-ink-primary">
                  {vieInstalled?.installed
                    ? t('vieStatusReady')
                    : vieSession?.authenticated
                      ? t('vieStatusNotInstalled')
                      : 'Vie Client'}
                </span>
              </div>
              <div className="relative z-10 flex shrink-0 items-center gap-1.5">
                <button
                  onClick={() => onNavigate('vie')}
                  className="inline-flex items-center gap-1 rounded-md border border-white/[0.12] bg-black/45 px-2 py-1 text-[10.5px] font-medium text-ink-secondary transition-colors hover:border-white/[0.24] hover:text-ink-primary"
                >
                  <span>{t('vieShowcaseExploreBtn')}</span>
                  <ArrowRight className="h-2.5 w-2.5" />
                </button>
                {vieInstalled?.installed ? (
                  <button
                    onClick={() => onNavigate('accounts')}
                    className="rounded-md border border-white/[0.12] bg-black/45 px-2.5 py-1 text-[10.5px] font-medium text-ink-primary transition-colors hover:border-white/[0.24]"
                  >
                    {t('vieManageBtn')}
                  </button>
                ) : (
                  <button
                    onClick={onInstallVieClient}
                    disabled={vieBusy}
                    className="rounded-md border border-bronze/45 bg-bronze-soft px-2.5 py-1 text-[10.5px] font-semibold text-bronze-bright transition-colors hover:bg-bronze/25 disabled:opacity-50"
                  >
                    {vieSession?.authenticated ? t('vieInstallClient') : t('vieLoginDiscord')}
                  </button>
                )}
              </div>
            </div>

            {/* 4 tactile Experience Mode pills (2x2 grid) */}
            <div className="mt-2.5 grid grid-cols-2 gap-1.5">
              {presetOptions.map((opt) => {
                const selected = preset === opt.id;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    onClick={() => {
                      soundEngine.playToggle(true);
                      onQuickPreset(opt.id);
                    }}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors duration-150 ${
                      selected
                        ? 'border-bronze/55 bg-[#201A14]/90 text-ink-primary'
                        : 'border-white/[0.06] bg-black/35 text-ink-secondary hover:border-white/[0.14] hover:bg-white/[0.04]'
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        selected ? 'text-bronze-bright' : 'text-ink-muted'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-semibold leading-tight text-ink-primary">
                        {opt.label}
                      </div>
                      <div className="truncate text-[9.5px] text-ink-muted">
                        {opt.shortDesc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 2 Quick-Jump Shortcut tiles */}
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                onClick={() => onNavigate('mods')}
                className="group flex items-center gap-2.5 rounded-lg border border-white/[0.06] bg-black/35 px-3 py-2 text-left transition-colors hover:border-jade/40 hover:bg-white/[0.04]"
              >
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-jade-soft text-jade">
                  <Blocks className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[11.5px] font-semibold text-ink-primary">
                    {t('quickShortcutMods')}
                  </div>
                  <div className="truncate text-[10px] text-ink-muted">
                    {t('quickShortcutModsSub')}
                  </div>
                </div>
              </button>
              <button
                onClick={() => onNavigate('skins')}
                className="group flex items-center gap-2.5 rounded-lg border border-white/[0.06] bg-black/35 px-3 py-2 text-left transition-colors hover:border-bronze/40 hover:bg-white/[0.04]"
              >
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-bronze-soft text-bronze-bright">
                  <Shirt className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[11.5px] font-semibold text-ink-primary">
                    {t('quickShortcutSkins')}
                  </div>
                  <div className="truncate text-[10px] text-ink-muted">
                    {t('quickShortcutSkinsSub')}
                  </div>
                </div>
              </button>
            </div>
          </div>

          <div className="relative z-20 mt-3 space-y-2">
            {/* Live mini hardware telemetry strip */}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-black/35 px-2.5 py-1.5 text-[10.5px] text-ink-secondary">
              <div className="flex min-w-0 items-center gap-1.5 truncate">
                <Cpu className="h-3 w-3 shrink-0 text-jade" />
                <span className="font-mono text-ink-primary">
                  CPU {telemetry ? Math.round(telemetry.cpuLoadPct) : '--'}%
                </span>
                <span className="text-ink-muted">·</span>
                <span className="font-mono text-ink-primary">
                  {t('homeTelemetryRamFree')}{' '}
                  {telemetry
                    ? (telemetry.availRamMb / 1024).toFixed(1)
                    : hw
                      ? (hw.availRamMb / 1024).toFixed(1)
                      : '--'}{' '}
                  GB
                </span>
              </div>
              <span className="shrink-0 rounded border border-bronze/30 bg-bronze-soft px-1.5 py-0.5 text-[9.5px] font-semibold text-bronze-bright">
                {t('homeTelemetryEngine')}
              </span>
            </div>

            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onNavigate('boost')}
              className="group inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-surface-hover text-[12px] font-medium text-ink-primary transition-colors hover:border-line-strong hover:bg-[#22222C]"
            >
              <span>{t('quickBoostOpenStudio')}</span>
              <ArrowRight className="h-3.5 w-3.5 text-bronze transition-transform group-hover:translate-x-0.5" />
            </motion.button>
          </div>
        </InteractiveGlassCard>
        </motion.div>
      </div>
    </div>
  );
}
