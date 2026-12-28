import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react';
import type {
  AccountProfile,
  AccountType,
  LoaderType,
  NavPage,
  VieClientSession,
  VieInstalledModInfo,
} from '@shared/types';
import imgGui from '../assets/showcase/ui-liquid-glass.webp';
import imgHud from '../assets/showcase/ui-hud.webp';
import { VieMark } from '../components/heritage/VietnameseMotifs';
import { InteractiveGlassCard, MagneticButton } from '../components/ui/InteractiveGlass';
import { soundEngine } from '../audio/soundEngine';
import { useI18n } from '../i18n/I18nContext';
import { getAccountTypeLabel } from '../i18n/translations';

interface AccountsPageProps {
  accounts: AccountProfile[];
  vieSession?: VieClientSession;
  vieInstalled?: VieInstalledModInfo;
  vieBusy?: boolean;
  activeInstanceName?: string;
  activeInstanceLoader?: LoaderType;
  onNavigate?: (page: NavPage) => void;
  onLoginDiscord?: () => void;
  onLogoutDiscord?: () => void;
  onRefreshVie?: () => void;
  onClaimVieFree?: () => void;
  onInstallVieClient?: () => void;
  onOpenAdd: (initialTab?: AccountType) => void;
  onSelectActive: (id: string) => void;
  onRemove: (id: string) => void;
  onRefreshAccounts: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function AccountsPage({
  accounts,
  vieSession,
  vieInstalled,
  vieBusy = false,
  activeInstanceName,
  activeInstanceLoader,
  onNavigate,
  onLoginDiscord,
  onLogoutDiscord,
  onRefreshVie,
  onClaimVieFree,
  onInstallVieClient,
  onOpenAdd,
  onSelectActive,
  onRemove,
  onRefreshAccounts,
  onNotify,
}: AccountsPageProps) {
  const { t } = useI18n();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);

  const maskKey = (code: string) => {
    if (!code) return '--';
    if (showKey || code.length <= 10) return code;
    return `${code.slice(0, 6)}••••${code.slice(-4)}`;
  };

  const formatExpiry = (exp: string | number | null | undefined) => {
    if (!exp) return t('licenseLifetime');
    const d = new Date(exp);
    if (Number.isNaN(d.getTime())) return String(exp);
    return d.toLocaleDateString();
  };

  const tier = vieSession?.license?.hasKey ? vieSession.license.tier : 'none';
  const canInstallToInstance = activeInstanceLoader === 'fabric';

