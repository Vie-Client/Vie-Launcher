import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, ChevronDown, Copy, Flame, MemoryStick, RotateCcw, Sparkles, Zap } from 'lucide-react';
import type {
  BoostPreset,
  BoostSettings,
  FpsTuneReport,
  HardwareInfo,
  LauncherSettings,
  LiveTelemetry,
} from '@shared/types';
import { soundEngine } from '../audio/soundEngine';
import { LotusSpinner } from '../components/heritage/VietnameseMotifs';
import { InteractiveGlassCard, MagneticButton, PerformanceDial } from '../components/ui/InteractiveGlass';
import { Switch } from '../components/ui/Switch';
import { useI18n } from '../i18n/I18nContext';

interface BoostPageProps {
  hw: HardwareInfo | null;
  settings: LauncherSettings | null;
  selectedInstanceId: string;
  reduceMotion?: boolean;
  onUpdateBoost: (patch: Partial<BoostSettings>) => Promise<void>;
  onAutoOptimize: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

const TARGET_FPS_MODS = 15;

function calcBoostScore(
  hw: HardwareInfo | null,
  boost: BoostSettings | undefined,
  tune: FpsTuneReport | null,
  modCount: number,
): number {
  if (!boost) return 0;
  let score = 0;
  if (boost.preset === 'turbo') score += 25;
  else if (boost.preset === 'competitive') score += 22;
  else if (boost.preset === 'balanced') score += 16;
  else score += 14;
  if (boost.highPriority) score += 6;
  if (boost.pinPCores) score += 6;
  if (boost.timerResolution1ms) score += 6;
  if (boost.gpuHighPerf) score += 5;
  if (boost.disableFullscreenOpt) score += 4;
  if (boost.highPerfPowerPlan) score += 3;
  if (boost.lwjglNoChecks) score += 4;
  if (boost.autoTuneOnLaunch !== false) score += 5;
  if (boost.gpuDriverEnv !== false) score += 3;
  if (hw?.nativeActive) score += 3;
  const tunedCount = tune?.configsTuned?.length ?? (tune?.optionsTuned ? 2 : 0);
  score += Math.min(18, tunedCount * 3);
  score += Math.min(12, Math.round((Math.min(modCount, TARGET_FPS_MODS) / TARGET_FPS_MODS) * 12));
  return Math.max(0, Math.min(100, score));
}

export function BoostPage({
  hw,
  settings,
  selectedInstanceId,
  reduceMotion = false,
  onUpdateBoost,
  onAutoOptimize,
  onNotify,
}: BoostPageProps) {
  const { t } = useI18n();
  const [jvmFlags, setJvmFlags] = useState<string[]>([]);
  const [tuneState, setTuneState] = useState<FpsTuneReport | null>(null);
  const [modCount, setModCount] = useState(0);
  const [telemetry, setTelemetry] = useState<LiveTelemetry | null>(null);
  const [cpuHistory, setCpuHistory] = useState<number[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [fullStackBusy, setFullStackBusy] = useState(false);

  useEffect(() => {
    void window.vieLauncher.previewJvmArgs(selectedInstanceId).then(setJvmFlags);
    if (selectedInstanceId) {
      void window.vieLauncher.inspectInGameFps(selectedInstanceId).then(setTuneState);
      void window.vieLauncher.listInstalledMods(selectedInstanceId).then((m) => setModCount(m.length));
    }
  }, [settings?.boost, selectedInstanceId]);

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const snap = await window.vieLauncher.sampleTelemetry();
        if (!alive) return;
        setTelemetry(snap);
        setCpuHistory((prev) => [...prev.slice(-19), Math.round(snap.cpuLoadPct)]);
      } catch {
        // non-fatal
      }
    };
    void poll();
    const id = window.setInterval(() => void poll(), 2200);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  const boost = settings?.boost;
  const maxRam = Math.max(4096, Math.min(16384, Math.floor(((hw?.totalRamMb ?? 16384) - 2048) / 512) * 512));
  const boostScore = calcBoostScore(hw, boost, tuneState, modCount);

