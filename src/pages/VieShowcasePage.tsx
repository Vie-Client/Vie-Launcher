import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Film,
  Image as ImageIcon,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { VieClientSession, VieInstalledModInfo } from '@shared/types';
import clipCombat from '../assets/showcase/clip-combat.webm';
import clipKillEffect from '../assets/showcase/clip-killeffect.webm';
import clipAfterimage from '../assets/showcase/clip-afterimage.webm';
import imgCombat from '../assets/showcase/combat-sword.webp';
import imgSpear from '../assets/showcase/visual-spear.webp';
import imgAfterimage from '../assets/showcase/visual-afterimage.webp';
import imgGui from '../assets/showcase/ui-liquid-glass.webp';
import imgHud from '../assets/showcase/ui-hud.webp';
import imgSky from '../assets/showcase/sky-aurora.webp';
import imgProfiles from '../assets/showcase/ui-cloud-profiles.webp';
import { VieMark } from '../components/heritage/VietnameseMotifs';
import { InteractiveGlassCard } from '../components/ui/InteractiveGlass';
import { soundEngine } from '../audio/soundEngine';
import { useI18n } from '../i18n/I18nContext';

interface VieShowcasePageProps {
  vieSession?: VieClientSession;
  vieInstalled?: VieInstalledModInfo;
  vieBusy?: boolean;
  reduceMotion?: boolean;
  onLoginDiscord?: () => void;
  onClaimVieFree?: () => void;
  onInstallVieClient?: () => void;
}

interface ShowcaseItem {
  id: string;
  kind: 'video' | 'image';
  titleKey:
    | 'vieItemCombatTitle'
    | 'vieItemKillTitle'
    | 'vieItemAfterimageTitle'
    | 'vieItemGuiTitle'
    | 'vieItemHudTitle';
  descKey:
    | 'vieItemCombatDesc'
    | 'vieItemKillDesc'
    | 'vieItemAfterimageDesc'
    | 'vieItemGuiDesc'
    | 'vieItemHudDesc';
  src: string;
  poster: string;
}

const ITEMS: ShowcaseItem[] = [
  {
    id: 'combat',
    kind: 'video',
    titleKey: 'vieItemCombatTitle',
    descKey: 'vieItemCombatDesc',
    src: clipCombat,
    poster: imgCombat,
  },
  {
    id: 'killeffect',
    kind: 'video',
    titleKey: 'vieItemKillTitle',
    descKey: 'vieItemKillDesc',
    src: clipKillEffect,
    poster: imgSpear,
  },
  {
    id: 'afterimage',
    kind: 'video',
    titleKey: 'vieItemAfterimageTitle',
    descKey: 'vieItemAfterimageDesc',
    src: clipAfterimage,
    poster: imgAfterimage,
  },
  {
    id: 'gui',
    kind: 'image',
    titleKey: 'vieItemGuiTitle',
    descKey: 'vieItemGuiDesc',
    src: imgGui,
    poster: imgGui,
  },
  {
    id: 'hud',
    kind: 'image',
    titleKey: 'vieItemHudTitle',
    descKey: 'vieItemHudDesc',
    src: imgHud,
    poster: imgHud,
  },
];

