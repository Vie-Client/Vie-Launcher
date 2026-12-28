import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Blocks, Download, FolderOpen, Search, Trash2, Upload, Zap } from 'lucide-react';
import type { InstalledMod, InstanceConfig, ModrinthProject } from '@shared/types';
import { LotusSpinner } from '../components/heritage/VietnameseMotifs';
import { InteractiveGlassCard, MagneticButton } from '../components/ui/InteractiveGlass';
import { Switch } from '../components/ui/Switch';
import { soundEngine } from '../audio/soundEngine';
import { useI18n } from '../i18n/I18nContext';

interface ModsPageProps {
  instances: InstanceConfig[];
  selectedInstanceId: string;
  onSelectInstance: (id: string) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function ModsPage({
  instances,
  selectedInstanceId,
  onSelectInstance,
  onNotify,
}: ModsPageProps) {
  const { t } = useI18n();
  const [tab, setTab] = useState<'search' | 'installed'>('installed');
  const [query, setQuery] = useState('sodium');
  const [results, setResults] = useState<ModrinthProject[]>([]);
  const [installed, setInstalled] = useState<InstalledMod[]>([]);
  const [searching, setSearching] = useState(false);
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [packBusy, setPackBusy] = useState(false);

  const activeInst = instances.find((i) => i.id === selectedInstanceId) ?? instances[0];

  const reloadInstalled = async () => {
    if (!activeInst) return;
    const list = await window.vieLauncher.listInstalledMods(activeInst.id);
    setInstalled(list);
    if (list.length === 0 && results.length === 0) {
      setTab('search');
    }
  };

  useEffect(() => {
    void reloadInstalled();
  }, [activeInst?.id]);

  const handleSearch = async () => {
    if (!activeInst) return;
    setSearching(true);
    try {
      setResults(
        await window.vieLauncher.searchModrinth(query, activeInst.mcVersion, activeInst.loader, 16),
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('toastModrinthSearchFailed'), true);
    } finally {
      setSearching(false);
    }
  };

  const handleInstallPack = async () => {
    if (!activeInst) return;
    setPackBusy(true);
    try {
      const res = await window.vieLauncher.installFpsPack(activeInst.id);
      await reloadInstalled();
      setTab('installed');
      const libCount = res.librariesInstalled?.length ?? 0;
      onNotify(
        libCount > 0
          ? t('toastFpsPackInstalledWithLibs', {
              installed: res.installed.length,
              libs: libCount,
              skipped: res.skipped.length,
            })
          : t('toastFpsPackInstalled', {
              installed: res.installed.length,
              skipped: res.skipped.length,
            }),
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('toastFpsPackFailed'), true);
    } finally {
      setPackBusy(false);
    }
  };

  const handleInstallOne = async (proj: ModrinthProject) => {
    if (!activeInst) return;
    setInstallingId(proj.projectId);
    try {
      const mod = await window.vieLauncher.installModrinthMod(activeInst.id, proj.slug);
      await reloadInstalled();
      const depCount = mod.dependenciesInstalled?.length ?? 0;
      onNotify(
        depCount > 0
          ? t('toastModInstalledWithDeps', { name: mod.displayName, deps: depCount })
          : t('toastModInstalled', { name: mod.displayName }),
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('toastModInstallFailed'), true);
    } finally {
      setInstallingId(null);
    }
  };

  const handleImport = async () => {
    if (!activeInst) return;
    const imported = await window.vieLauncher.importLocalModJar(activeInst.id);
    if (imported) {
      await reloadInstalled();
      setTab('installed');
      onNotify(t('toastModImported', { name: imported.displayName }));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-ink-primary">{t('modsTitle')}</h1>
          <p className="text-[12px] text-ink-secondary">{t('modsSub')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeInst?.id ?? ''}
            onChange={(e) => onSelectInstance(e.target.value)}
            className="h-8 rounded-xl border border-white/[0.10] bg-black/40 px-2.5 text-xs font-medium text-ink-primary backdrop-blur-md focus:border-white/[0.24] focus:outline-none"
          >
            {instances.map((i) => (
              <option key={i.id} value={i.id} className="bg-surface">
                {i.name} ({i.mcVersion})
              </option>
            ))}
          </select>
          {activeInst && (
            <button
              onClick={() => void window.vieLauncher.openInstanceFolder(activeInst.id)}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/[0.10] bg-white/[0.045] px-3 text-xs font-medium text-ink-secondary shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-colors hover:border-white/[0.18] hover:text-ink-primary"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>{t('modsOpenFolderBtn')}</span>
            </button>
          )}
          <button
            onClick={() => void handleImport()}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.07] px-3 text-xs font-medium text-ink-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors hover:bg-white/[0.13]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{t('importModJar')}</span>
          </button>
        </div>
      </div>

      {/* Glossy Apple Liquid Glass 1-Click FPS + Libraries Pack Banner */}
      <InteractiveGlassCard className="panel rounded-2xl px-4 py-3.5">
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.10] bg-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]">
              <Zap className="h-4 w-4 text-bronze-bright" />
            </div>
            <div className="min-w-0">
              <span className="text-[13px] font-semibold text-ink-primary">{t('fpsPackHeroTitle')}</span>
              <p className="truncate text-[11.5px] text-ink-secondary">{t('fpsPackHeroDesc')}</p>
            </div>
          </div>
          <MagneticButton
            soundType="boost"
            onClick={() => void handleInstallPack()}
            disabled={packBusy || !activeInst || activeInst.loader !== 'fabric'}
            className="vie-cta-sheen inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#E63535] to-[#C81E1E] px-3.5 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24)] transition-all hover:from-[#EE3D3D] hover:to-[#D42222] disabled:opacity-50"
          >
            {packBusy ? <LotusSpinner size={13} className="text-white" /> : <Download className="h-3.5 w-3.5" />}
            <span>{packBusy ? t('installing') : t('installNow')}</span>
          </MagneticButton>
        </div>
      </InteractiveGlassCard>