  const toggles: Array<{
    key: keyof Pick<
      BoostSettings,
      | 'highPriority'
      | 'pinPCores'
      | 'timerResolution1ms'
      | 'gpuHighPerf'
      | 'disableFullscreenOpt'
      | 'highPerfPowerPlan'
      | 'lwjglNoChecks'
      | 'autoTuneOnLaunch'
      | 'gpuDriverEnv'
      | 'hideToTrayOnLaunch'
    >;
    title: string;
    desc: string;
    defaultTrue?: boolean;
  }> = [
    { key: 'highPriority', title: t('highPriorityTitle'), desc: t('highPriorityDesc') },
    { key: 'pinPCores', title: t('pCoreTitle'), desc: t('pCoreDesc') },
    { key: 'timerResolution1ms', title: t('timer1msTitle'), desc: t('timer1msDesc') },
    { key: 'gpuHighPerf', title: t('gpuHighPerfTitle'), desc: t('gpuHighPerfDesc') },
    { key: 'disableFullscreenOpt', title: t('boostDisableFsoTitle'), desc: t('boostDisableFsoDesc') },
    { key: 'highPerfPowerPlan', title: t('boostPowerPlanTitle'), desc: t('boostPowerPlanDesc') },
    { key: 'lwjglNoChecks', title: t('boostLwjglTitle'), desc: t('boostLwjglDesc') },
    { key: 'autoTuneOnLaunch', title: t('boostAutoTuneTitle'), desc: t('boostAutoTuneDesc'), defaultTrue: true },
    { key: 'gpuDriverEnv', title: t('boostDriverEnvTitle'), desc: t('boostDriverEnvDesc'), defaultTrue: true },
    { key: 'hideToTrayOnLaunch', title: t('hideTrayTitle'), desc: t('hideTrayDesc') },
  ];

  const handleTune = async (restore: boolean) => {
    if (!selectedInstanceId) return;
    const res = await window.vieLauncher.tuneInGameFps(
      selectedInstanceId,
      boost?.preset ?? 'competitive',
      restore,
    );
    setTuneState(res);
    if (restore) {
      onNotify(res.restored ? t('toastConfigRestored') : t('toastNoBackup'));
    } else if (res.ok) {
      const count = res.configsTuned?.length ?? res.appliedKeys.length;
      onNotify(t('toastFpsFilesTuned', { count }));
    } else {
      onNotify(t('toastTuneInGameFailed'), true);
    }
  };

  const handleFullStackBoost = async () => {
    if (!selectedInstanceId) return;
    setFullStackBusy(true);
    try {
      const targetPreset: BoostPreset = boost?.preset ?? 'turbo';
      const res = await window.vieLauncher.applyFullStackBoost(selectedInstanceId, targetPreset);
      setTuneState(res.tuneReport);
      await onUpdateBoost({
        preset: targetPreset,
        highPriority: true,
        timerResolution1ms: true,
        gpuHighPerf: true,
        disableFullscreenOpt: true,
        lwjglNoChecks: true,
        autoTuneOnLaunch: true,
        gpuDriverEnv: true,
      });
      setModCount((await window.vieLauncher.listInstalledMods(selectedInstanceId)).length);
      onNotify(
        t('toastFullStackSynced', {
          mods: res.modsInstalled.length,
          configs: res.tuneReport.configsTuned?.length ?? 0,
        }),
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('toastFullStackFailed'), true);
    } finally {
      setFullStackBusy(false);
    }
  };

