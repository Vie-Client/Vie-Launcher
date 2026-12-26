import React, { useEffect, useRef, useState } from 'react';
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

interface AddAccountModalProps {
  open: boolean;
  onClose: () => void;
  onAdded: (account: AccountProfile) => void;
}

const TABS: Array<{ id: AccountType; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'microsoft', label: 'Microsoft', icon: ShieldCheck },
  { id: 'session_token', label: 'Session Token', icon: KeyRound },
  { id: 'authlib', label: 'Authlib / Ely.by', icon: Server },
  { id: 'offline', label: 'Cracked / Offline', icon: UserRound },
];

export function AddAccountModal({ open, onClose, onAdded }: AddAccountModalProps) {
  const [tab, setTab] = useState<AccountType>('microsoft');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Microsoft Device Flow
  const [msFlow, setMsFlow] = useState<MicrosoftDeviceFlow | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const pollRef = useRef<number | null>(null);

  // Session token
  const [sessionInput, setSessionInput] = useState('');

  // Authlib
  const [authServer, setAuthServer] = useState('https://authserver.ely.by/api/authlib-injector');
  const [authUser, setAuthUser] = useState('');
  const [authPass, setAuthPass] = useState('');

  // Offline
  const [offlineName, setOfflineName] = useState('');

  useEffect(() => {
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open && pollRef.current) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
      setMsFlow(null);
      setError('');
      setLoading(false);
    }
  }, [open]);

  const startMsLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const flow = await window.vieLauncher.startMicrosoftDeviceLogin();
      setMsFlow(flow);
      if (pollRef.current) window.clearInterval(pollRef.current);
      pollRef.current = window.setInterval(async () => {
        try {
          const res = await window.vieLauncher.pollMicrosoftDeviceLogin(flow.deviceCode);
          if (res.status === 'complete' && res.account) {
            if (pollRef.current) window.clearInterval(pollRef.current);
            pollRef.current = null;
            setLoading(false);
            setMsFlow(null);
            onAdded(res.account);
            onClose();
          } else if (res.status === 'error') {
            if (pollRef.current) window.clearInterval(pollRef.current);
            pollRef.current = null;
            setLoading(false);
            setError(res.error ?? 'Đăng nhập Microsoft thất bại.');
          }
        } catch {
          // keep polling briefly
        }
      }, Math.max(4, flow.interval) * 1000);
    } catch (err) {
      setLoading(false);
      setError(err instanceof Error ? err.message : 'Không thể khởi tạo đăng nhập Microsoft.');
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
      setError(err instanceof Error ? err.message : 'Token phiên không hợp lệ.');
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
      setError(err instanceof Error ? err.message : 'Đăng nhập Authlib thất bại.');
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
      setError(err instanceof Error ? err.message : 'Tên người chơi không hợp lệ.');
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className="relative w-full max-w-xl rounded-xl border border-line bg-[#141419] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-ink-primary">Thêm Tài Khoản / Alt</h2>
                <p className="text-xs text-ink-secondary">
                  Mọi phiên đăng nhập được mã hóa cục bộ an toàn bằng kho khóa hệ điều hành.
                </p>
              </div>
              <button
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary transition hover:bg-surface-hover hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 4 tabs */}
            <div className="mb-5 grid grid-cols-4 gap-1 rounded-xl border border-line bg-well p-1">
              {TABS.map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    onClick={() => {
                      setTab(id);
                      setError('');
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-bronze/40 bg-crimson/25 text-bronze-bright'
                        : 'border-transparent text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-crimson/40 bg-crimson/15 px-3.5 py-2.5 text-xs text-[#FFD5D2]">
                {error}
              </div>
            )}

            {tab === 'microsoft' && (
              <div className="space-y-4">
                {!msFlow ? (
                  <div className="rounded-xl border border-line bg-well p-5 text-center">
                    <ShieldCheck className="mx-auto mb-2.5 h-9 w-9 text-bronze" />
                    <p className="mb-4 text-sm text-ink-secondary">
                      Đăng nhập chính thức bằng mã thiết bị Microsoft OAuth2 (hỗ trợ Xbox Live & Minecraft Java).
                    </p>
                    <button
                      onClick={() => void startMsLogin()}
                      disabled={loading}
                      className="inline-flex items-center gap-2 rounded-xl bg-crimson px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-crimson-hover disabled:opacity-60"
                    >
                      {loading ? <LotusSpinner size={16} /> : <ShieldCheck className="h-4 w-4" />}
                      <span>Tạo Mã Đăng Nhập Microsoft</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4 rounded-xl border border-bronze/30 bg-well p-5 text-center">
                    <p className="text-xs text-ink-secondary">
                      Nhập mã bên dưới tại trang xác thực của Microsoft để hoàn tất đăng nhập:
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
                        className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface text-bronze transition hover:bg-bronze-soft"
                        title="Sao chép mã"
                      >
                        {copiedCode ? <Check className="h-4 w-4 text-[#6EE7B7]" /> : <Copy className="h-4 w-4" />}
                      </button>
                    </div>
                    <div className="flex items-center justify-center gap-3">
                      <button
                        onClick={() => void window.vieLauncher.openExternal(msFlow.verificationUri)}
                        className="inline-flex items-center gap-2 rounded-xl bg-bronze px-4 py-2 text-xs font-bold text-base transition hover:bg-bronze-bright"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Mở Trình Duyệt Xác Thực</span>
                      </button>
                      <div className="flex items-center gap-2 text-xs text-ink-secondary">
                        <LotusSpinner size={15} />
                        <span>Đang chờ xác nhận...</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'session_token' && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                    Minecraft Session Token (hỗ trợ JWT, JSON hoặc định dạng tên:uuid:token)
                  </label>
                  <textarea
                    rows={4}
                    value={sessionInput}
                    onChange={(e) => setSessionInput(e.target.value)}
                    placeholder="Dán access token Minecraft tại đây..."
                    className="w-full resize-none rounded-xl border border-line bg-well p-3 font-mono text-xs text-ink-primary placeholder:text-ink-muted focus:border-bronze focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={onClose}
                    className="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-medium text-ink-secondary transition hover:bg-surface-hover hover:text-ink-primary"
                  >
                    Hủy
                  </button>
                  <button
                    onClick={() => void handleSessionSubmit()}
                    disabled={loading || sessionInput.trim().length < 10}
                    className="inline-flex items-center gap-2 rounded-xl bg-crimson px-5 py-2 text-xs font-semibold text-white transition hover:bg-crimson-hover disabled:opacity-50"
                  >
                    {loading && <LotusSpinner size={14} />}
                    <span>Xác Thực & Thêm Alt</span>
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
                      className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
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
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">Địa chỉ máy chủ Authlib / Yggdrasil</label>
                  <input
                    value={authServer}
                    onChange={(e) => setAuthServer(e.target.value)}
                    className="w-full rounded-xl border border-line bg-well px-3 py-2 font-mono text-xs text-ink-primary focus:border-bronze focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">Email hoặc Tên đăng nhập</label>
                    <input
                      value={authUser}
                      onChange={(e) => setAuthUser(e.target.value)}
                      className="w-full rounded-xl border border-line bg-well px-3 py-2 text-xs text-ink-primary focus:border-bronze focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">Mật khẩu</label>
                    <input
                      type="password"
                      value={authPass}
                      onChange={(e) => setAuthPass(e.target.value)}
                      className="w-full rounded-xl border border-line bg-well px-3 py-2 text-xs text-ink-primary focus:border-bronze focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    onClick={onClose}
                    className="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-medium text-ink-secondary transition hover:bg-surface-hover hover:text-ink-primary"
                  >
                    Hủy
                  </button>
                  <button
                    onClick={() => void handleAuthlibSubmit()}
                    disabled={loading || !authUser.trim() || !authPass}
                    className="inline-flex items-center gap-2 rounded-xl bg-crimson px-5 py-2 text-xs font-semibold text-white transition hover:bg-crimson-hover disabled:opacity-50"
                  >
                    {loading && <LotusSpinner size={14} />}
                    <span>Đăng Nhập Máy Chủ</span>
                  </button>
                </div>
              </div>
            )}

            {tab === 'offline' && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                    Tên người chơi Offline / Cracked (3–16 ký tự, chữ/số/_)
                  </label>
                  <input
                    value={offlineName}
                    onChange={(e) => setOfflineName(e.target.value)}
                    placeholder="Ví dụ: ViePlayer"
                    maxLength={16}
                    onKeyDown={(e) => e.key === 'Enter' && void handleOfflineSubmit()}
                    className="w-full rounded-xl border border-line bg-well px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-bronze focus:outline-none"
                  />
                  <p className="mt-1.5 text-[11px] text-ink-muted">
                    Tự động sinh mã UUIDv3 chuẩn Minecraft OfflinePlayer để dùng trên máy chủ cục bộ hoặc cracked.
                  </p>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={onClose}
                    className="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-medium text-ink-secondary transition hover:bg-surface-hover hover:text-ink-primary"
                  >
                    Hủy
                  </button>
                  <button
                    onClick={() => void handleOfflineSubmit()}
                    disabled={loading || offlineName.trim().length < 3}
                    className="inline-flex items-center gap-2 rounded-xl bg-crimson px-5 py-2 text-xs font-semibold text-white transition hover:bg-crimson-hover disabled:opacity-50"
                  >
                    {loading && <LotusSpinner size={14} />}
                    <span>Tạo Tài Khoản Offline</span>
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
