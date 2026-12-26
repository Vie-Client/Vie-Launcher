import React from 'react';
import { motion } from 'framer-motion';
import type { LaunchProgress } from '@shared/types';
import vieDragonLogo from '../../assets/vie-logo.png';
import { useI18n } from '../../i18n/I18nContext';

interface LaunchLoadingOverlayProps {
  instanceName: string;
  progress: LaunchProgress;
  reduceMotion: boolean;
  onMinimize: () => void;
  onCancel: () => void;
}

export function LaunchLoadingOverlay({
  instanceName,
  progress,
  reduceMotion,
  onMinimize,
  onCancel,
}: LaunchLoadingOverlayProps) {
  const { t } = useI18n();

  const stageLabel = (() => {
    switch (progress.stage) {
      case 'auth':
        return t('launchStageAccount');
      case 'java':
        return t('launchStageRuntime');
      case 'manifest':
      case 'libraries':
      case 'assets':
        return t('launchStageSync');
      case 'natives':
      case 'launching':
      default:
        return t('launchStageStart');
    }
  })();

  const percent = Math.max(0, Math.min(100, Math.round(progress.percent)));

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduceMotion ? undefined : { opacity: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="absolute inset-0 z-40 flex flex-col items-center justify-center px-6 backdrop-blur-md"
      style={{
        background:
          'radial-gradient(circle at 50% 42%, rgba(96,16,18,0.42) 0%, rgba(22,6,8,0.86) 44%, rgba(8,5,7,0.96) 100%)',
      }}
      role="status"
      aria-live="polite"
    >
      <img
        src={vieDragonLogo}
        alt="Vie Client"
        className={`h-32 w-32 object-contain drop-shadow-[0_14px_32px_rgba(220,38,38,0.28)] ${
          reduceMotion ? '' : 'vie-dragon-breathe'
        }`}
      />

      <div className="mt-5 text-center">
        <h2 className="text-[18px] font-bold tracking-tight text-ink-primary">{instanceName}</h2>
        <p className="mt-1 text-[12px] text-ink-secondary">{stageLabel}</p>
      </div>

      <div className="mt-5 w-72 max-w-full">
        <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/10">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${percent}%` }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            className="vie-progress-shimmer h-full rounded-full"
          />
        </div>
        <div className="mt-1.5 text-right font-mono text-[11px] text-bronze">{percent}%</div>
      </div>

      <div className="mt-6 flex items-center gap-2.5">
        <button
          onClick={onMinimize}
          className="h-8 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3.5 text-[12px] font-medium text-ink-secondary transition-colors hover:border-white/[0.22] hover:text-ink-primary"
        >
          {t('launchHideBg')}
        </button>
        <button
          onClick={onCancel}
          className="h-8 rounded-lg border border-white/[0.10] bg-transparent px-3.5 text-[12px] font-medium text-ink-muted transition-colors hover:border-crimson/40 hover:bg-crimson-soft/60 hover:text-[#FCA5A5]"
        >
          {t('cancelBtn')}
        </button>
      </div>
    </motion.div>
  );
}
