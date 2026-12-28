import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronUp, Gauge, Play, Plus, Square } from 'lucide-react';
import type { InstanceConfig, LaunchProgress, LauncherSettings } from '@shared/types';
import { VieMark, LotusSpinner } from '../heritage/VietnameseMotifs';
import { MagneticButton } from '../ui/InteractiveGlass';
import { soundEngine } from '../../audio/soundEngine';
import { useI18n } from '../../i18n/I18nContext';

interface LaunchDockProps {
  instances: InstanceConfig[];
  selectedInstanceId: string;
  onSelectInstance: (id: string) => void;
  onOpenCreateInstance: () => void;
  onOpenBoost: () => void;
  settings: LauncherSettings | null;
  launchProgress: LaunchProgress | null;
  runningInstanceId: string | null;
  onPlay: () => void;
  onStop: () => void;
}

export function LaunchDock({
  instances,
  selectedInstanceId,
  onSelectInstance,
  onOpenCreateInstance,
  onOpenBoost,
  settings,
  launchProgress,
  runningInstanceId,
  onPlay,
  onStop,
}: LaunchDockProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const popRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handle = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, []);

  const active = instances.find((i) => i.id === selectedInstanceId) ?? instances[0];
  const isBusy =
    launchProgress !== null &&
    ['auth', 'java', 'manifest', 'libraries', 'assets', 'natives', 'launching'].includes(
      launchProgress.stage,
    );
  const isRunning = runningInstanceId !== null;
  const preset = active?.boostPreset ?? settings?.boost.preset ?? 'competitive';
  const presetLabel =
    preset === 'turbo'
      ? t('turboMode')
      : preset === 'competitive'
        ? t('competitiveMode')
        : preset === 'balanced'
          ? t('balancedMode')
          : t('lowEndMode');

  return (
    <footer className="relative z-30 flex h-[64px] shrink-0 items-center justify-between gap-4 border-t border-white/[0.07] bg-[#0B0B10]/82 px-5 backdrop-blur-2xl">
      {isBusy && (
        <div className="vie-progress-shimmer pointer-events-none absolute inset-x-0 top-0 h-[2px]" />
      )}

      {/* Left: Smoked-glass Instance Switcher */}
      <div ref={popRef} className="relative min-w-0">
        <motion.button
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.985 }}
          onClick={() => {
            soundEngine.playClick();
            setOpen((v) => !v);
          }}
          className="flex h-11 items-center gap-3 rounded-xl border border-white/[0.09] bg-white/[0.045] px-2.5 pr-3 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.07)] transition-colors hover:border-white/[0.16] hover:bg-white/[0.07]"
        >
          <VieMark size={25} />
          <div className="min-w-0 max-w-[200px]">
            <div className="truncate text-[13px] font-semibold text-ink-primary">
              {active ? active.name : t('emptyInstances')}
            </div>
            <div className="truncate text-[11px] text-ink-secondary">
              {active
                ? `${active.mcVersion} · ${active.loader === 'fabric' ? 'Fabric' : 'Vanilla'} · ${Math.round(active.ramMb / 1024)} GB`
                : t('createInstance')}
            </div>
          </div>
          <ChevronUp className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
        </motion.button>

        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 5, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 440, damping: 32 }}
              className="panel absolute left-0 z-50 mb-2 w-72 rounded-2xl p-1.5"
              style={{ bottom: '50px' }}
            >
              <div className="px-2.5 py-1.5 text-[11px] font-medium text-ink-muted">
                {t('instancesTitle')}
              </div>
              <div className="max-h-56 space-y-0.5 overflow-y-auto">
                {instances.map((inst) => (
                  <button
                    key={inst.id}
                    onClick={() => {
                      onSelectInstance(inst.id);
                      setOpen(false);
                    }}
                    className="surface-row flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left"
                  >
                    <VieMark size={21} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-semibold text-ink-primary">
                        {inst.name}
                      </div>
                      <div className="text-[11px] text-ink-muted">
                        {inst.mcVersion} · {inst.loader === 'fabric' ? 'Fabric' : 'Vanilla'} ·{' '}
                        {Math.round(inst.ramMb / 1024)} GB
                      </div>
                    </div>
                    {inst.id === active?.id && <Check className="h-3.5 w-3.5 shrink-0 text-bronze-bright" />}
                  </button>
                ))}
              </div>
              <div className="my-1 h-px bg-white/[0.06]" />
              <button
                onClick={() => {
                  setOpen(false);
                  onOpenCreateInstance();
                }}
                className="surface-row flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-bronze-bright"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('createInstance')}</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Center: Live Progress OR Subtle Mode Capsule */}
      <div className="hidden min-w-0 flex-1 items-center justify-center px-4 md:flex">
        {isBusy && launchProgress ? (
          <div className="w-full max-w-md">
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="truncate text-ink-primary">{launchProgress.message}</span>
              <span className="ml-3 shrink-0 font-mono text-ink-secondary">{launchProgress.percent}%</span>
            </div>
            <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/[0.10]">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${launchProgress.percent}%` }}
                transition={{ ease: 'easeOut', duration: 0.25 }}
                className="vie-progress-shimmer h-full rounded-full"
              />
            </div>
          </div>
        ) : launchProgress?.stage === 'error' ? (
          <div className="truncate text-xs text-[#F87171]">{launchProgress.message}</div>
        ) : (
          <button
            onClick={() => {
              soundEngine.playClick();
              onOpenBoost();
            }}
            className="flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.03] px-3.5 py-1.5 text-xs text-ink-secondary shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-colors hover:border-white/[0.14] hover:bg-white/[0.06] hover:text-ink-primary"
          >
            <Gauge className="h-3.5 w-3.5 text-jade" />
            <span>{presetLabel}</span>
          </button>
        )}
      </div>

      {/* Right: Glossy tactile Play / Stop CTA (Apple top bevel + soft depth, zero harsh neon) */}
      <div className="shrink-0">
        {isRunning ? (
          <motion.button
            whileHover={{ scale: 1.015 }}
            whileTap={{ scale: 0.965 }}
            onClick={() => {
              soundEngine.playClick();
              onStop();
            }}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-crimson/45 bg-crimson-soft px-6 text-[13px] font-semibold text-[#FCA5A5] shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] transition-colors hover:bg-crimson hover:text-white"
          >
            <span className="vie-status-ping h-2 w-2 rounded-full bg-jade text-jade" />
            <Square className="h-3.5 w-3.5 fill-current" />
            <span>{t('stopGame')}</span>
          </motion.button>
        ) : (
          <MagneticButton
            soundType="launch"
            reduceMotion={Boolean(settings?.reduceMotion)}
            onClick={onPlay}
            disabled={isBusy}
            className="vie-cta-sheen inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-b from-[#E63535] to-[#C81E1E] px-7 text-[13px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_8px_18px_-8px_rgba(220,38,38,0.45)] transition-all hover:from-[#EE3D3D] hover:to-[#D42222] disabled:opacity-60"
          >
            {isBusy ? (
              <LotusSpinner size={15} className="text-white" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            <span>
              {isBusy ? `${t('launching')} ${launchProgress?.percent ?? 0}%` : t('playNow')}
            </span>
          </MagneticButton>
        )}
      </div>
    </footer>
  );
}
