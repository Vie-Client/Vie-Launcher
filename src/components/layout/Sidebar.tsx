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
        { id: 'boost', icon: Gauge, labelKey: 'navBoost' },
        { id: 'console', icon: Terminal, labelKey: 'navConsole' },
        { id: 'settings', icon: Settings, labelKey: 'navSettings' },
      ],
    },
  ];

  return (
    <aside className="flex w-[196px] shrink-0 flex-col border-r border-white/[0.07] bg-[#0B0B10]/74 px-2.5 py-3 backdrop-blur-2xl">
      <nav className="flex-1 space-y-5 overflow-y-auto">
        {groups.map((group) => (
          <div key={group.labelKey}>
            <div className="mb-1.5 px-2.5 text-[11px] font-medium text-ink-muted">
              {t(group.labelKey)}
            </div>
            <div className="space-y-0.5">
              {group.items.map(({ id, icon: Icon, labelKey, badge }) => {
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
                        : 'font-normal text-ink-secondary hover:bg-white/[0.045] hover:text-ink-primary'
                    }`}
                  >
                    {isActive && (
                      <>
                        <motion.div
                          layoutId="sidebarActiveBg"
                          transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                          className="absolute inset-0 rounded-lg border border-white/[0.08] bg-white/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                        />
                        <motion.div
                          layoutId="sidebarActiveBar"
                          transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                          className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-crimson"
                        />
                      </>
                    )}
                    <Icon
                      className={`relative z-10 h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 ${
                        isActive ? 'text-ink-primary' : 'text-ink-muted'
                      }`}
                    />
                    <span className="relative z-10 flex-1 truncate">{t(labelKey)}</span>
                    {typeof badge === 'number' && badge > 0 && (
                      <span className="relative z-10 rounded-md bg-white/[0.07] px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-secondary">
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Quiet macOS-style hardware status capsule at bottom of sidebar */}
      {hw && (
        <button
          onClick={() => {
            soundEngine.playClick();
            onSelectPage('boost');
          }}
          className="mt-3 flex w-full items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.035] px-2.5 py-2 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-colors hover:border-white/[0.14] hover:bg-white/[0.06]"
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-jade" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[11px] font-medium text-ink-primary">
              {hw.gpuName || t('navBoost')}
            </div>
            <div className="truncate font-mono text-[10px] text-ink-muted">
              {Math.round((hw.totalRamMb || 8192) / 1024)} GB RAM · {hw.physicalCores}C/{hw.logicalCores}T
            </div>
          </div>
        </button>
      )}
    </aside>
  );
}
