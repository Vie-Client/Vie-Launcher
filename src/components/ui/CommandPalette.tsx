import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Blocks,
  Cpu,
  Flame,
  Home,
  Layers,
  MemoryStick,
  Play,
  Search,
  Settings,
  Shirt,
  Terminal,
  UserRound,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { AccountProfile, InstanceConfig, NavPage } from '@shared/types';
import { soundEngine } from '../../audio/soundEngine';
import { useI18n } from '../../i18n/I18nContext';
import { getAccountTypeLabel } from '../../i18n/translations';

interface CommandAction {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  onRun: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  instances: InstanceConfig[];
  accounts: AccountProfile[];
  soundMuted: boolean;
  onNavigate: (page: NavPage) => void;
  onLaunchInstance: (instanceId: string) => void;
  onSwitchAccount: (accountId: string) => void;
  onTurboBoost: () => void;
  onInstallFpsPack: () => void;
  onTrimRam: () => void;
  onToggleSound: () => void;
}

export function CommandPalette({
  open,
  onClose,
  instances,
  accounts,
  soundMuted,
  onNavigate,
  onLaunchInstance,
  onSwitchAccount,
  onTurboBoost,
  onInstallFpsPack,
  onTrimRam,
  onToggleSound,
}: CommandPaletteProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      soundEngine.playModalOpen();
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const actions = useMemo<CommandAction[]>(() => {
    const list: CommandAction[] = [
      {
        id: 'act-turbo',
        group: t('cmdGroupQuick'),
        label: t('cmdTurboBoost'),
        hint: t('turboMode'),
        icon: Flame,
        onRun: onTurboBoost,
      },
      {
        id: 'act-fpspack',
        group: t('cmdGroupQuick'),
        label: t('cmdInstallFpsPack'),
        hint: t('cmdHintFpsMods'),
        icon: Blocks,
        onRun: onInstallFpsPack,
      },
      {
        id: 'act-trim',
        group: t('cmdGroupQuick'),
        label: t('cmdTrimRam'),
        icon: MemoryStick,
        onRun: onTrimRam,
      },
      {
        id: 'act-sound',
        group: t('cmdGroupQuick'),
        label: soundMuted ? t('cmdUnmuteSound') : t('cmdMuteSound'),
        icon: soundMuted ? Volume2 : VolumeX,
        onRun: onToggleSound,
      },
    ];

    for (const inst of instances) {
      list.push({
        id: `inst-${inst.id}`,
        group: t('cmdGroupInstances'),
        label: `${t('playNow')} · ${inst.name}`,
        hint: `${inst.mcVersion} · ${inst.loader}`,
        icon: Play,
        onRun: () => onLaunchInstance(inst.id),
      });
    }

    for (const acc of accounts) {
      list.push({
        id: `acc-${acc.id}`,
        group: t('cmdGroupAccounts'),
        label: acc.username,
        hint: acc.active ? t('activeLabel') : getAccountTypeLabel(acc.type, t),
        icon: UserRound,
        onRun: () => onSwitchAccount(acc.id),
      });
    }

    const navItems: Array<{ page: NavPage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
      { page: 'home', label: t('navHome'), icon: Home },
      { page: 'vie', label: t('navVie'), icon: Flame },
      { page: 'boost', label: t('navBoost'), icon: Zap },
      { page: 'instances', label: t('navInstances'), icon: Layers },
      { page: 'mods', label: t('navMods'), icon: Cpu },
      { page: 'skins', label: t('navSkins'), icon: Shirt },
      { page: 'accounts', label: t('navAccounts'), icon: UserRound },
      { page: 'console', label: t('navConsole'), icon: Terminal },
      { page: 'settings', label: t('navSettings'), icon: Settings },
    ];
    for (const item of navItems) {
      list.push({
        id: `nav-${item.page}`,
        group: t('cmdGroupNav'),
        label: item.label,
        icon: item.icon,
        onRun: () => onNavigate(item.page),
      });
    }
    return list;
  }, [
    accounts,
    instances,
    onInstallFpsPack,
    onLaunchInstance,
    onNavigate,
    onSwitchAccount,
    onToggleSound,
    onTrimRam,
    onTurboBoost,
    soundMuted,
    t,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        (a.hint?.toLowerCase().includes(q) ?? false),
    );
  }, [actions, query]);

  useEffect(() => {
    if (activeIdx >= filtered.length) {
      setActiveIdx(0);
    }
  }, [activeIdx, filtered.length]);

  const runSelected = (item: CommandAction | undefined) => {
    if (!item) return;
    soundEngine.playClick();
    onClose();
    item.onRun();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      soundEngine.playModalClose();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((prev) => {
        const next = filtered.length ? (prev + 1) % filtered.length : 0;
        soundEngine.playSliderTick(next / Math.max(1, filtered.length));
        return next;
      });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) => {
        const next = filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0;
        soundEngine.playSliderTick(next / Math.max(1, filtered.length));
        return next;
      });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      runSelected(filtered[activeIdx]);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-[70] flex items-start justify-center bg-black/65 px-4 pt-[12vh] backdrop-blur-md"
          onClick={() => {
            soundEngine.playModalClose();
            onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-line-strong bg-[#121217]/95 shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-line px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-ink-muted" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIdx(0);
                }}
                placeholder={t('cmdSearchPlaceholder')}
                className="w-full bg-transparent text-[13.5px] text-ink-primary placeholder:text-ink-muted focus:outline-none"
              />
              <kbd className="rounded border border-line bg-well px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                ESC
              </kbd>
            </div>

            <div className="max-h-[340px] overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <div className="py-10 text-center text-xs text-ink-muted">{t('cmdNoResults')}</div>
              ) : (
                filtered.map((item, idx) => {
                  const Icon = item.icon;
                  const active = idx === activeIdx;
                  return (
                    <button
                      key={item.id}
                      onMouseEnter={() => {
                        setActiveIdx(idx);
                        soundEngine.playHover();
                      }}
                      onClick={() => runSelected(item)}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors ${
                        active ? 'bg-crimson/20 text-ink-primary' : 'text-ink-secondary hover:bg-surface-hover'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-bronze-bright' : 'text-ink-muted'}`} />
                        <span className="truncate text-[12.5px] font-medium">{item.label}</span>
                      </div>
                      <div className="ml-3 flex shrink-0 items-center gap-2">
                        {item.hint && (
                          <span className="rounded bg-well px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                            {item.hint}
                          </span>
                        )}
                        <span className="text-[10px] text-ink-muted">{item.group}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
