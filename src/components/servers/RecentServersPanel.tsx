import React, { useEffect, useState } from 'react';
import {
  Pin,
  Play,
  Plus,
  RefreshCw,
  Server,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { InstanceConfig, ServerEntry, ServerPingResult } from '@shared/types';
import { useI18n } from '../../i18n/I18nContext';

const SUGGESTED_SERVERS: Array<{ id: string; name: string; ip: string }> = [
  { id: 'sug-donutsmp', name: 'DonutSMP', ip: 'donutsmp.net' },
  { id: 'sug-hypixel', name: 'Hypixel', ip: 'mc.hypixel.net' },
  { id: 'sug-minemen', name: 'Minemen Club', ip: 'minemen.club' },
  { id: 'sug-2b2t', name: '2b2t', ip: '2b2t.org' },
];

interface RecentServersPanelProps {
  instances: InstanceConfig[];
  selectedInstanceId: string;
  onJoinServer: (instanceId: string, ip: string) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function RecentServersPanel({
  instances,
  selectedInstanceId,
  onJoinServer,
  onNotify,
}: RecentServersPanelProps) {
  const { t } = useI18n();
  const [servers, setServers] = useState<ServerEntry[]>([]);
  const [pings, setPings] = useState<Record<string, ServerPingResult>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [pinName, setPinName] = useState('');
  const [pinIp, setPinIp] = useState('');

  const pingAll = async (ips: string[]) => {
    const subset = ips.slice(0, 6);
    const updates: Record<string, ServerPingResult> = {};
    await Promise.all(
      subset.map(async (ip) => {
        try {
          updates[ip] = await window.vieLauncher.pingServer(ip);
        } catch {
          updates[ip] = { ip, online: false, latencyMs: -1 };
        }
      }),
    );
    setPings((prev) => ({ ...prev, ...updates }));
  };

  const refresh = async () => {
    setRefreshing(true);
    try {
      const list = await window.vieLauncher.discoverRecentServers();
      setServers(list);
      const targets = list.length > 0 ? list.map((s) => s.ip) : SUGGESTED_SERVERS.map((s) => s.ip);
      void pingAll(targets);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, [instances.length]);

  const handlePinSuggested = async (name: string, ip: string) => {
    try {
      const targetInst = selectedInstanceId || instances[0]?.id || '';
      const next = await window.vieLauncher.pinServer(name, ip, targetInst);
      setServers(next);
      void pingAll(next.map((s) => s.ip));
      onNotify(t('toastServerPinnedName', { name }));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('toastServerPinFailed'), true);
    }
  };

  const handlePin = async () => {
    if (!pinIp.trim()) return;
    try {
      const targetInst = selectedInstanceId || instances[0]?.id || '';
      const next = await window.vieLauncher.pinServer(
        pinName.trim() || pinIp.trim(),
        pinIp.trim(),
        targetInst,
      );
      setServers(next);
      setPinName('');
      setPinIp('');
      setShowPin(false);
      void pingAll(next.map((s) => s.ip));
      onNotify(t('toastServerPinned'));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('toastServerPinFailed'), true);
    }
  };

  const isSuggestedMode = servers.length === 0;
  const displayed: Array<ServerEntry & { isSuggested?: boolean }> = isSuggestedMode
    ? SUGGESTED_SERVERS.map((s) => ({
        id: s.id,
        name: s.name,
        ip: s.ip,
        instanceId: selectedInstanceId || instances[0]?.id || '',
        instanceName: '',
        source: 'saved' as const,
        isSuggested: true,
      }))
    : servers.slice(0, 6);

  return (
    <section className="panel flex h-full flex-col overflow-hidden rounded-2xl">
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-5 py-3">
        <div className="flex items-center gap-2">
          <Server className="h-4 w-4 text-ink-muted" />
          <h2 className="text-[13px] font-semibold text-ink-primary">{t('recentServersTitle')}</h2>
          {isSuggestedMode && (
            <span className="rounded bg-well px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
              {t('featuredServersBadge')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowPin((v) => !v)}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-well px-2.5 text-[11px] font-medium text-ink-primary transition-colors hover:border-line-strong"
          >
            <Plus className="h-3 w-3" />
            <span>{t('pinServerBtn')}</span>
          </button>
          <button
            onClick={() => void refresh()}
            disabled={refreshing}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-well px-2.5 text-[11px] font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{t('refreshPingBtn')}</span>
          </button>
        </div>
      </div>

      {showPin && (
        <div className="grid grid-cols-1 gap-2 border-b border-line-subtle bg-well px-5 py-3 sm:grid-cols-3">
          <input
            value={pinName}
            onChange={(e) => setPinName(e.target.value)}
            placeholder={t('serverNamePlaceholder')}
            className="h-8 rounded-md border border-line bg-surface px-2.5 text-xs text-ink-primary placeholder-ink-muted focus:border-bronze focus:outline-none"
          />
          <input
            value={pinIp}
            onChange={(e) => setPinIp(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void handlePin()}
            placeholder={t('serverIpPlaceholder')}
            className="h-8 rounded-md border border-line bg-surface px-2.5 font-mono text-xs text-ink-primary placeholder-ink-muted focus:border-bronze focus:outline-none"
          />
          <button
            onClick={() => void handlePin()}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md bg-bronze px-3 text-xs font-semibold text-base hover:bg-bronze-bright"
          >
            <Pin className="h-3 w-3" />
            <span>{t('saveBtn')}</span>
          </button>
        </div>
      )}

      <div className="divide-y divide-line-subtle">
        {displayed.map((srv) => {
          const p = pings[srv.ip];
          const icon = p?.favicon ?? srv.iconDataUrl;
          return (
            <div
              key={srv.id}
              className="surface-row flex items-center gap-3 px-5 py-2.5"
            >
              {icon ? (
                <img
                  src={icon}
                  alt={srv.name}
                  className="h-8 w-8 shrink-0 rounded-md border border-line object-cover"
                />
              ) : (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-well text-ink-muted">
                  <Server className="h-4 w-4" />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[13px] font-medium text-ink-primary">{srv.name}</span>
                  {srv.source === 'pinned' && <Pin className="h-3 w-3 shrink-0 text-bronze" />}
                </div>
                <div className="truncate font-mono text-[11px] text-ink-muted">{srv.ip}</div>
              </div>

              <div className="hidden items-center gap-3 text-[11px] sm:flex">
                {p ? (
                  p.online ? (
                    <>
                      {typeof p.playersOnline === 'number' && (
                        <span className="inline-flex items-center gap-1 text-ink-secondary">
                          <Users className="h-3 w-3 text-ink-muted" />
                          <span>
                            {p.playersOnline}/{p.playersMax ?? '?'}
                          </span>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 font-medium text-jade">
                        <Wifi className="h-3 w-3" />
                        <span>{p.latencyMs} ms</span>
                      </span>
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-ink-muted">
                      <WifiOff className="h-3 w-3" />
                      <span>{t('serverOfflineBadge')}</span>
                    </span>
                  )
                ) : (
                  <span className="text-ink-muted">{srv.instanceName}</span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {srv.isSuggested && (
                  <button
                    onClick={() => void handlePinSuggested(srv.name, srv.ip)}
                    className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-well text-ink-muted transition-colors hover:border-bronze/50 hover:text-bronze-bright"
                    title={t('pinQuickBtn')}
                  >
                    <Pin className="h-3 w-3" />
                  </button>
                )}
                <button
                  onClick={() => onJoinServer(srv.instanceId || selectedInstanceId, srv.ip)}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.12] bg-white/[0.07] px-2.5 text-[11px] font-semibold text-ink-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors hover:border-crimson hover:bg-crimson hover:text-white"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>{t('joinNowBtn')}</span>
                </button>
                {srv.source === 'pinned' && (
                  <button
                    onClick={() => void window.vieLauncher.removePinnedServer(srv.id).then(setServers)}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-crimson-soft hover:text-[#FCA5A5]"
                    title={t('delete')}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