  const tunedFiles = tuneState?.configsTuned ?? [];

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-ink-primary">{t('boostTitle')}</h1>
          <p className="text-[12px] text-ink-secondary">{t('boostSub')}</p>
        </div>
        <div className="flex items-center gap-2">
          <MagneticButton
            reduceMotion={reduceMotion}
            onClick={() =>
              void window.vieLauncher.trimLauncherMemory().then(() => onNotify(t('toastRamTrimmed')))
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/[0.10] bg-white/[0.045] px-3 text-xs font-medium text-ink-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.07)] transition-colors hover:border-white/[0.18] hover:bg-white/[0.08]"
          >
            <MemoryStick className="h-3.5 w-3.5 text-ink-secondary" />
            <span>{t('trimRamNow')}</span>
          </MagneticButton>
          <MagneticButton
            reduceMotion={reduceMotion}
            soundType="boost"
            onClick={() => void onAutoOptimize()}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.08] px-3.5 text-xs font-semibold text-ink-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] transition-colors hover:bg-white/[0.14]"
          >
            <Sparkles className="h-3.5 w-3.5 text-bronze-bright" />
            <span>{t('autoOptimize')}</span>
          </MagneticButton>
        </div>
      </div>

      {/* Apple Instruments Dial + One-Click FPS & Library Sync Hero */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        <InteractiveGlassCard reduceMotion={reduceMotion} className="panel rounded-2xl p-4 lg:col-span-7">
          <PerformanceDial
            score={boostScore}
            telemetry={telemetry}
            history={cpuHistory}
            labelScore={t('boostScoreLabel')}
            labelCpu={t('boostCpuLabel')}
            labelRam={t('boostRamLabel')}
            labelTimer={t('boostTimerLabel')}
          />
        </InteractiveGlassCard>

        <InteractiveGlassCard
          reduceMotion={reduceMotion}
          className="panel-vie-pass flex flex-col justify-between rounded-2xl p-4 lg:col-span-5"
        >
          <div className="relative z-20">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-ink-primary">
                {t('fpsSetupCardTitle')}
              </span>
              <span className="truncate font-mono text-[10.5px] text-ink-secondary">
                {hw?.gpuName ?? '--'}
              </span>
            </div>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-secondary">
              {t('boostFullStackSub')}
            </p>
          </div>
          <MagneticButton
            reduceMotion={reduceMotion}
            soundType="boost"
            disabled={fullStackBusy || !selectedInstanceId}
            onClick={() => void handleFullStackBoost()}
            className="vie-cta-sheen relative z-20 mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#E63535] to-[#C81E1E] text-[12.5px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.26),0_8px_18px_-8px_rgba(220,38,38,0.45)] transition-all hover:from-[#EE3D3D] hover:to-[#D42222] disabled:opacity-60"
          >
            {fullStackBusy ? <LotusSpinner size={15} /> : <Flame className="h-4 w-4" />}
            <span>{fullStackBusy ? t('boostFullStackRunning') : t('boostFullStackBtn')}</span>
          </MagneticButton>
        </InteractiveGlassCard>
      </div>

      {/* 2-column Apple System Settings workspace */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        {/* Left: 4 Presets + RAM Slider + In-Game Graphics Config */}
        <div className="space-y-3.5 lg:col-span-5">
          <div className="panel divide-y divide-white/[0.06] overflow-hidden rounded-2xl">
            <div className="px-4 py-2 text-[11px] font-medium text-ink-muted">{t('boostPresetSection')}</div>
            {(
              [
                { id: 'turbo', title: t('turboMode'), desc: t('boostTurboDesc') },
                { id: 'competitive', title: t('competitiveMode'), desc: t('boostCompetitiveDesc') },
                { id: 'balanced', title: t('balancedMode'), desc: t('boostBalancedDesc') },
                { id: 'low_end', title: t('lowEndMode'), desc: t('boostLowEndDesc') },
              ] as Array<{ id: BoostPreset; title: string; desc: string }>
            ).map((p) => {
              const active = boost?.preset === p.id;
              return (
                <button
                  key={p.id}
                  onMouseEnter={() => soundEngine.playHover()}
                  onClick={() => {
                    soundEngine.playClick();
                    void onUpdateBoost({ preset: p.id });
                  }}
                  className={`surface-row flex w-full items-center gap-3 px-4 py-2.5 text-left ${
                    active ? 'bg-white/[0.055]' : ''
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                      active ? 'border-bronze-bright bg-bronze' : 'border-white/[0.22]'
                    }`}
                  >
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-base" />}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium text-ink-primary">{p.title}</div>
                    <div className="text-[11px] text-ink-muted">{p.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="panel rounded-2xl px-4 py-3.5">
            <div className="mb-2 flex items-center justify-between text-[12px]">
              <span className="font-medium text-ink-primary">{t('ramAllocation')}</span>
              <span className="font-mono font-semibold text-ink-primary">{boost?.ramMb ?? 4096} MB</span>
            </div>
            <input
              type="range"
              min={2048}
              max={maxRam}
              step={512}
              value={Math.min(boost?.ramMb ?? 4096, maxRam)}
              onChange={(e) => {
                const v = Number(e.target.value);
                soundEngine.playSliderTick((v - 2048) / Math.max(512, maxRam - 2048));
                void onUpdateBoost({ ramMb: v });
              }}
              className="vie-slider w-full"
            />
            <div className="mt-1 flex justify-between font-mono text-[10px] text-ink-muted">
              <span>2 GB</span>
              <span>{Math.round(maxRam / 1024)} GB</span>
            </div>
          </div>

          <div className="panel rounded-2xl px-4 py-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold text-ink-primary">
                  {t('boostInGameRustTitle')}
                </div>
                <p className="mt-0.5 text-[11px] text-ink-muted">{t('boostInGameRustDesc')}</p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                {tuneState?.hasBackup && (
                  <button
                    onClick={() => {
                      soundEngine.playClick();
                      void handleTune(true);
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-xl border border-white/[0.10] bg-white/[0.04] px-2.5 text-[11px] font-medium text-ink-secondary hover:text-ink-primary"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{t('boostRestoreBtn')}</span>
                  </button>
                )}
                <MagneticButton
                  reduceMotion={reduceMotion}
                  soundType="boost"
                  onClick={() => void handleTune(false)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.09] px-3 text-[11px] font-semibold text-ink-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] transition-colors hover:bg-white/[0.15]"
                >
                  <Zap className="h-3 w-3 text-bronze-bright" />
                  <span>{t('boostApplyBtn')}</span>
                </MagneticButton>
              </div>
            </div>
            {tunedFiles.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {tunedFiles.map((f) => (
                  <span
                    key={f}
                    className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.05] px-2 py-0.5 font-mono text-[10px] text-ink-secondary"
                  >
                    <CheckCircle2 className="h-2.5 w-2.5 text-jade" />
                    {f}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Apple System Settings grouped switch list */}
        <div className="panel divide-y divide-white/[0.06] overflow-hidden rounded-2xl lg:col-span-7">
          <div className="px-4 py-2 text-[11px] font-medium text-ink-muted">
            {t('boostSysGroupTitle')}
          </div>
          {toggles.map(({ key, title, desc, defaultTrue }) => (
            <div key={key} className="flex items-center justify-between gap-4 px-4 py-2.5">
              <div className="min-w-0">
                <div className="text-[12.5px] font-medium text-ink-primary">{title}</div>
                <div className="text-[11px] text-ink-muted">{desc}</div>
              </div>
              <Switch
                checked={defaultTrue ? boost?.[key] !== false : Boolean(boost?.[key])}
                label={title}
                onChange={(next) => void onUpdateBoost({ [key]: next })}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Animated collapsible JVM flags */}
      <div className="panel overflow-hidden rounded-2xl">
        <button
          onClick={() => {
            soundEngine.playClick();
            setShowAdvanced((v) => !v);
          }}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[12px] font-medium text-ink-secondary transition-colors hover:bg-white/[0.04] hover:text-ink-primary"
        >
          <span>{showAdvanced ? t('hideJvmFlagsToggle') : t('showJvmFlagsToggle')}</span>
          <ChevronDown
            className={`h-4 w-4 text-ink-muted transition-transform duration-200 ${
              showAdvanced ? 'rotate-180' : ''
            }`}
          />
        </button>
        <AnimatePresence initial={false}>
          {showAdvanced && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden border-t border-white/[0.06]"
            >
              <div className="px-4 py-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-ink-primary">{t('jvmPreviewTitle')}</span>
                  <button
                    onClick={() => {
                      soundEngine.playClick();
                      void navigator.clipboard.writeText(jvmFlags.join(' '));
                      onNotify(t('toastJvmCopied'));
                    }}
                    className="inline-flex h-6 items-center gap-1 rounded-md border border-white/[0.10] bg-white/[0.05] px-2 text-[11px] text-ink-secondary hover:text-ink-primary"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{t('copyBtn')}</span>
                  </button>
                </div>
                <div className="panel-inset max-h-20 overflow-auto rounded-xl px-2.5 py-2 font-mono text-[10.5px] leading-relaxed text-ink-secondary">
                  {jvmFlags.join(' ')}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
