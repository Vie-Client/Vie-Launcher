import React, { useEffect, useState } from 'react';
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
import imgEsp from '../assets/showcase/esp-showcase.webp';
import imgSky from '../assets/showcase/sky-aurora.webp';
import imgProfiles from '../assets/showcase/ui-cloud-profiles.webp';
import { VieMark } from '../components/heritage/VietnameseMotifs';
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
    | 'vieItemHudTitle'
    | 'vieItemEspTitle';
  descKey:
    | 'vieItemCombatDesc'
    | 'vieItemKillDesc'
    | 'vieItemAfterimageDesc'
    | 'vieItemGuiDesc'
    | 'vieItemHudDesc'
    | 'vieItemEspDesc';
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
  {
    id: 'esp',
    kind: 'image',
    titleKey: 'vieItemEspTitle',
    descKey: 'vieItemEspDesc',
    src: imgEsp,
    poster: imgEsp,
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
  const step = (delta: number) => setActiveIdx((i) => (i + delta + ITEMS.length) % ITEMS.length);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-ink-primary">{t('viePageTitle')}</h1>
          <p className="text-[12px] text-ink-secondary">{t('viePageSub')}</p>
        </div>

        <button
          onClick={() => void window.vieLauncher.openExternal('https://vieservices.top')}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-black/35 px-3 text-[12px] font-medium text-ink-primary transition-colors hover:border-bronze/45 hover:text-bronze-bright"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>{t('openWebsiteBtn')}</span>
        </button>
      </div>

      {/* Top Cinema Stage + Selector Rail */}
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

            <div className="absolute right-3 top-3 rounded-md border border-white/15 bg-black/55 px-2 py-0.5 font-mono text-[10.5px] font-medium text-ink-primary backdrop-blur-md">
              {String(activeIdx + 1).padStart(2, '0')} / {String(ITEMS.length).padStart(2, '0')}
            </div>

            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-4">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 rounded bg-black/55 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-bronze-bright backdrop-blur-sm">
                  {active.kind === 'video' ? (
                    <Film className="h-3 w-3" />
                  ) : (
                    <ImageIcon className="h-3 w-3" />
                  )}
                  <span>{active.kind === 'video' ? 'Clip' : 'Screenshot'}</span>
                </div>
                <h2 className="mt-1.5 text-[18px] font-bold tracking-tight text-white">
                  {t(active.titleKey)}
                </h2>
                <p className="mt-0.5 max-w-lg text-[12px] text-ink-secondary">
                  {t(active.descKey)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  onClick={() => step(-1)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-black/50 text-ink-primary backdrop-blur-md transition-colors hover:bg-white/15"
                  aria-label="Previous"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  onClick={() => step(1)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-black/50 text-ink-primary backdrop-blur-md transition-colors hover:bg-white/15"
                  aria-label="Next"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Selector Rail */}
        <div className="panel flex flex-col justify-between rounded-2xl p-3 lg:col-span-4">
          <div className="space-y-1.5">
            {ITEMS.map((item, idx) => {
              const selected = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveIdx(idx)}
                  className={`flex w-full items-center gap-2.5 rounded-lg border p-1.5 text-left transition-colors ${
                    selected
                      ? 'border-bronze/55 bg-[#201A14]/90'
                      : 'border-white/[0.05] bg-black/30 hover:border-white/[0.14] hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="relative h-11 w-[74px] shrink-0 overflow-hidden rounded-md bg-well">
                    <img
                      src={item.poster}
                      alt={t(item.titleKey)}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`truncate text-[12px] font-semibold ${
                        selected ? 'text-bronze-bright' : 'text-ink-primary'
                      }`}
                    >
                      {t(item.titleKey)}
                    </div>
                    <div className="flex items-center gap-1 text-[10px] text-ink-muted">
                      {item.kind === 'video' ? (
                        <Film className="h-2.5 w-2.5" />
                      ) : (
                        <ImageIcon className="h-2.5 w-2.5" />
                      )}
                      <span>{item.kind === 'video' ? 'In-game clip' : 'Capture'}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-3 pt-2 border-t border-white/[0.06]">
            {!vieSession?.authenticated ? (
              <button
                onClick={onLoginDiscord}
                disabled={vieBusy}
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-bronze/50 bg-bronze-soft px-3 text-[12px] font-semibold text-bronze-bright transition-colors hover:bg-bronze/25 disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{t('vieLoginDiscord')}</span>
              </button>
            ) : !vieSession.license?.hasKey ? (
              <button
                onClick={onClaimVieFree}
                disabled={vieBusy}
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-jade/45 bg-jade-soft px-3 text-[12px] font-semibold text-[#6EE7B7] transition-colors hover:bg-jade/25 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                <span>{t('vieClaimFree')}</span>
              </button>
            ) : (
              <button
                onClick={onInstallVieClient}
                disabled={vieBusy}
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-crimson px-3 text-[12px] font-semibold text-white transition-colors hover:bg-crimson-hover disabled:opacity-50"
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

      {/* 3-Column Feature Pillars */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {[
          { img: imgCombat, title: t('viePillar1Title'), desc: t('viePillar1Desc') },
          { img: imgSky, title: t('viePillar2Title'), desc: t('viePillar2Desc') },
          { img: imgProfiles, title: t('viePillar3Title'), desc: t('viePillar3Desc') },
        ].map((p) => (
          <div key={p.title} className="panel group overflow-hidden rounded-xl">
            <div className="relative h-24 w-full overflow-hidden border-b border-white/[0.06]">
              <img
                src={p.img}
                alt={p.title}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#14141A]/85 via-transparent to-transparent" />
            </div>
            <div className="p-3.5">
              <div className="text-[13px] font-semibold text-ink-primary">{p.title}</div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-ink-muted">{p.desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Free vs Paid Comparison */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="panel flex flex-col justify-between gap-3 rounded-xl p-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <VieMark size={20} />
              <span className="text-[14px] font-semibold text-ink-primary">{t('viePlanFreeTitle')}</span>
              <span className="rounded border border-jade/35 bg-jade-soft px-1.5 py-0.5 text-[9.5px] font-semibold text-[#6EE7B7]">
                {t('vieTierFree')}
              </span>
            </div>
            <p className="mt-1 text-[11.5px] text-ink-muted">{t('viePlanFreeDesc')}</p>
          </div>
          <button
            onClick={vieSession?.authenticated ? onClaimVieFree : onLoginDiscord}
            disabled={vieBusy}
            className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-jade/40 bg-jade-soft px-3.5 text-[11.5px] font-semibold text-[#6EE7B7] transition-colors hover:bg-jade/25 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{vieSession?.authenticated ? t('vieClaimFree') : t('vieLoginDiscord')}</span>
          </button>
        </div>

        <div className="panel-vie-pass flex flex-col justify-between gap-3 rounded-xl p-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <VieMark size={20} />
              <span className="text-[14px] font-semibold text-ink-primary">{t('viePlanPaidTitle')}</span>
              <span className="rounded border border-bronze/40 bg-bronze-soft px-1.5 py-0.5 text-[9.5px] font-semibold text-bronze-bright">
                {t('vieTierPaid')}
              </span>
            </div>
            <p className="mt-1 text-[11.5px] text-ink-secondary">{t('viePlanPaidDesc')}</p>
          </div>
          <button
            onClick={() => void window.vieLauncher.openExternal('https://vieservices.top')}
            className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-bronze/45 bg-bronze-soft px-3.5 text-[11.5px] font-semibold text-bronze-bright transition-colors hover:bg-bronze/25"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>{t('vieViewPlansBtn')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
