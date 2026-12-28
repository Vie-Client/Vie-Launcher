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
import { getAccountTypeLabel } from '../i18n/translations';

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
    const timer = window.setInterval(poll, 3000);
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
      {/* Top Real In-Game Minecraft Shader Hero Stage with Apple Specular Glass Rim */}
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
        className="relative flex min-h-[296px] origin-center flex-col overflow-hidden rounded-2xl border border-white/[0.11] bg-[#0D0D12] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_20px_44px_-24px_rgba(0,0,0,0.88)] md:flex-row"
      >
        <MinecraftShaderBanner
          sceneId={sceneId}
          paused={reduceMotion || isGameRunning}
        />

        {/* Studio scrims preserving real shader lighting & water reflections */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#09090C]/86 via-[#09090C]/42 to-[#09090C]/16"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090C]/82 via-transparent to-transparent"
        />

        {/* Top-right Apple sliding glass scene switcher */}
        <div className="absolute right-4 top-3.5 z-20 flex items-center gap-0.5 rounded-full border border-white/[0.14] bg-black/45 p-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] backdrop-blur-xl">
          {sceneOptions.map((opt) => {
            const activeScene = sceneId === opt.id;
            return (
              <button
                key={opt.id}
                onClick={() => {
                  soundEngine.playClick();
                  onSelectScene(opt.id);
                }}
                className={`relative inline-flex items-center gap-1.5 rounded-full py-0.5 pl-1 pr-2.5 text-[10.5px] font-medium transition-colors ${
                  activeScene ? 'text-white' : 'text-ink-secondary hover:text-white'
                }`}
              >
                {activeScene && (
                  <motion.span
                    layoutId="homeScenePill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-white/[0.18] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                  />
                )}
                <img
                  src={SHADER_SCENES[opt.id]}
                  alt=""
                  className="relative z-10 h-3.5 w-5 rounded-[3px] object-cover ring-1 ring-white/20"
                />
                <span className="relative z-10">{opt.label}</span>
              </button>
            );
          })}
        </div>

        {/* Left 68%: Instance Identity + Spec Pills + Cohesive Frosted Glass Toolbar */}
        <div className="relative z-10 flex flex-1 flex-col justify-between p-5 md:w-[68%] md:p-6">
          <div>
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.05, duration: 0.28, ease }}
              className="mb-3 flex flex-wrap items-center gap-2"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-black/45 px-2.5 py-1 text-[11px] font-medium text-ink-secondary shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md">
                <VieMark size={15} />
                <span>{t('activeProfile')}</span>
              </div>
              {vieSession?.authenticated ? (
                <button
                  onClick={() => onNavigate('accounts')}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold backdrop-blur-md transition-colors ${
                    vieSession.license?.tier === 'paid'
                      ? 'border-bronze/45 bg-black/55 text-bronze-bright hover:bg-bronze/20'
                      : vieSession.license?.tier === 'free'
                        ? 'border-jade/40 bg-black/55 text-[#86EFAC] hover:bg-jade/20'
                        : 'border-white/[0.14] bg-black/45 text-ink-secondary hover:text-ink-primary'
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
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.14] bg-black/45 px-2.5 py-1 text-[10.5px] font-medium text-ink-secondary backdrop-blur-md transition-colors hover:border-white/[0.26] hover:text-ink-primary disabled:opacity-50"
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
              className="text-[31px] font-bold leading-[1.08] tracking-[-0.025em] text-ink-primary drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]"
            >
              {active ? active.name : t('emptyInstances')}
            </motion.h1>

            {active && (
              <motion.div
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15, duration: 0.28, ease }}
                className="mt-3 flex flex-wrap items-center gap-2 text-[12px]"
              >
                <span className="rounded-lg border border-white/[0.14] bg-black/45 px-2.5 py-0.5 font-medium text-ink-primary backdrop-blur-md">
                  {active.mcVersion}
                </span>
                <span className="rounded-lg border border-white/[0.14] bg-white/[0.10] px-2.5 py-0.5 font-medium text-ink-primary backdrop-blur-md">
                  {active.loader === 'fabric' ? 'Fabric' : 'Vanilla'}
                </span>
                <span className="rounded-lg border border-white/[0.12] bg-black/45 px-2.5 py-0.5 font-mono text-[11.5px] text-ink-secondary backdrop-blur-md">
                  {Math.round(active.ramMb / 1024)} GB RAM
                </span>
                {active.playTimeMinutes > 0 && (
                  <span className="pl-1 text-ink-primary/75">
                    {active.playTimeMinutes} {t('playedMinutes')}
                  </span>
                )}
              </motion.div>
            )}
          </div>

          {/* Cohesive Apple Frosted Glass Toolbar (no clashing multi-colored neon borders) */}
          {active && (
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.28, ease }}
              className="mt-7 flex flex-wrap items-center gap-1.5"
            >
              <motion.button
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.965 }}
                disabled={vieBusy}
                onClick={onInstallVieClient}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-bronze/45 bg-black/55 px-3 text-[11.5px] font-semibold text-bronze-bright shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-md transition-colors hover:bg-bronze/20 disabled:opacity-50"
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

              {active.loader === 'fabric' && (
                <motion.button
                  whileHover={{ y: -1.5 }}
                  whileTap={{ scale: 0.965 }}
                  onClick={onInstallFpsPack}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.11] px-2.5 text-[11.5px] font-medium text-ink-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-md transition-colors hover:bg-white/[0.18]"
                >
                  <Blocks className="h-3.5 w-3.5 text-ink-secondary" />
                  <span>{t('installFpsPack')}</span>
                </motion.button>
              )}

              <motion.button
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.965 }}
                onClick={() => onTuneFps(active)}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.12] bg-black/45 px-2.5 text-[11.5px] font-medium text-ink-secondary backdrop-blur-md transition-colors hover:border-white/[0.22] hover:text-ink-primary"
              >
                <Zap className="h-3.5 w-3.5 text-bronze" />
                <span>{t('tuneInGameShort')}</span>
              </motion.button>

              <motion.button
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.965 }}
                onClick={onImportMod}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.12] bg-black/45 px-2.5 text-[11.5px] font-medium text-ink-secondary backdrop-blur-md transition-colors hover:border-white/[0.22] hover:text-ink-primary"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{t('importModJar')}</span>
              </motion.button>

              <motion.button
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.965 }}
                onClick={() => void window.vieLauncher.openInstanceFolder(active.id)}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.12] bg-black/45 px-2.5 text-[11.5px] font-medium text-ink-secondary backdrop-blur-md transition-colors hover:border-white/[0.22] hover:text-ink-primary"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>{t('openFolder')}</span>
              </motion.button>

              <motion.button
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.965 }}
                onClick={() => onEditInstance(active)}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.12] bg-black/45 px-2.5 text-[11.5px] font-medium text-ink-secondary backdrop-blur-md transition-colors hover:border-white/[0.22] hover:text-ink-primary"
              >
                <Settings2 className="h-3.5 w-3.5" />
                <span>{t('editInstance')}</span>
              </motion.button>
            </motion.div>
          )}
        </div>

        {/* Right 32%: Live WebGL 3D Character floating over the Minecraft world */}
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
                width={170}
                height={182}
              />
            </div>
          </div>

          <div className="flex w-full max-w-[268px] items-center justify-between gap-2 rounded-xl border border-white/[0.13] bg-black/50 px-3 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-xl">
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold text-ink-primary">
                {activeAccount ? activeAccount.username : t('guestAccountLabel')}
              </div>
              <div className="text-[10.5px] text-ink-muted">
                {activeAccount ? getAccountTypeLabel(activeAccount.type, t) : t('accountTypeOffline')}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => onNavigate('skins')}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.12] bg-white/[0.08] px-2 text-[11px] font-medium text-ink-primary transition-colors hover:bg-white/[0.16]"
                title={t('changeSkin')}
              >
                <Shirt className="h-3 w-3 text-ink-secondary" />
                <span>{t('changeSkin')}</span>
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => onNavigate('accounts')}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.10] bg-white/[0.05] text-ink-secondary transition-colors hover:bg-white/[0.14] hover:text-ink-primary"
                title={t('switchAlt')}
              >
                <Users className="h-3.5 w-3.5" />
              </motion.button>
            </div>
          </div>
        </motion.div>
      </motion.section>

      {/* Bottom 2-Col Apple Liquid Glass Deck */}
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
          transition={isPopping ? { ...popSpring, delay: 0.055 } : { delay: 0.12, duration: 0.32, ease }}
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
            className="panel flex w-full flex-col justify-between rounded-2xl p-4"
          >
            <div className="relative z-20 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Gauge className="h-4 w-4 text-ink-secondary" />
                  <h2 className="text-[13px] font-semibold text-ink-primary">
                    {t('quickBoostTitle')}
                  </h2>
                </div>
                <button
                  onClick={() => onNavigate('boost')}
                  className="group inline-flex items-center gap-1 text-[11.5px] font-medium text-ink-secondary transition-colors hover:text-ink-primary"
                >
                  <span>{t('quickBoostOpenStudio')}</span>
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                </button>
              </div>

              {/* Clean dark-titanium Vie Client status capsule */}
              <div className="panel-vie-pass flex items-center justify-between gap-2 rounded-xl px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <VieMark size={19} />
                  <span className="truncate text-[12px] font-semibold text-ink-primary">
                    {vieInstalled?.installed
                      ? t('vieStatusReady')
                      : vieSession?.authenticated
                        ? t('vieStatusNotInstalled')
                        : 'Vie Client'}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    onClick={() => onNavigate('vie')}
                    className="rounded-lg border border-white/[0.10] bg-white/[0.05] px-2.5 py-1 text-[10.5px] font-medium text-ink-secondary transition-colors hover:border-white/[0.20] hover:text-ink-primary"
                  >
                    {t('vieShowcaseExploreBtn')}
                  </button>
                  {vieInstalled?.installed ? (
                    <button
                      onClick={() => onNavigate('accounts')}
                      className="rounded-lg border border-white/[0.12] bg-white/[0.08] px-2.5 py-1 text-[10.5px] font-medium text-ink-primary transition-colors hover:border-white/[0.22]"
                    >
                      {t('vieManageBtn')}
                    </button>
                  ) : (
                    <button
                      onClick={onInstallVieClient}
                      disabled={vieBusy}
                      className="rounded-lg border border-bronze/40 bg-bronze-soft px-2.5 py-1 text-[10.5px] font-semibold text-bronze-bright transition-colors hover:bg-bronze/25 disabled:opacity-50"
                    >
                      {vieSession?.authenticated ? t('vieInstallClient') : t('vieLoginDiscord')}
                    </button>
                  )}
                </div>
              </div>

              {/* 4 Apple Control-Center Mode Tiles with shared sliding spring highlight */}
              <div className="grid grid-cols-2 gap-2">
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
                      className={`relative flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors ${
                        selected
                          ? 'border-white/[0.18] text-ink-primary'
                          : 'border-white/[0.06] bg-white/[0.025] text-ink-secondary hover:border-white/[0.12] hover:bg-white/[0.05]'
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="homePresetHighlight"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="pointer-events-none absolute inset-0 rounded-xl bg-white/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                        />
                      )}
                      <Icon
                        className={`relative z-10 h-3.5 w-3.5 shrink-0 ${
                          selected ? 'text-bronze-bright' : 'text-ink-muted'
                        }`}
                      />
                      <div className="relative z-10 min-w-0">
                        <div className="truncate text-[11.5px] font-semibold leading-tight text-ink-primary">
                          {opt.label}
                        </div>
                        <div className="truncate text-[10px] text-ink-muted">
                          {opt.shortDesc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* 2 Quick-Jump Smoked Glass Tiles */}
              <div className="grid grid-cols-2 gap-2">
                <motion.button
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onNavigate('mods')}
                  className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-colors hover:border-white/[0.15] hover:bg-white/[0.06]"
                >
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.07] text-ink-primary">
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
                </motion.button>
                <motion.button
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onNavigate('skins')}
                  className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-colors hover:border-white/[0.15] hover:bg-white/[0.06]"
                >
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.07] text-ink-primary">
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
                </motion.button>
              </div>
            </div>

            {/* Quiet macOS Menu-Bar style live memory & CPU footer (no technical brag badges) */}
            <div className="relative z-20 mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-black/30 px-3 py-2 text-[11px] text-ink-secondary">
              <div className="flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5 text-ink-muted" />
                <span className="font-mono text-ink-primary">
                  CPU {telemetry ? Math.round(telemetry.cpuLoadPct) : '--'}%
                </span>
              </div>
              <span className="font-mono text-ink-secondary">
                {t('homeTelemetryRamFree')}{' '}
                <strong className="font-semibold text-ink-primary">
                  {telemetry
                    ? (telemetry.availRamMb / 1024).toFixed(1)
                    : hw
                      ? (hw.availRamMb / 1024).toFixed(1)
                      : '--'}{' '}
                  GB
                </strong>
              </span>
            </div>
          </InteractiveGlassCard>
        </motion.div>
      </div>
    </div>
  );
}
