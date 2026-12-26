import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Copy, FolderOpen, Layers, Play, Plus, Search, Settings2, Trash2, Zap } from 'lucide-react';
import type { InstanceConfig, LoaderType } from '@shared/types';
import sceneSunset from '../assets/mc-scene-sunset.jpg';
import sceneNight from '../assets/mc-scene-night.jpg';
import sceneCherry from '../assets/mc-scene-cherry.jpg';
import sceneDawn from '../assets/mc-scene-dawn.jpg';
import { VieMark } from '../components/heritage/VietnameseMotifs';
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

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-ink-primary">{t('instancesTitle')}</h1>
          <p className="text-[12px] text-ink-secondary">{t('instancesSub')}</p>
        </div>
        <button
          onClick={onOpenCreate}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-crimson px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-crimson-hover"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t('createInstance')}</span>
        </button>
      </div>

      {/* Filter toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('filterInstancesPlaceholder')}
            className="h-8 w-full rounded-lg border border-line bg-well pl-8 pr-3 text-xs text-ink-primary placeholder-ink-muted focus:border-bronze focus:outline-none"
          />
        </div>
        <div className="flex rounded-lg border border-line bg-well p-0.5">
          {(['all', 'fabric', 'vanilla'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setLoaderFilter(f)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors duration-150 ${
                loaderFilter === f
                  ? 'bg-surface-hover text-ink-primary'
                  : 'text-ink-muted hover:text-ink-secondary'
              }`}
            >
              {f === 'all' ? t('filterAll') : f}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="panel flex flex-col items-center justify-center rounded-xl py-14 text-center">
          <Layers className="mb-2.5 h-8 w-8 text-ink-muted" />
          <h3 className="text-[14px] font-semibold text-ink-primary">{t('emptyInstances')}</h3>
          <p className="mt-1 max-w-sm text-[12px] text-ink-muted">{t('emptyInstancesDesc')}</p>
          <button
            onClick={onOpenCreate}
            className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg bg-crimson px-3.5 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t('createInstance')}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((inst, idx) => {
            const isSelected = inst.id === selectedInstanceId;
            const banner = VARIANT_SCENE[inst.iconVariant] ?? sceneSunset;
            return (
              <motion.div
                key={inst.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={{ y: -3 }}
                transition={{ delay: idx * 0.04, duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => onSelect(inst.id)}
                className={`group panel flex cursor-pointer flex-col justify-between overflow-hidden rounded-xl transition-colors hover:bg-[#17171D] ${
                  isSelected ? 'border-bronze/60' : ''
                }`}
              >
                {/* Richer Minecraft sky banner header */}
                <div className="relative h-24 w-full overflow-hidden border-b border-white/[0.06]">
                  <img
                    src={banner}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.06]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#141419]/90 via-[#141419]/25 to-transparent" />
                  <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-end justify-between">
                    <div className="flex items-center gap-2">
                      <VieMark size={20} />
                      <span className="rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-medium text-ink-primary backdrop-blur-sm">
                        {inst.mcVersion}
                      </span>
                    </div>
                    <span className="rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-medium text-bronze-bright backdrop-blur-sm">
                      {inst.loader === 'fabric' ? 'Fabric' : 'Vanilla'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <h3 className="truncate text-[14px] font-semibold text-ink-primary">
                      {inst.name}
                    </h3>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-muted">
                      <span>
                        {Math.round(inst.ramMb / 1024)} GB RAM · {inst.resolutionWidth}x{inst.resolutionHeight}
                      </span>
                      <span>
                        {inst.playTimeMinutes} {t('playedMinutes')}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => onLaunch(inst.id)}
                      className="inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md bg-crimson text-[11px] font-semibold text-white transition-colors hover:bg-crimson-hover"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>{t('playNow')}</span>
                    </button>
                    <button
                      onClick={() => onTuneFps(inst)}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-well text-jade transition-colors hover:border-jade/50"
                      title={t('tuneInGame')}
                    >
                      <Zap className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onEdit(inst)}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-well text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary"
                      title={t('editInstance')}
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => void window.vieLauncher.openInstanceFolder(inst.id)}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-well text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary"
                      title={t('openFolder')}
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onDuplicate(inst.id)}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-well text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary"
                      title={t('duplicate')}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onDelete(inst.id)}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-well text-ink-muted transition-colors hover:border-crimson/50 hover:bg-crimson-soft hover:text-[#FCA5A5]"
                      title={t('delete')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}

          {/* Clean dashed create-new instance card */}
          <motion.button
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.98 }}
            onClick={onOpenCreate}
            className="flex min-h-[206px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.12] bg-black/25 p-4 text-ink-secondary transition-colors hover:border-bronze/50 hover:bg-white/[0.04] hover:text-ink-primary"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.12] bg-surface">
              <Plus className="h-4 w-4 text-bronze" />
            </div>
            <span className="text-[12px] font-medium">{t('createNewCardLabel')}</span>
          </motion.button>
        </div>
      )}

      {/* Quick-Start Templates */}
      {onQuickCreateTemplate && (
        <section className="space-y-3 pt-2">
          <div>
            <h2 className="text-[14px] font-semibold text-ink-primary">{t('templatesTitle')}</h2>
            <p className="text-[12px] text-ink-muted">{t('templatesSub')}</p>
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
                  accent: 'border-bronze/40 bg-bronze-soft text-bronze-bright hover:bg-bronze/25',
                },
                {
                  id: 'shader' as const,
                  title: t('tplShaderTitle'),
                  desc: t('tplShaderDesc'),
                  badge: 'Fabric · 1.21.11',
                  img: sceneCherry,
                  accent: 'border-jade/35 bg-jade-soft text-[#6EE7B7] hover:bg-jade/25',
                },
                {
                  id: 'vanilla' as const,
                  title: t('tplVanillaTitle'),
                  desc: t('tplVanillaDesc'),
                  badge: 'Vanilla · 1.21.11',
                  img: sceneDawn,
                  accent: 'border-white/[0.14] bg-white/[0.06] text-ink-primary hover:bg-white/[0.12]',
                },
              ]
            ).map((tpl) => (
              <div
                key={tpl.id}
                className="panel group flex flex-col overflow-hidden rounded-xl"
              >
                <div className="relative h-20 w-full overflow-hidden border-b border-white/[0.06]">
                  <img
                    src={tpl.img}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#14141A]/90 via-[#14141A]/20 to-transparent" />
                  <span className="absolute bottom-2 left-3 rounded bg-black/55 px-2 py-0.5 text-[10px] font-medium text-ink-primary backdrop-blur-sm">
                    {tpl.badge}
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div>
                    <div className="text-[13px] font-semibold text-ink-primary">{tpl.title}</div>
                    <p className="mt-0.5 text-[11.5px] text-ink-muted">{tpl.desc}</p>
                  </div>
                  <button
                    onClick={() => onQuickCreateTemplate(tpl.id)}
                    className={`mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border text-[11.5px] font-semibold transition-colors ${tpl.accent}`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('createQuickBtn')}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