export function VieShowcasePage({
  vieSession,
  vieInstalled,
  vieBusy = false,
  reduceMotion = false,
  onLoginDiscord,
  onClaimVieFree,
  onInstallVieClient,
}: VieShowcasePageProps) {
  const { t } = useI18n();
  const [activeIdx, setActiveIdx] = useState(0);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    setVideoFailed(false);
  }, [activeIdx]);

  const active = ITEMS[activeIdx] ?? ITEMS[0];
  const step = (delta: number) => {
    soundEngine.playClick();
    setActiveIdx((i) => (i + delta + ITEMS.length) % ITEMS.length);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-ink-primary">{t('viePageTitle')}</h1>
          <p className="text-[12px] text-ink-secondary">{t('viePageSub')}</p>
        </div>

        <button
          onClick={() => void window.vieLauncher.openExternal('https://vieservices.top')}
          className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/[0.10] bg-white/[0.045] px-3 text-[12px] font-medium text-ink-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-colors hover:border-white/[0.20] hover:bg-white/[0.08]"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>{t('openWebsiteBtn')}</span>
        </button>
      </div>

      {/* Top Cinema Stage + Apple Liquid Glass Selector Rail */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="panel relative overflow-hidden rounded-2xl lg:col-span-8">
          <div className="relative h-full min-h-[360px] w-full overflow-hidden bg-[#07070A]">
            {active.kind === 'video' && !reduceMotion && !videoFailed ? (
              <video
                key={active.id}
                src={active.src}
                poster={active.poster}
                autoPlay
                loop
                muted
                playsInline
                onError={() => setVideoFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <img
                key={active.id}
                src={active.poster}
                alt={t(active.titleKey)}
                className="h-full w-full object-cover"
              />
            )}

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#08080B]/95 via-[#08080B]/55 to-transparent"
            />

            <div className="absolute right-3 top-3 rounded-lg border border-white/15 bg-black/50 px-2.5 py-0.5 font-mono text-[10.5px] font-medium text-ink-primary backdrop-blur-md">
              {activeIdx + 1} / {ITEMS.length}
            </div>

            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-4">
              <div className="min-w-0">
                <h2 className="text-[18px] font-bold tracking-tight text-white">
                  {t(active.titleKey)}
                </h2>
                <p className="mt-0.5 max-w-lg text-[12px] text-ink-secondary">
                  {t(active.descKey)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  onClick={() => step(-1)}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-black/50 text-ink-primary backdrop-blur-md transition-colors hover:bg-white/15"
                  aria-label={t('prevSlideAria')}
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  onClick={() => step(1)}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-black/50 text-ink-primary backdrop-blur-md transition-colors hover:bg-white/15"
                  aria-label={t('nextSlideAria')}
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Selector Rail with Spring Active Highlight */}
        <div className="panel flex flex-col justify-between rounded-2xl p-3 lg:col-span-4">
          <div className="space-y-1.5">
            {ITEMS.map((item, idx) => {
              const selected = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    soundEngine.playClick();
                    setActiveIdx(idx);
                  }}
                  className={`relative flex w-full items-center gap-2.5 rounded-xl border p-1.5 text-left transition-colors ${
                    selected
                      ? 'border-white/[0.18]'
                      : 'border-white/[0.05] bg-black/25 hover:border-white/[0.12] hover:bg-white/[0.04]'
                  }`}
                >
                  {selected && (
                    <motion.span
                      layoutId="vieRailActive"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="pointer-events-none absolute inset-0 rounded-xl bg-white/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                    />
                  )}
                  <div className="relative z-10 h-11 w-[74px] shrink-0 overflow-hidden rounded-lg bg-well">
                    <img
                      src={item.poster}
                      alt={t(item.titleKey)}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="relative z-10 min-w-0 flex-1">
                    <div className="truncate text-[12px] font-semibold text-ink-primary">
                      {t(item.titleKey)}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[10px] text-ink-muted">
                      {item.kind === 'video' ? (
                        <Film className="h-2.5 w-2.5" />
                      ) : (
                        <ImageIcon className="h-2.5 w-2.5" />
                      )}
                      <span>{item.kind === 'video' ? t('mediaKindVideo') : t('mediaKindCapture')}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-3 border-t border-white/[0.06] pt-2.5">
            {!vieSession?.authenticated ? (
              <button
                onClick={onLoginDiscord}
                disabled={vieBusy}
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-bronze/45 bg-bronze-soft px-3 text-[12px] font-semibold text-bronze-bright shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] transition-colors hover:bg-bronze/25 disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{t('vieLoginDiscord')}</span>
              </button>
            ) : !vieSession.license?.hasKey ? (
              <button
                onClick={onClaimVieFree}
                disabled={vieBusy}
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-jade/40 bg-jade-soft px-3 text-[12px] font-semibold text-[#86EFAC] transition-colors hover:bg-jade/25 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                <span>{t('vieClaimFree')}</span>
              </button>
            ) : (
              <button
                onClick={onInstallVieClient}
                disabled={vieBusy}
                className="vie-cta-sheen inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#E63535] to-[#C81E1E] px-3 text-[12px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24)] transition-all hover:from-[#EE3D3D] hover:to-[#D42222] disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                <span>
                  {vieInstalled?.installed ? t('vieUpdateClient') : t('vieInstallClient')}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3 Specular Glass Feature Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {[
          { img: imgCombat, title: t('viePillar1Title'), desc: t('viePillar1Desc') },
          { img: imgSky, title: t('viePillar2Title'), desc: t('viePillar2Desc') },
          { img: imgProfiles, title: t('viePillar3Title'), desc: t('viePillar3Desc') },
        ].map((p) => (
          <InteractiveGlassCard key={p.title} reduceMotion={reduceMotion} className="panel group overflow-hidden rounded-2xl">
            <div className="relative h-24 w-full overflow-hidden border-b border-white/[0.06]">
              <img
                src={p.img}
                alt={p.title}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#15151C]/88 via-transparent to-transparent" />
            </div>
            <div className="relative z-20 p-3.5">
              <div className="text-[13px] font-semibold text-ink-primary">{p.title}</div>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-muted">{p.desc}</p>
            </div>
          </InteractiveGlassCard>
        ))}
      </div>

      {/* Free vs Paid Pass Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <InteractiveGlassCard reduceMotion={reduceMotion} className="panel flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
          <div className="relative z-20 min-w-0">
            <div className="flex items-center gap-2">
              <VieMark size={19} />
              <span className="text-[14px] font-semibold text-ink-primary">{t('viePlanFreeTitle')}</span>
              <span className="rounded-md border border-jade/35 bg-jade-soft px-1.5 py-0.5 text-[9.5px] font-semibold text-[#86EFAC]">
                {t('vieTierFree')}
              </span>
            </div>
            <p className="mt-1 text-[11.5px] text-ink-muted">{t('viePlanFreeDesc')}</p>
          </div>
          <button
            onClick={vieSession?.authenticated ? onClaimVieFree : onLoginDiscord}
            disabled={vieBusy}
            className="relative z-20 inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.08] px-3.5 text-[11.5px] font-semibold text-ink-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] transition-colors hover:bg-white/[0.15] disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-jade" />
            <span>{vieSession?.authenticated ? t('vieClaimFree') : t('vieLoginDiscord')}</span>
          </button>
        </InteractiveGlassCard>

        <InteractiveGlassCard reduceMotion={reduceMotion} className="panel-vie-pass flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
          <div className="relative z-20 min-w-0">
            <div className="flex items-center gap-2">
              <VieMark size={19} />
              <span className="text-[14px] font-semibold text-ink-primary">{t('viePlanPaidTitle')}</span>
              <span className="rounded-md border border-bronze/40 bg-bronze-soft px-1.5 py-0.5 text-[9.5px] font-semibold text-bronze-bright">
                {t('vieTierPaid')}
              </span>
            </div>
            <p className="mt-1 text-[11.5px] text-ink-secondary">{t('viePlanPaidDesc')}</p>
          </div>
          <button
            onClick={() => void window.vieLauncher.openExternal('https://vieservices.top')}
            className="relative z-20 inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-bronze/45 bg-bronze-soft px-3.5 text-[11.5px] font-semibold text-bronze-bright shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] transition-colors hover:bg-bronze/25"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>{t('vieViewPlansBtn')}</span>
          </button>
        </InteractiveGlassCard>
      </div>
    </div>
  );
}