      {/* Apple Sliding Segmented Control + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-xl border border-white/[0.08] bg-black/35 p-0.5 backdrop-blur-md">
          {(
            [
              { id: 'installed' as const, label: `${t('tabInstalled')} (${installed.length})` },
              { id: 'search' as const, label: t('tabSearch') },
            ]
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  soundEngine.playClick();
                  setTab(item.id);
                }}
                className={`relative rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active ? 'text-ink-primary' : 'text-ink-muted hover:text-ink-secondary'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="modsTabPill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        {tab === 'search' && (
          <div className="flex min-w-[260px] max-w-md flex-1 gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void handleSearch()}
                placeholder={t('searchPlaceholder')}
                className="h-8 w-full rounded-xl border border-white/[0.09] bg-black/40 pl-8 pr-3 text-xs text-ink-primary placeholder-ink-muted backdrop-blur-md focus:border-white/[0.24] focus:outline-none"
              />
            </div>
            <button
              onClick={() => void handleSearch()}
              disabled={searching}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.10] px-3.5 text-xs font-semibold text-ink-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] transition-colors hover:bg-white/[0.16] disabled:opacity-60"
            >
              {searching ? <LotusSpinner size={13} className="text-ink-primary" /> : null}
              <span>{t('searchBtn')}</span>
            </button>
          </div>
        )}
      </div>

      {tab === 'search' ? (
        results.length === 0 ? (
          <div className="panel flex flex-col items-center justify-center rounded-2xl py-12 text-center">
            <Search className="mb-2 h-7 w-7 text-ink-muted" />
            <div className="text-[13px] font-medium text-ink-primary">{t('modsSearchEmptyTitle')}</div>
            <p className="mt-1 text-[12px] text-ink-muted">{t('modsSearchEmptyDesc')}</p>
          </div>
        ) : (
          <div className="panel divide-y divide-white/[0.06] overflow-hidden rounded-2xl">
            {results.map((proj) => (
              <div key={proj.projectId} className="surface-row flex items-center gap-3.5 px-4 py-3">
                {proj.iconUrl ? (
                  <img
                    src={proj.iconUrl}
                    alt={proj.title}
                    className="h-10 w-10 shrink-0 rounded-xl border border-white/[0.08] bg-black/35 object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-black/35 text-ink-muted">
                    <Blocks className="h-4 w-4" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <h4 className="truncate text-[13px] font-semibold text-ink-primary">{proj.title}</h4>
                    <span className="shrink-0 text-[11px] text-ink-muted">
                      {proj.author} · {(proj.downloads / 1000).toFixed(0)}k
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[12px] text-ink-secondary">{proj.description}</p>
                </div>
                <button
                  onClick={() => void handleInstallOne(proj)}
                  disabled={installingId === proj.projectId}
                  className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.08] px-3 text-[11px] font-semibold text-ink-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors hover:bg-white/[0.15] disabled:opacity-55"
                >
                  {installingId === proj.projectId ? (
                    <LotusSpinner size={12} />
                  ) : (
                    <Download className="h-3 w-3" />
                  )}
                  <span>{t('installBtn')}</span>
                </button>
              </div>
            ))}
          </div>
        )
      ) : installed.length === 0 ? (
        <div className="panel flex flex-col items-center justify-center rounded-2xl py-12 text-center">
          <Blocks className="mb-2 h-7 w-7 text-ink-muted" />
          <div className="text-[13px] font-medium text-ink-primary">{t('emptyMods')}</div>
          <p className="mt-1 text-[12px] text-ink-muted">{t('emptyModsDesc')}</p>
        </div>
      ) : (
        <div className="panel divide-y divide-white/[0.06] overflow-hidden rounded-2xl">
          {installed.map((mod) => (
            <div key={mod.filename} className="surface-row flex items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`truncate text-[13px] font-medium ${
                      mod.enabled ? 'text-ink-primary' : 'text-ink-muted line-through'
                    }`}
                  >
                    {mod.displayName}
                  </span>
                  {mod.version && (
                    <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
                      {mod.version}
                    </span>
                  )}
                  {mod.isLibrary && (
                    <span className="rounded-md border border-white/[0.08] bg-black/30 px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                      {t('modLibraryBadge')}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 truncate font-mono text-[10.5px] text-ink-muted">
                  {mod.filename} · {(mod.sizeBytes / 1024).toFixed(0)} KB
                </div>
              </div>
              <Switch
                checked={mod.enabled}
                label={mod.displayName}
                onChange={() =>
                  activeInst && void window.vieLauncher.toggleMod(activeInst.id, mod.filename).then(setInstalled)
                }
              />
              <button
                onClick={() =>
                  activeInst && void window.vieLauncher.removeMod(activeInst.id, mod.filename).then(setInstalled)
                }
                className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-crimson-soft hover:text-[#FCA5A5]"
                title={t('delete')}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
