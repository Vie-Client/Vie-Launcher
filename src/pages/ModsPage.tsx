import React, { useEffect, useState } from 'react';
import { Blocks, Download, Search, Trash2, Upload, Zap } from 'lucide-react';
import type { InstalledMod, InstanceConfig, ModrinthProject } from '@shared/types';
import { LotusSpinner } from '../components/heritage/VietnameseMotifs';
import { Switch } from '../components/ui/Switch';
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
  const [tab, setTab] = useState<'search' | 'installed'>('search');
  const [query, setQuery] = useState('sodium');
  const [results, setResults] = useState<ModrinthProject[]>([]);
  const [installed, setInstalled] = useState<InstalledMod[]>([]);
  const [searching, setSearching] = useState(false);
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [packBusy, setPackBusy] = useState(false);

  const activeInst = instances.find((i) => i.id === selectedInstanceId) ?? instances[0];

  const reloadInstalled = async () => {
    if (!activeInst) return;
    setInstalled(await window.vieLauncher.listInstalledMods(activeInst.id));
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
      onNotify(err instanceof Error ? err.message : 'Tìm kiếm Modrinth thất bại.', true);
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
      onNotify(
        `Đã cài ${res.installed.length} mod, bỏ qua ${res.skipped.length}, lỗi ${res.failed.length}.`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cài gói FPS thất bại.', true);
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
      onNotify(`Đã cài ${mod.displayName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cài mod thất bại.', true);
    } finally {
      setInstallingId(null);
    }
  };

  const handleImport = async () => {
    if (!activeInst) return;
    const imported = await window.vieLauncher.importLocalModJar(activeInst.id);
    if (imported) {
      await reloadInstalled();
      onNotify(`Đã thêm ${imported.displayName}.`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-ink-primary">{t('modsTitle')}</h1>
          <p className="text-[12px] text-ink-secondary">{t('modsSub')}</p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={activeInst?.id ?? ''}
            onChange={(e) => onSelectInstance(e.target.value)}
            className="h-8 rounded-lg border border-line bg-well px-2.5 text-xs font-medium text-ink-primary focus:border-bronze focus:outline-none"
          >
            {instances.map((i) => (
              <option key={i.id} value={i.id} className="bg-surface">
                {i.name} ({i.mcVersion})
              </option>
            ))}
          </select>
          <button
            onClick={() => void handleImport()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink-primary hover:border-line-strong"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{t('importModJar')}</span>
          </button>
        </div>
      </div>

      {/* Slim 1-Click FPS pack bar */}
      <div className="panel flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <Zap className="h-4 w-4 shrink-0 text-jade" />
          <div className="min-w-0">
            <span className="text-[13px] font-semibold text-ink-primary">{t('fpsPackHeroTitle')}</span>
            <p className="truncate text-[11px] text-ink-muted">{t('fpsPackHeroDesc')}</p>
          </div>
        </div>
        <button
          onClick={() => void handleInstallPack()}
          disabled={packBusy || !activeInst}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-jade px-3.5 text-xs font-semibold text-base transition-opacity hover:opacity-90 disabled:opacity-55"
        >
          {packBusy ? <LotusSpinner size={13} className="text-base" /> : <Download className="h-3.5 w-3.5" />}
          <span>{packBusy ? t('installing') : t('installNow')}</span>
        </button>
      </div>

      {/* Segmented control + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-lg border border-line bg-well p-0.5">
          <button
            onClick={() => setTab('search')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
              tab === 'search' ? 'bg-surface-hover text-ink-primary' : 'text-ink-muted hover:text-ink-secondary'
            }`}
          >
            {t('tabSearch')}
          </button>
          <button
            onClick={() => setTab('installed')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
              tab === 'installed' ? 'bg-surface-hover text-ink-primary' : 'text-ink-muted hover:text-ink-secondary'
            }`}
          >
            {t('tabInstalled')} ({installed.length})
          </button>
        </div>

        {tab === 'search' && (
          <div className="flex min-w-[260px] flex-1 max-w-md gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void handleSearch()}
                placeholder={t('searchPlaceholder')}
                className="h-8 w-full rounded-lg border border-line bg-well pl-8 pr-3 text-xs text-ink-primary placeholder-ink-muted focus:border-bronze focus:outline-none"
              />
            </div>
            <button
              onClick={() => void handleSearch()}
              disabled={searching}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-crimson px-3.5 text-xs font-semibold text-white hover:bg-crimson-hover disabled:opacity-60"
            >
              {searching ? <LotusSpinner size={13} className="text-white" /> : null}
              <span>{t('searchBtn')}</span>
            </button>
          </div>
        )}
      </div>

      {tab === 'search' ? (
        results.length === 0 ? (
          <div className="panel flex flex-col items-center justify-center rounded-xl py-12 text-center">
            <Search className="mb-2 h-7 w-7 text-ink-muted" />
            <div className="text-[13px] font-medium text-ink-primary">{t('modsSearchEmptyTitle')}</div>
            <p className="mt-1 text-[12px] text-ink-muted">{t('modsSearchEmptyDesc')}</p>
          </div>
        ) : (
          <div className="panel divide-y divide-line-subtle overflow-hidden rounded-xl">
            {results.map((proj) => (
              <div key={proj.projectId} className="surface-row flex items-center gap-3.5 px-4 py-3">
                {proj.iconUrl ? (
                  <img
                    src={proj.iconUrl}
                    alt={proj.title}
                    className="h-10 w-10 shrink-0 rounded-lg border border-line bg-well object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-well text-ink-muted">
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
                  className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-line bg-surface-hover px-3 text-[11px] font-semibold text-ink-primary transition-colors hover:border-bronze hover:text-bronze-bright disabled:opacity-55"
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
        <div className="panel flex flex-col items-center justify-center rounded-xl py-12 text-center">
          <Blocks className="mb-2 h-7 w-7 text-ink-muted" />
          <div className="text-[13px] font-medium text-ink-primary">{t('emptyMods')}</div>
          <p className="mt-1 text-[12px] text-ink-muted">{t('emptyModsDesc')}</p>
        </div>
      ) : (
        <div className="panel divide-y divide-line-subtle overflow-hidden rounded-xl">
          {installed.map((mod) => (
            <div key={mod.filename} className="surface-row flex items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <div
                  className={`truncate text-[13px] font-medium ${
                    mod.enabled ? 'text-ink-primary' : 'text-ink-muted line-through'
                  }`}
                >
                  {mod.displayName}
                </div>
                <div className="font-mono text-[11px] text-ink-muted">
                  {(mod.sizeBytes / 1024).toFixed(0)} KB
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
                className="flex h-7 w-7 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-crimson-soft hover:text-[#FCA5A5]"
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
