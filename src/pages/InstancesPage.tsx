import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Copy, FolderOpen, Gauge, Layers, Monitor, Play, Plus, Search, Settings2, Trash2, Zap } from 'lucide-react';
import type { HardwareInfo, InstanceConfig, LoaderType } from '@shared/types';
import sceneSunset from '../assets/mc-scene-sunset.jpg';
import sceneNight from '../assets/mc-scene-night.jpg';
import sceneCherry from '../assets/mc-scene-cherry.jpg';
import sceneDawn from '../assets/mc-scene-dawn.jpg';
import { VieMark } from '../components/heritage/VietnameseMotifs';
import { InteractiveGlassCard, MagneticButton } from '../components/ui/InteractiveGlass';
import { soundEngine } from '../audio/soundEngine';
import { useI18n } from '../i18n/I18nContext';

const VARIANT_SCENE: Record<InstanceConfig['iconVariant'], string> = {
  dragon: sceneSunset,
  lotus: sceneCherry,
  drum: sceneNight,
  jade: sceneDawn,
};

interface InstancesPageProps {
  instances: InstanceConfig[];
  selectedInstanceId: string;
  hw?: HardwareInfo | null;
  reduceMotion?: boolean;
  onSelect: (id: string) => void;
  onQuickCreateTemplate?: (tpl: 'pvp' | 'shader' | 'vanilla') => void;
  onLaunch: (id: string) => void;
  onOpenCreate: () => void;
  onEdit: (inst: InstanceConfig) => void;
  onTuneFps: (inst: InstanceConfig) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

export function InstancesPage({
  instances,
  selectedInstanceId,
  hw,
  reduceMotion = false,
  onSelect,
  onQuickCreateTemplate,
  onLaunch,
  onOpenCreate,
  onEdit,
  onTuneFps,
  onDuplicate,
  onDelete,
}: InstancesPageProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [loaderFilter, setLoaderFilter] = useState<'all' | LoaderType>('all');

  const filtered = instances.filter((inst) => {
    if (loaderFilter !== 'all' && inst.loader !== loaderFilter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return inst.name.toLowerCase().includes(q) || inst.mcVersion.toLowerCase().includes(q);
    }
    return true;
  });

  const activeInst = instances.find((i) => i.id === selectedInstanceId) ?? filtered[0] ?? instances[0] ?? null;
  const totalRamMb = hw?.totalRamMb && hw.totalRamMb > 0 ? hw.totalRamMb : 16384;
  const ramPct = activeInst ? Math.min(100, Math.round((activeInst.ramMb / totalRamMb) * 100)) : 0;
  const activePresetLabel =
    activeInst?.boostPreset === 'turbo'
      ? t('turboMode')
      : activeInst?.boostPreset === 'competitive'
        ? t('competitiveMode')
        : activeInst?.boostPreset === 'balanced'
          ? t('balancedMode')
          : t('lowEndMode');

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-ink-primary">{t('instancesTitle')}</h1>
          <p className="text-[12px] text-ink-secondary">{t('instancesSub')}</p>
        </div>
        <MagneticButton
          reduceMotion={reduceMotion}
          onClick={onOpenCreate}
          className="vie-cta-sheen inline-flex h-8 items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#E63535] to-[#C81E1E] px-3.5 text-[12px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24)] transition-all hover:from-[#EE3D3D] hover:to-[#D42222]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t('createInstance')}</span>
        </MagneticButton>
      </div>

      {/* Filter toolbar with Apple sliding segmented pill */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('filterInstancesPlaceholder')}
            className="h-8 w-full rounded-xl border border-white/[0.08] bg-black/35 pl-8 pr-3 text-xs text-ink-primary placeholder-ink-muted backdrop-blur-md focus:border-white/[0.24] focus:outline-none"
          />
        </div>
        <div className="flex rounded-xl border border-white/[0.08] bg-black/35 p-0.5 backdrop-blur-md">
          {(['all', 'fabric', 'vanilla'] as const).map((f) => {
            const active = loaderFilter === f;
            return (
              <button
                key={f}
                onClick={() => {
                  soundEngine.playClick();
                  setLoaderFilter(f);
                }}
                className={`relative rounded-lg px-3 py-1 text-[11px] font-medium capitalize transition-colors ${
                  active ? 'text-ink-primary' : 'text-ink-muted hover:text-ink-secondary'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="instancesLoaderFilter"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                  />
                )}
                <span className="relative z-10">{f === 'all' ? t('filterAll') : f}</span>
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="panel flex flex-col items-center justify-center rounded-2xl py-14 text-center">
          <Layers className="mb-2.5 h-8 w-8 text-ink-muted" />
          <h3 className="text-[14px] font-semibold text-ink-primary">{t('emptyInstances')}</h3>
          <p className="mt-1 max-w-sm text-[12px] text-ink-muted">{t('emptyInstancesDesc')}</p>
          <button
            onClick={onOpenCreate}
            className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-xl bg-crimson px-3.5 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t('createInstance')}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left 8 cols: instance cards + create slot */}
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:col-span-8">
            {filtered.map((inst) => {
              const isSelected = inst.id === selectedInstanceId;
              const banner = VARIANT_SCENE[inst.iconVariant] ?? sceneSunset;
              return (
                <InteractiveGlassCard
                  key={inst.id}
                  reduceMotion={reduceMotion}
                  onClick={() => onSelect(inst.id)}
                  className={`group panel flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl transition-colors ${
                    isSelected ? 'border-white/[0.22]' : ''
                  }`}
                >
                  <div className="relative h-24 w-full overflow-hidden border-b border-white/[0.06]">
                    <img
                      src={banner}
                      alt=""
                      aria-hidden="true"
                      className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.05]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#15151C]/92 via-[#15151C]/25 to-transparent" />
                    <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-end justify-between">
                      <div className="flex items-center gap-1.5">
                        <VieMark size={19} />
                        <span className="rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-medium text-ink-primary backdrop-blur-sm">
                          {inst.mcVersion}
                        </span>
                      </div>
                      <span className="rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-medium text-ink-secondary backdrop-blur-sm">
                        {inst.loader === 'fabric' ? 'Fabric' : 'Vanilla'}
                      </span>
                    </div>
                  </div>

                  <div className="relative z-20 flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate text-[14px] font-semibold text-ink-primary">
                          {inst.name}
                        </h3>
                        {isSelected && (
                          <span className="shrink-0 rounded-full bg-white/[0.10] px-2 py-0.5 text-[10px] font-medium text-ink-primary">
                            {t('activeLabel')}
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-ink-muted">
                        <span>
                          {Math.round(inst.ramMb / 1024)} GB · {inst.resolutionWidth}x{inst.resolutionHeight}
                        </span>
                        <span>
                          {inst.playTimeMinutes} {t('playedMinutes')}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3.5 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => {
                          soundEngine.playLaunchIgnite();
                          onLaunch(inst.id);
                        }}
                        className="inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-b from-[#E63535] to-[#C81E1E] text-[11px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] transition-all hover:from-[#EE3D3D] hover:to-[#D42222]"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        <span>{t('playNow')}</span>
                      </button>
                      <button
                        onClick={() => {
                          soundEngine.playBoostEngage();
                          onTuneFps(inst);
                        }}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-ink-secondary transition-colors hover:border-white/[0.18] hover:text-ink-primary"
                        title={t('tuneInGame')}
                      >
                        <Zap className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          soundEngine.playClick();
                          onEdit(inst);
                        }}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-ink-secondary transition-colors hover:border-white/[0.18] hover:text-ink-primary"
                        title={t('editInstance')}
                      >
                        <Settings2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => void window.vieLauncher.openInstanceFolder(inst.id)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-ink-secondary transition-colors hover:border-white/[0.18] hover:text-ink-primary"
                        title={t('openFolder')}
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          soundEngine.playClick();
                          onDuplicate(inst.id);
                        }}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-ink-secondary transition-colors hover:border-white/[0.18] hover:text-ink-primary"
                        title={t('duplicate')}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => onDelete(inst.id)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-ink-muted transition-colors hover:border-crimson/45 hover:bg-crimson-soft hover:text-[#FCA5A5]"
                        title={t('delete')}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </InteractiveGlassCard>
              );
            })}

            {/* Smoked glass create-new slot */}
            <motion.button
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.985 }}
              onClick={() => {
                soundEngine.playClick();
                onOpenCreate();
              }}
              className="flex min-h-[204px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] p-4 text-ink-secondary backdrop-blur-md transition-colors hover:border-white/[0.22] hover:bg-white/[0.045] hover:text-ink-primary"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                <Plus className="h-4 w-4 text-ink-primary" />
              </div>
              <span className="text-[12px] font-medium">{t('createNewCardLabel')}</span>
            </motion.button>
          </div>

          {/* Right 4 cols: Apple Finder-style Smoked Glass Profile Inspector */}
          <InteractiveGlassCard
            reduceMotion={reduceMotion}
            className="panel flex flex-col justify-between rounded-2xl p-4 lg:col-span-4"
          >
            {activeInst ? (
              <div className="relative z-20 flex h-full flex-col justify-between gap-4">
                <div>
                  <div className="text-[11px] font-medium text-ink-muted">
                    {t('inspectorTitle')}
                  </div>

                  <div className="mt-3 flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.10] bg-white/[0.05] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                      <VieMark size={24} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-[15px] font-bold text-ink-primary">{activeInst.name}</h3>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-ink-secondary">
                        <span>{activeInst.mcVersion}</span>
                        <span>·</span>
                        <span>{activeInst.loader === 'fabric' ? 'Fabric' : 'Vanilla'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="panel-inset mt-4 space-y-2.5 rounded-xl p-3">
                    <div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-ink-muted">{t('inspectorRamLabel')}</span>
                        <span className="font-mono font-semibold text-ink-primary">
                          {(activeInst.ramMb / 1024).toFixed(1)} / {Math.round(totalRamMb / 1024)} GB
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${ramPct}%` }}
                          transition={{ type: 'spring', stiffness: 200, damping: 26 }}
                          className="h-full rounded-full bg-white/75"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 border-t border-white/[0.06] pt-2.5 text-[11px]">
                      <div>
                        <div className="flex items-center gap-1 text-ink-muted">
                          <Gauge className="h-3 w-3" />
                          <span>{t('inspectorPresetLabel')}</span>
                        </div>
                        <div className="mt-0.5 truncate font-semibold text-ink-primary">{activePresetLabel}</div>
                      </div>
                      <div>
                        <div className="flex items-center gap-1 text-ink-muted">
                          <Monitor className="h-3 w-3" />
                          <span>{t('inspectorResLabel')}</span>
                        </div>
                        <div className="mt-0.5 font-mono font-semibold text-ink-primary">
                          {activeInst.resolutionWidth}x{activeInst.resolutionHeight}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => {
                      soundEngine.playBoostEngage();
                      onTuneFps(activeInst);
                    }}
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.08] text-[11px] font-semibold text-ink-primary transition-colors hover:bg-white/[0.14]"
                  >
                    <Zap className="h-3.5 w-3.5 text-bronze-bright" />
                    <span>{t('tuneInGameShort')}</span>
                  </button>
                  <button
                    onClick={() => {
                      soundEngine.playClick();
                      onEdit(activeInst);
                    }}
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.045] text-[11px] font-medium text-ink-primary transition-colors hover:bg-white/[0.10]"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    <span>{t('editInstance')}</span>
                  </button>
                  <button
                    onClick={() => void window.vieLauncher.openInstanceFolder(activeInst.id)}
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-black/30 text-[11px] font-medium text-ink-secondary transition-colors hover:text-ink-primary"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>{t('openFolder')}</span>
                  </button>
                  <button
                    onClick={() => {
                      soundEngine.playClick();
                      onDuplicate(activeInst.id);
                    }}
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-black/30 text-[11px] font-medium text-ink-secondary transition-colors hover:text-ink-primary"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{t('duplicate')}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-ink-muted">
                {t('inspectorNoProfile')}
              </div>
            )}
          </InteractiveGlassCard>
        </div>
      )}

      {/* Cohesive Smoked-Glass Quick-Start Templates */}
      {onQuickCreateTemplate && (
        <section className="space-y-2.5 pt-1">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[13.5px] font-semibold text-ink-primary">{t('templatesSub')}</h2>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {(
              [
                {
                  id: 'pvp' as const,
                  title: t('tplPvpTitle'),
                  desc: t('tplPvpDesc'),
                  badge: 'Fabric · 1.21.11',
                  img: sceneSunset,
                },
                {
                  id: 'shader' as const,
                  title: t('tplShaderTitle'),
                  desc: t('tplShaderDesc'),
                  badge: 'Fabric · 1.21.11',
                  img: sceneCherry,
                },
                {
                  id: 'vanilla' as const,
                  title: t('tplVanillaTitle'),
                  desc: t('tplVanillaDesc'),
                  badge: 'Vanilla · 1.21.11',
                  img: sceneDawn,
                },
              ]
            ).map((tpl) => (
              <InteractiveGlassCard
                key={tpl.id}
                reduceMotion={reduceMotion}
                className="panel group flex flex-col overflow-hidden rounded-2xl"
              >
                <div className="relative h-18 w-full overflow-hidden border-b border-white/[0.06]" style={{ height: '72px' }}>
                  <img
                    src={tpl.img}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#15151C]/90 via-[#15151C]/20 to-transparent" />
                  <span className="absolute bottom-2 left-3 rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-medium text-ink-primary backdrop-blur-sm">
                    {tpl.badge}
                  </span>
                </div>
                <div className="relative z-20 flex flex-1 items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-semibold text-ink-primary">{tpl.title}</div>
                    <p className="mt-0.5 truncate text-[11px] text-ink-muted">{tpl.desc}</p>
                  </div>
                  <button
                    onClick={() => {
                      soundEngine.playClick();
                      onQuickCreateTemplate(tpl.id);
                    }}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-white/[0.12] bg-white/[0.08] px-3 text-[11.5px] font-semibold text-ink-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] transition-colors hover:bg-white/[0.15]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('createQuickBtn')}</span>
                  </button>
                </div>
              </InteractiveGlassCard>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
