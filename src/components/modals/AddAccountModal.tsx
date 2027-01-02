import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Server,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import type { AccountProfile, AccountType, MicrosoftDeviceFlow } from '@shared/types';
import { LotusSpinner } from '../heritage/VietnameseMotifs';
import { useI18n } from '../../i18n/I18nContext';
import type { TranslationKey } from '../../i18n/translations';

interface AddAccountModalProps {
  open: boolean;
  initialTab?: AccountType;
  onClose: () => void;
  onAdded: (account: AccountProfile) => void;
}

const TABS: Array<{ id: AccountType; labelKey: TranslationKey; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'microsoft', labelKey: 'accountTypeMicrosoft', icon: ShieldCheck },
  { id: 'session_token', labelKey: 'accountTypeSession', icon: KeyRound },
  { id: 'authlib', labelKey: 'accountTypeAuthlib', icon: Server },
  { id: 'offline', labelKey: 'accountTypeOffline', icon: UserRound },
];

function formatIpcError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const cleaned = raw
    .replace(/^Error invoking remote method '[^']+':\s*/i, '')
    .replace(/^Error:\s*/i, '')
    .trim();
  return cleaned || fallback;
}

export function AddAccountModal({ open, initialTab = 'microsoft', onClose, onAdded }: AddAccountModalProps) {
  const { t } = useI18n();
  const [tab, setTab] = useState<AccountType>(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Microsoft Device Flow
  const [msFlow, setMsFlow] = useState<MicrosoftDeviceFlow | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const pollTimerRef = useRef<number | null>(null);
  const pollEpochRef = useRef<number>(0);

  // Session token
  const [sessionInput, setSessionInput] = useState('');

  // Authlib
  const [authServer, setAuthServer] = useState('https://authserver.ely.by/api/authlib-injector');
  const [authUser, setAuthUser] = useState('');
  const [authPass, setAuthPass] = useState('');

  // Offline
  const [offlineName, setOfflineName] = useState('');

  const stopMsPolling = useCallback(() => {
    pollEpochRef.current += 1;
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setError('');
    } else {
      stopMsPolling();
      setMsFlow(null);
      setError('');
      setLoading(false);
    }
  }, [open, initialTab, stopMsPolling]);

  useEffect(() => {
    return () => {
      stopMsPolling();
    };
  }, [stopMsPolling]);

  const handleTabSwitch = (nextTab: AccountType) => {
    if (nextTab !== tab) {
      stopMsPolling();
      setMsFlow(null);
      setLoading(false);
      setError('');
      setTab(nextTab);
    }
  };

  const startMsInteractive = async () => {
    stopMsPolling();
    setMsFlow(null);
    setError('');
    setLoading(true);
    try {
      const acc = await window.vieLauncher.loginMicrosoftInteractive();
      onAdded(acc);
      onClose();
    } catch (err) {
      setError(formatIpcError(err, t('authMsFailed')));
    } finally {
      setLoading(false);
    }
  };

  const startMsDeviceLogin = async () => {
    stopMsPolling();
    setError('');
    setLoading(true);
    try {
      const flow = await window.vieLauncher.startMicrosoftDeviceLogin();
      setMsFlow(flow);
      const epoch = ++pollEpochRef.current;
      const expiresAt = Date.now() + Math.max(60, flow.expiresIn) * 1000;
      let intervalSec = Math.max(5, flow.interval);

      const scheduleNext = () => {
        if (pollEpochRef.current !== epoch) return;
        if (Date.now() >= expiresAt) {
          setLoading(false);
          setMsFlow(null);
          setError(t('authMsExpired'));
          return;
        }
        pollTimerRef.current = window.setTimeout(async () => {
          if (pollEpochRef.current !== epoch) return;
          try {
            const res = await window.vieLauncher.pollMicrosoftDeviceLogin(flow.deviceCode);
            if (pollEpochRef.current !== epoch) return;
            if (res.status === 'complete' && res.account) {
              stopMsPolling();
              setLoading(false);
              setMsFlow(null);
              onAdded(res.account);
              onClose();
              return;
            }
            if (res.status === 'error') {
              stopMsPolling();
              setLoading(false);
              setMsFlow(null);
              setError(res.error ?? t('authMsFailed'));
              return;
            }
            if (res.slowDown) {
              intervalSec = Math.min(30, intervalSec + 5);
            }
          } catch {
            // Keep polling on transient network errors until expiresAt
          }
          scheduleNext();
        }, intervalSec * 1000);
      };

      scheduleNext();
    } catch (err) {
      setLoading(false);
      setError(formatIpcError(err, t('authMsStartFailed')));
    }
  };

  const handleSessionSubmit = async () => {
    setError('');
    setLoading(true);
    try {
      const acc = await window.vieLauncher.addSessionTokenAccount(sessionInput);
      setSessionInput('');
      onAdded(acc);
      onClose();
    } catch (err) {
      setError(formatIpcError(err, t('authSessionInvalid')));
    } finally {
      setLoading(false);
    }
  };

  const handleAuthlibSubmit = async () => {
    setError('');
    setLoading(true);
    try {
      const acc = await window.vieLauncher.addAuthlibAccount(authServer, authUser, authPass);
      setAuthPass('');
      onAdded(acc);
      onClose();
    } catch (err) {
      setError(formatIpcError(err, t('authAuthlibFailed')));
    } finally {
      setLoading(false);
    }
  };

  const handleOfflineSubmit = async () => {
    setError('');
    setLoading(true);
    try {
      const acc = await window.vieLauncher.addOfflineAccount(offlineName);
      setOfflineName('');
      onAdded(acc);
      onClose();
    } catch (err) {
      setError(formatIpcError(err, t('authOfflineInvalid')));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xl"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="panel relative w-full max-w-xl rounded-2xl p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-[16px] font-bold text-ink-primary">{t('addAccount')}</h2>
                <p className="text-xs text-ink-secondary">{t('accountsSecurityNote')}</p>
              </div>
              <button
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 4 tabs with Apple sliding glass pill */}
            <div className="mb-4 grid grid-cols-4 gap-1 rounded-xl border border-white/[0.08] bg-black/35 p-1">
              {TABS.map(({ id, labelKey, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    onClick={() => handleTabSwitch(id)}
                    className={`relative flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[11.5px] font-semibold transition-colors ${
                      active ? 'text-ink-primary' : 'text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="addAccountTabPill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                    <span className="relative z-10 truncate">{t(labelKey)}</span>
                  </button>
                );
              })}
            </div>

            {error && (
              <div className="mb-4 rounded-lg border border-crimson/40 bg-crimson-soft px-3.5 py-2 text-xs text-[#FCA5A5]">
                {error}
              </div>
            )}

            {tab === 'microsoft' && (
              <div className="space-y-4">
                {!msFlow ? (
                  <div className="rounded-lg border border-line bg-well p-5 text-center">
                    <ShieldCheck className="mx-auto mb-2.5 h-8 w-8 text-bronze" />
                    <p className="mb-4 text-xs text-ink-secondary">
                      {t('authMsIntro')}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        onClick={() => void startMsInteractive()}
                        disabled={loading}
                        className="inline-flex items-center gap-2 rounded-lg bg-crimson px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-crimson-hover disabled:opacity-60"
                      >
                        {loading ? <LotusSpinner size={15} /> : <ShieldCheck className="h-4 w-4" />}
                        <span>{t('authMsBrowserBtn')}</span>
                      </button>
                      <button
                        onClick={() => void startMsDeviceLogin()}
                        disabled={loading}
                        className="inline-flex items-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.06] px-4 py-2 text-xs font-medium text-ink-primary transition-colors hover:bg-white/[0.12] disabled:opacity-60"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>{t('authMsGenerateBtn')}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4 rounded-lg border border-bronze/30 bg-well p-5 text-center">
                    <p className="text-xs text-ink-secondary">
                      {t('authMsEnterCode')}
                    </p>
                    <div className="flex items-center justify-center gap-2">
                      <span className="rounded-lg border border-bronze/35 bg-surface px-4 py-2 font-mono text-2xl font-bold tracking-[0.2em] text-bronze-bright">
                        {msFlow.userCode}
                      </span>
                      <button
                        onClick={() => {
                          void navigator.clipboard.writeText(msFlow.userCode);
                          setCopiedCode(true);
                          setTimeout(() => setCopiedCode(false), 1800);
                        }}
                        className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface text-bronze transition-colors hover:bg-bronze-soft"
                        title={t('copyBtn')}
                      >
                        {copiedCode ? <Check className="h-4 w-4 text-[#86EFAC]" /> : <Copy className="h-4 w-4" />}
                      </button>
                    </div>
                    <div className="flex items-center justify-center gap-3">
                      <button
                        onClick={() => void window.vieLauncher.openExternal(msFlow.verificationUri)}
                        className="inline-flex items-center gap-2 rounded-lg bg-bronze px-4 py-2 text-xs font-semibold text-base transition-colors hover:bg-bronze-bright"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>{t('authMsOpenPage')}</span>
                      </button>
                      <div className="flex items-center gap-2 text-xs text-ink-secondary">
                        <LotusSpinner size={15} />
                        <span>{t('authMsWaiting')}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'session_token' && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
                    {t('authSessionLabel')}
                  </label>
                  <textarea
                    rows={4}
                    value={sessionInput}
                    onChange={(e) => setSessionInput(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && sessionInput.trim().length >= 10 && !loading) {
                        void handleSessionSubmit();
                      }
                    }}
                    placeholder={t('authSessionPlaceholder')}
                    className="w-full resize-none rounded-lg border border-line bg-well p-3 font-mono text-xs text-ink-primary placeholder:text-ink-muted focus:border-bronze focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={onClose}
                    className="rounded-lg border border-line bg-well px-4 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary"
                  >
                    {t('cancelBtn')}
                  </button>
                  <button
                    onClick={() => void handleSessionSubmit()}
                    disabled={loading || sessionInput.trim().length < 10}
                    className="inline-flex items-center gap-2 rounded-lg bg-crimson px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-crimson-hover disabled:opacity-50"
                  >
                    {loading && <LotusSpinner size={14} />}
                    <span>{t('authSessionSubmit')}</span>
                  </button>
                </div>
              </div>
            )}

            {tab === 'authlib' && (
              <div className="space-y-3.5">
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: 'Ely.by', url: 'https://authserver.ely.by/api/authlib-injector' },
                    { label: 'LittleSkin', url: 'https://littleskin.cn/api/yggdrasil' },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      onClick={() => setAuthServer(preset.url)}
                      className={`rounded-md border px-3 py-1 text-[11px] font-semibold transition-colors ${
                        authServer === preset.url
                          ? 'border-bronze/50 bg-bronze-soft text-bronze-bright'
                          : 'border-line bg-well text-ink-secondary hover:bg-surface-hover hover:text-ink-primary'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">
                    {t('authAuthlibUrlLabel')}
                  </label>
                  <input
                    value={authServer}
                    onChange={(e) => setAuthServer(e.target.value)}
                    className="w-full rounded-lg border border-line bg-well px-3 py-2 font-mono text-xs text-ink-primary focus:border-bronze focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">
                      {t('authAuthlibUserLabel')}
                    </label>
                    <input
                      value={authUser}
                      onChange={(e) => setAuthUser(e.target.value)}
                      className="w-full rounded-lg border border-line bg-well px-3 py-2 text-xs text-ink-primary focus:border-bronze focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">
                      {t('authAuthlibPassLabel')}
                    </label>
                    <input
                      type="password"
                      value={authPass}
                      onChange={(e) => setAuthPass(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && authUser.trim() && authPass && !loading) {
                          void handleAuthlibSubmit();
                        }
                      }}
                      className="w-full rounded-lg border border-line bg-well px-3 py-2 text-xs text-ink-primary focus:border-bronze focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    onClick={onClose}
                    className="rounded-lg border border-line bg-well px-4 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary"
                  >
                    {t('cancelBtn')}
                  </button>
                  <button
                    onClick={() => void handleAuthlibSubmit()}
                    disabled={loading || !authUser.trim() || !authPass}
                    className="inline-flex items-center gap-2 rounded-lg bg-crimson px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-crimson-hover disabled:opacity-50"
                  >
                    {loading && <LotusSpinner size={14} />}
                    <span>{t('authAuthlibSubmit')}</span>
                  </button>
                </div>
              </div>
            )}

            {tab === 'offline' && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
                    {t('authOfflineLabel')}
                  </label>
                  <input
                    value={offlineName}
                    onChange={(e) => setOfflineName(e.target.value)}
                    placeholder={t('authOfflinePlaceholder')}
                    maxLength={16}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && offlineName.trim().length >= 3 && !loading) {
                        void handleOfflineSubmit();
                      }
                    }}
                    className="w-full rounded-lg border border-line bg-well px-3 py-2 text-xs text-ink-primary placeholder:text-ink-muted focus:border-bronze focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={onClose}
                    className="rounded-lg border border-line bg-well px-4 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary"
                  >
                    {t('cancelBtn')}
                  </button>
                  <button
                    onClick={() => void handleOfflineSubmit()}
                    disabled={loading || offlineName.trim().length < 3}
                    className="inline-flex items-center gap-2 rounded-lg bg-crimson px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-crimson-hover disabled:opacity-50"
                  >
                    {loading && <LotusSpinner size={14} />}
                    <span>{t('addAccount')}</span>
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