  const handleCopyToken = async (id: string) => {
    try {
      const tok = await window.vieLauncher.exportSessionToken(id);
      await navigator.clipboard.writeText(tok);
      onNotify(t('tokenCopied'));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('toastCopyTokenFailed'), true);
    }
  };

  const handleVerify = async (acc: AccountProfile) => {
    setBusyId(acc.id);
    try {
      const res = await window.vieLauncher.verifySessionToken(acc.id);
      if (res.valid) {
        onNotify(`${acc.username}: ${t('tokenValid')}`);
        onRefreshAccounts();
      } else {
        onNotify(res.error ?? t('tokenInvalid'), true);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRefreshMs = async (acc: AccountProfile) => {
    setBusyId(acc.id);
    try {
      await window.vieLauncher.refreshMicrosoftAccount(acc.id);
      onNotify(t('toastAccountRefreshed', { name: acc.username }));
      onRefreshAccounts();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('toastRefreshFailed'), true);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-ink-primary">{t('accountsTitle')}</h1>
          <p className="text-[12px] text-ink-secondary">{t('accountsSub')}</p>
        </div>
        <MagneticButton
          onClick={() => onOpenAdd('microsoft')}
          className="vie-cta-sheen inline-flex h-8 items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#E63535] to-[#C81E1E] px-3.5 text-[12px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24)] transition-all hover:from-[#EE3D3D] hover:to-[#D42222]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t('addAccount')}</span>
        </MagneticButton>
      </div>

      {/* Balanced 12-column Apple Liquid Glass workspace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-3.5 lg:col-span-7">
          {accounts.length === 0 ? (
            <div className="panel flex flex-col items-center justify-center rounded-2xl py-12 text-center">
              <Users className="mb-2.5 h-8 w-8 text-ink-muted" />
              <h3 className="text-[14px] font-semibold text-ink-primary">{t('emptyAccounts')}</h3>
              <p className="mt-1 max-w-sm text-[12px] text-ink-muted">{t('emptyAccountsDesc')}</p>
              <button
                onClick={() => onOpenAdd('microsoft')}
                className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-xl bg-crimson px-3.5 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('addAccount')}</span>
              </button>
            </div>
          ) : (
            <div className="panel divide-y divide-white/[0.06] overflow-hidden rounded-2xl">
              {accounts.map((acc, idx) => {
                const expired = acc.tokenExpiresAt !== undefined && acc.tokenExpiresAt < Date.now();
                return (
                  <motion.div
                    key={acc.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.035, duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="surface-row flex flex-wrap items-center gap-3.5 px-4 py-3"
                  >
                    <img
                      src={acc.avatarUrl}
                      alt={acc.username}
                      className="h-9 w-9 rounded-lg border border-white/[0.10] bg-black/35 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-semibold text-ink-primary">{acc.username}</span>
                        <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary">
                          {getAccountTypeLabel(acc.type, t)}
                        </span>
                        {acc.type !== 'offline' && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                              expired
                                ? 'bg-crimson-soft text-[#FCA5A5]'
                                : 'bg-jade-soft text-[#86EFAC]'
                            }`}
                          >
                            {expired ? t('tokenInvalid') : t('tokenValid')}
                          </span>
                        )}
                      </div>
                      <button
                        onClick={() => {
                          void navigator.clipboard.writeText(acc.uuid);
                          soundEngine.playClick();
                          onNotify(t('accountsUuidCopied'));
                        }}
                        className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate font-mono text-[10.5px] text-ink-muted transition-colors hover:text-ink-secondary"
                        title={t('accountsCopyUuid')}
                      >
                        <span className="truncate">{acc.uuid}</span>
                        <Copy className="h-2.5 w-2.5 shrink-0" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {acc.active ? (
                        <span className="inline-flex h-7 items-center gap-1 rounded-lg border border-jade/30 bg-jade-soft px-2.5 text-[11px] font-medium text-[#86EFAC]">
                          <Check className="h-3 w-3" />
                          <span>{t('inUse')}</span>
                        </span>
                      ) : (
                        <button
                          onClick={() => onSelectActive(acc.id)}
                          className="h-7 rounded-lg border border-white/[0.10] bg-white/[0.06] px-2.5 text-[11px] font-medium text-ink-primary hover:bg-white/[0.12]"
                        >
                          {t('selectUse')}
                        </button>
                      )}

                      {acc.type !== 'offline' && (
                        <button
                          onClick={() => void handleCopyToken(acc.id)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.08] bg-black/30 px-2.5 text-[11px] text-ink-secondary hover:border-white/[0.18] hover:text-ink-primary"
                          title={t('copyToken')}
                        >
                          <Copy className="h-3 w-3" />
                          <span>{t('copyToken')}</span>
                        </button>
                      )}

                      {acc.type === 'session_token' && (
                        <button
                          onClick={() => void handleVerify(acc)}
                          disabled={busyId === acc.id}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.08] bg-black/30 px-2.5 text-[11px] text-ink-secondary hover:text-ink-primary disabled:opacity-50"
                        >
                          <ShieldCheck className="h-3 w-3" />
                          <span>{t('verifyToken')}</span>
                        </button>
                      )}

                      {acc.type === 'microsoft' && (
                        <button
                          onClick={() => void handleRefreshMs(acc)}
                          disabled={busyId === acc.id}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.08] bg-black/30 px-2.5 text-[11px] text-ink-secondary hover:text-ink-primary disabled:opacity-50"
                        >
                          <RefreshCw className={`h-3 w-3 ${busyId === acc.id ? 'animate-spin' : ''}`} />
                          <span>{t('refreshToken')}</span>
                        </button>
                      )}

                      <button
                        onClick={() => onRemove(acc.id)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-crimson-soft hover:text-[#FCA5A5]"
                        title={t('delete')}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}

          {/* Functional 1-Click Direct Auth Shortcuts (each opens AddAccountModal on its exact tab) */}
          <InteractiveGlassCard className="panel rounded-2xl p-3.5">
            <div className="relative z-20 grid grid-cols-3 gap-2">
              {(
                [
                  { tabId: 'microsoft' as AccountType, label: t('accountTypeMicrosoft'), desc: t('accountDescOauth'), icon: ShieldCheck },
                  { tabId: 'session_token' as AccountType, label: t('accountTypeSession'), desc: t('accountDescAlting'), icon: KeyRound },
                  { tabId: 'offline' as AccountType, label: t('accountTypeOffline'), desc: t('accountDescLocal'), icon: UserRound },
                ]
              ).map(({ tabId, label, desc, icon: Icon }) => (
                <motion.button
                  key={tabId}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    soundEngine.playClick();
                    onOpenAdd(tabId);
                  }}
                  className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-colors hover:border-white/[0.16] hover:bg-white/[0.06]"
                >
                  <Icon className="h-4 w-4 shrink-0 text-ink-secondary" />
                  <div className="min-w-0">
                    <div className="truncate text-[12px] font-semibold text-ink-primary">{label}</div>
                    <div className="truncate text-[10px] text-ink-muted">{desc}</div>
                  </div>
                </motion.button>
              ))}
            </div>
          </InteractiveGlassCard>

          {/* Compact Vie Client Media Preview Card */}
          {onNavigate && (
            <InteractiveGlassCard className="panel overflow-hidden rounded-2xl p-3.5">
              <div className="relative z-20">
                <div className="grid grid-cols-2 gap-2">
                  <div className="relative h-20 overflow-hidden rounded-xl border border-white/[0.07]">
                    <img src={imgGui} alt="Vie ClickGUI" className="h-full w-full object-cover" />
                  </div>
                  <div className="relative h-20 overflow-hidden rounded-xl border border-white/[0.07]">
                    <img src={imgHud} alt="Vie HUD" className="h-full w-full object-cover" />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-[12.5px] font-semibold text-ink-primary">
                      {t('accountsExploreTitle')}
                    </div>
                    <p className="truncate text-[11px] text-ink-muted">{t('accountsExploreDesc')}</p>
                  </div>
                  <button
                    onClick={() => onNavigate('vie')}
                    className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-white/[0.12] bg-white/[0.07] px-2.5 text-[11px] font-semibold text-ink-primary transition-colors hover:bg-white/[0.14]"
                  >
                    <span>{t('vieShowcaseExploreBtn')}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </InteractiveGlassCard>
          )}

          <div className="flex items-center gap-2 px-1 text-[11px] text-ink-muted">
            <KeyRound className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
            <span>{t('accountsSecurityNote')}</span>
          </div>
        </div>

        {/* Brushed Dark-Titanium Vie Client & Discord Pass (clean Apple Wallet / Pass aesthetic) */}
        <InteractiveGlassCard className="panel-vie-pass relative flex flex-col justify-between overflow-hidden rounded-2xl p-5 lg:col-span-5">
          <div className="relative z-20 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <VieMark size={25} />
                <div>
                  <h2 className="text-[13.5px] font-semibold text-ink-primary">{t('vieSectionTitle')}</h2>
                  <p className="text-[11px] text-ink-secondary">{t('vieSectionSub')}</p>
                </div>
              </div>
              {vieSession?.authenticated && (
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    onClick={onRefreshVie}
                    disabled={vieBusy}
                    title={t('vieRefresh')}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.10] bg-black/35 text-ink-secondary hover:text-ink-primary disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${vieBusy ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    onClick={onLogoutDiscord}
                    disabled={vieBusy}
                    title={t('vieLogout')}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.10] bg-black/35 text-ink-secondary hover:border-crimson/40 hover:text-[#FCA5A5] disabled:opacity-50"
                  >
                    <LogOut className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            {!vieSession?.authenticated ? (
              <div className="panel-inset rounded-xl p-3.5">
                <div className="text-[13px] font-semibold text-ink-primary">{t('vieNotSignedIn')}</div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-ink-muted">
                  {vieSession?.error || t('vieNoKeyDesc')}
                </p>
              </div>
            ) : (
              <div className="panel-inset rounded-xl p-3.5">
                <div className="flex items-center gap-3">
                  {vieSession.user?.avatarUrl ? (
                    <img
                      src={vieSession.user.avatarUrl}
                      alt={vieSession.user.username}
                      className="h-11 w-11 rounded-full border border-white/15 object-cover"
                    />
                  ) : (
                    <div className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-surface">
                      <VieMark size={22} />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-[13px] font-semibold text-ink-primary">
                        {vieSession.user?.globalName || vieSession.user?.username}
                      </span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold ${
                          tier === 'paid'
                            ? 'border border-bronze/40 bg-bronze-soft text-bronze-bright'
                            : tier === 'free'
                              ? 'border border-jade/35 bg-jade-soft text-[#86EFAC]'
                              : 'border border-white/10 bg-white/5 text-ink-muted'
                        }`}
                      >
                        {tier === 'paid'
                          ? t('vieTierPaid')
                          : tier === 'free'
                            ? t('vieTierFree')
                            : t('vieTierNone')}
                      </span>
                    </div>
                    <div className="truncate text-[11px] text-ink-muted">@{vieSession.user?.username}</div>
                  </div>
                </div>

                {vieSession.license?.hasKey ? (
                  <div className="mt-3 space-y-1.5 border-t border-white/[0.06] pt-2.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-ink-primary">
                        {maskKey(vieSession.license.code)}
                        <button
                          onClick={() => setShowKey((s) => !s)}
                          className="text-ink-muted hover:text-ink-primary"
                          aria-label={t('toggleKeyVisibilityAria')}
                        >
                          {showKey ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                        </button>
                      </span>
                      <span className="text-ink-secondary">{vieSession.license.plan || 'Vie'}</span>
                    </div>
                    <div className="flex items-center justify-between text-ink-muted">
                      <span>{formatExpiry(vieSession.license.expiresAt)}</span>
                      <span className={vieSession.license.hwidBound ? 'text-[#86EFAC]' : 'text-ink-muted'}>
                        {vieSession.license.hwidBound ? t('hwidBoundLabel') : t('hwidReadyLabel')}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2.5 border-t border-white/[0.06] pt-2.5 text-[11px] text-ink-muted">
                    {t('vieNoKeyDesc')}
                  </p>
                )}

                <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-2.5 text-[11px]">
                  <span className="text-ink-muted">{activeInstanceName || '--'}:</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                      vieInstalled?.installed
                        ? 'bg-jade-soft text-[#86EFAC]'
                        : 'bg-white/[0.06] text-ink-muted'
                    }`}
                  >
                    {vieInstalled?.installed
                      ? `${t('vieInstalledLabel')} (${vieInstalled.filename})`
                      : t('vieNotInstalledLabel')}
                  </span>
                  {activeInstanceName && !canInstallToInstance && (
                    <span className="text-[10px] text-[#FCA5A5]">{t('vieFabricOnlyNotice')}</span>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="relative z-20 mt-5 space-y-2">
            {!vieSession?.authenticated ? (
              <MagneticButton
                soundType="boost"
                onClick={onLoginDiscord}
                disabled={vieBusy}
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-bronze/45 bg-bronze-soft px-4 text-[12.5px] font-semibold text-bronze-bright shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] transition-colors hover:bg-bronze/25 disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{t('vieLoginDiscord')}</span>
              </MagneticButton>
            ) : !vieSession.license?.hasKey ? (
              <MagneticButton
                soundType="boost"
                onClick={onClaimVieFree}
                disabled={vieBusy}
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-jade/40 bg-jade-soft px-4 text-[12.5px] font-semibold text-[#86EFAC] transition-colors hover:bg-jade/25 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                <span>{t('vieClaimFree')}</span>
              </MagneticButton>
            ) : (
              <MagneticButton
                soundType="boost"
                onClick={onInstallVieClient}
                disabled={vieBusy || !canInstallToInstance}
                className="vie-cta-sheen inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#E63535] to-[#C81E1E] px-4 text-[12.5px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24)] transition-all hover:from-[#EE3D3D] hover:to-[#D42222] disabled:opacity-45"
              >
                <Download className="h-4 w-4" />
                <span>
                  {vieInstalled?.installed ? t('vieReinstallClient') : t('vieInstallClient')}
                </span>
              </MagneticButton>
            )}

            <button
              onClick={() => void window.vieLauncher.openExternal('https://vieservices.top')}
              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-black/30 text-[11.5px] font-medium text-ink-secondary transition-colors hover:border-white/[0.18] hover:text-ink-primary"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{t('openWebsiteBtn')}</span>
            </button>
          </div>
        </InteractiveGlassCard>
      </div>
    </div>
  );
}
