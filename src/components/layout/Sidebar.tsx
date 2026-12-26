import React from 'react';
import { motion } from 'framer-motion';
import {
  Blocks,
  Gauge,
  Home,
  Layers,
  Settings,
  Shirt,
  Sparkles,
  Terminal,
  Users,
} from 'lucide-react';
import type { HardwareInfo, NavPage } from '@shared/types';
import { soundEngine } from '../../audio/soundEngine';
import { useI18n } from '../../i18n/I18nContext';
import type { TranslationKey } from '../../i18n/translations';

interface SidebarProps {
  activePage: NavPage;
  onSelectPage: (page: NavPage) => void;
  hw: HardwareInfo | null;
  instanceCount: number;
  accountCount: number;
}

interface NavGroup {
  labelKey: TranslationKey;
  items: Array<{
    id: NavPage;
    icon: React.ComponentType<{ className?: string }>;
    labelKey: TranslationKey;
    badge?: number;
    dot?: boolean;
  }>;
}

export function Sidebar({
  activePage,
  onSelectPage,
  hw,
  instanceCount,
  accountCount,
}: SidebarProps) {
  const { t } = useI18n();

  const groups: NavGroup[] = [
    {
      labelKey: 'groupPlay',
      items: [
        { id: 'home', icon: Home, labelKey: 'navHome' },
        { id: 'vie', icon: Sparkles, labelKey: 'navVieClient' },
        { id: 'instances', icon: Layers, labelKey: 'navInstances', badge: instanceCount },
        { id: 'mods', icon: Blocks, labelKey: 'navMods' },
      ],
    },
    {
      labelKey: 'groupCharacter',
      items: [
        { id: 'skins', icon: Shirt, labelKey: 'navSkins' },
        { id: 'accounts', icon: Users, labelKey: 'navAccounts', badge: accountCount },
      ],
    },
    {
      labelKey: 'groupSystem',
      items: [
        { id: 'boost', icon: Gauge, labelKey: 'navBoost', dot: Boolean(hw?.nativeActive || hw?.rustActive) },
        { id: 'console', icon: Terminal, labelKey: 'navConsole' },
        { id: 'settings', icon: Settings, labelKey: 'navSettings' },
      ],
    },
  ];

  return (
    <aside className="flex w-[196px] shrink-0 flex-col border-r border-white/[0.06] bg-[#0B0B10]/76 px-2.5 py-3 backdrop-blur-xl">
      <nav className="flex-1 space-y-5 overflow-y-auto">
        {groups.map((group) => (
          <div key={group.labelKey}>
            <div className="mb-1.5 px-2.5 text-[11px] font-medium text-ink-muted">
              {t(group.labelKey)}
            </div>
            <div className="space-y-0.5">
              {group.items.map(({ id, icon: Icon, labelKey, badge, dot }) => {
                const isActive = activePage === id;
                return (
                  <button
                    key={id}
                    onMouseEnter={() => soundEngine.playHover()}
                    onClick={() => {
                      if (!isActive) soundEngine.playTabSwitch();
                      onSelectPage(id);
                    }}
                    className={`group relative flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] transition-colors ${
                      isActive
                        ? 'font-semibold text-ink-primary'
                        : 'font-normal text-ink-secondary hover:bg-white/[0.04] hover:text-ink-primary'
                    }`}
                  >
                    {isActive && (
                      <>
                        <motion.div
                          layoutId="sidebarActiveBg"
                          transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                          className="absolute inset-0 rounded-lg bg-[#17171F]"
                        />
                        <motion.div
                          layoutId="sidebarActiveBar"
                          transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                          className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-gradient-to-b from-[#DC2626] to-[#D4A94E]"
                        />
                      </>
                    )}
                    <Icon
                      className={`relative z-10 h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 ${
                        isActive ? 'text-bronze' : 'text-ink-muted'
                      }`}
                    />
                    <span className="relative z-10 flex-1 truncate">{t(labelKey)}</span>
                    {typeof badge === 'number' && badge > 0 && (
                      <span className="relative z-10 rounded bg-line-subtle px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary">
                        {badge}
                      </span>
                    )}
                    {dot && (
                      <span className="vie-status-ping relative z-10 h-1.5 w-1.5 rounded-full bg-jade text-jade" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Clean clickable boost readiness indicator */}
      <button
        onClick={() => onSelectPage('boost')}
        className="mt-3 flex w-full items-center gap-2.5 rounded-lg border border-line-subtle bg-well px-2.5 py-2 text-left transition-colors hover:border-line hover:bg-surface-hover"
      >
        <Gauge className="h-3.5 w-3.5 shrink-0 text-jade" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 truncate text-[11px] font-medium text-ink-primary">
            <span className="truncate">{t('navBoost')}</span>
            <span className="vie-status-ping h-1.5 w-1.5 shrink-0 rounded-full bg-jade text-jade" />
          </div>
          <div className="truncate text-[10px] text-ink-muted">{t('boostReadyBadge')}</div>
        </div>
      </button>
    </aside>
  );
}
