import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Command, Minus, Plus, Square, UserRound, Volume2, VolumeX, X } from 'lucide-react';
import type { AccountProfile, LanguageCode } from '@shared/types';
import { soundEngine } from '../../audio/soundEngine';
import { VieMark } from '../heritage/VietnameseMotifs';
import { useI18n } from '../../i18n/I18nContext';
import { getAccountTypeLabel } from '../../i18n/translations';

interface TitleBarProps {
  accounts: AccountProfile[];
  activeAccount: AccountProfile | null;
  language: LanguageCode;
  soundMuted?: boolean;
  onToggleSound?: () => void;
  onOpenCommandPalette?: () => void;
  onToggleLanguage: () => void;
  onSelectAccount: (id: string) => void;
  onOpenAddAccount: () => void;
  onManageAccounts: () => void;
}

export function TitleBar({
  accounts,
  activeAccount,
  language,
  soundMuted = false,
  onToggleSound,
  onOpenCommandPalette,
  onToggleLanguage,
  onSelectAccount,
  onOpenAddAccount,
  onManageAccounts,
}: TitleBarProps) {
  const { t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  return (
    <header className="drag-region flex h-10 shrink-0 items-center justify-between border-b border-white/[0.07] bg-[#0B0B10]/78 pl-3.5 pr-0 backdrop-blur-2xl">
      {/* Left: Open-form VieMark + wordmark */}
      <div className="flex items-center gap-2">
        <VieMark size={20} />
        <span className="text-[13px] font-semibold tracking-tight text-ink-primary">
          Vie Launcher
        </span>
      </div>

      {/* Right: Spotlight Search + Sound + Account Switcher + Language + Window Controls */}
      <div className="no-drag flex h-full items-center">
        {onOpenCommandPalette && (
          <button
            onClick={() => {
              soundEngine.playClick();
              onOpenCommandPalette();
            }}
            className="mr-1.5 flex h-7 items-center gap-1.5 rounded-md border border-line bg-surface px-2 text-[11px] font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary"
            title="Ctrl+K"
          >
            <Command className="h-3 w-3 text-ink-muted" />
            <span className="font-mono text-[10px]">Ctrl+K</span>
          </button>
        )}
        {onToggleSound && (
          <button
            onClick={() => {
              onToggleSound();
            }}
            className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-md border border-line bg-surface text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary"
            title={soundMuted ? t('cmdUnmuteSound') : t('cmdMuteSound')}
          >
            {soundMuted ? <VolumeX className="h-3.5 w-3.5 text-ink-muted" /> : <Volume2 className="h-3.5 w-3.5 text-bronze" />}
          </button>
        )}
        <div ref={menuRef} className="relative mr-2">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex h-7 items-center gap-2 rounded-md border border-line bg-surface px-2 text-xs text-ink-primary transition-colors hover:border-line-strong hover:bg-surface-hover"
          >
            {activeAccount ? (
              <img
                key={activeAccount.id}
                src={activeAccount.avatarUrl}
                alt={activeAccount.username}
                className="h-4 w-4 rounded-[3px] object-cover"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            ) : (
              <UserRound className="h-3.5 w-3.5 text-ink-muted" />
            )}
            <span className="max-w-[128px] truncate text-[12px] font-medium">
              {activeAccount ? activeAccount.username : t('noAccount')}
            </span>
            <ChevronDown className="h-3 w-3 text-ink-muted" />
          </button>

          <AnimatePresence>
            {menuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 3, scale: 0.98 }}
                transition={{ duration: 0.14 }}
                className="panel absolute right-0 top-9 z-50 w-60 rounded-xl p-1.5 shadow-2xl"
              >
                <div className="px-2.5 py-1.5 text-[11px] font-medium text-ink-muted">
                  {t('navAccounts')}
                </div>
                <div className="max-h-56 space-y-0.5 overflow-y-auto">
                  {accounts.length === 0 ? (
                    <div className="px-2.5 py-2 text-xs text-ink-secondary">{t('noAccount')}</div>
                  ) : (
                    accounts.map((acc) => (
                      <button
                        key={acc.id}
                        onClick={() => {
                          onSelectAccount(acc.id);
                          setMenuOpen(false);
                        }}
                        className="surface-row flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left"
                      >
                        <img
                          src={acc.avatarUrl}
                          alt={acc.username}
                          className="h-6 w-6 rounded-[4px] bg-well object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12px] font-medium text-ink-primary">
                            {acc.username}
                          </div>
                          <div className="text-[10px] text-ink-muted">
                            {getAccountTypeLabel(acc.type, t)}
                          </div>
                        </div>
                        {acc.active && <Check className="h-3.5 w-3.5 shrink-0 text-jade" />}
                      </button>
                    ))
                  )}
                </div>
                <div className="my-1 h-px bg-line-subtle" />
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenAddAccount();
                  }}
                  className="surface-row flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-bronze hover:text-bronze-bright"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t('addAccount')}</span>
                </button>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    onManageAccounts();
                  }}
                  className="surface-row flex w-full items-center rounded-lg px-2.5 py-1.5 text-xs text-ink-secondary hover:text-ink-primary"
                >
                  <span>{t('accountsTitle')}</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <button
          onClick={onToggleLanguage}
          className="mr-1.5 flex h-7 items-center rounded-md border border-line bg-surface px-2 text-[11px] font-semibold text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary"
          title={t('languageLabel')}
        >
          {language === 'vi' ? 'VI' : 'EN'}
        </button>

        <button
          onClick={() => void window.vieLauncher.minimizeWindow()}
          className="flex h-10 w-11 items-center justify-center text-ink-secondary transition-colors hover:bg-white/[0.06] hover:text-ink-primary"
          aria-label={t('winMinimizeAria')}
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => void window.vieLauncher.maximizeWindow()}
          className="flex h-10 w-11 items-center justify-center text-ink-secondary transition-colors hover:bg-white/[0.06] hover:text-ink-primary"
          aria-label={t('winMaximizeAria')}
        >
          <Square className="h-3 w-3" />
        </button>
        <button
          onClick={() => void window.vieLauncher.closeWindow()}
          className="flex h-10 w-11 items-center justify-center text-ink-secondary transition-colors hover:bg-crimson hover:text-white"
          aria-label={t('winCloseAria')}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
