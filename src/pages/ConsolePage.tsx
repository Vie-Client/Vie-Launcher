import React, { useEffect, useRef, useState } from 'react';
import { Copy, Terminal, Trash2 } from 'lucide-react';
import type { ConsoleLine } from '@shared/types';
import { useI18n } from '../i18n/I18nContext';

interface ConsolePageProps {
  lines: ConsoleLine[];
  onClear: () => void;
  onNotify: (msg: string) => void;
}

export function ConsolePage({ lines, onClear, onNotify }: ConsolePageProps) {
  const { t } = useI18n();
  const [filter, setFilter] = useState<'all' | 'info' | 'warn' | 'error'>('all');
  const [autoScroll, setAutoScroll] = useState(true);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const visible = lines.filter((l) => {
    if (filter === 'all') return true;
    if (filter === 'info') return l.level === 'info' || l.level === 'system';
    return l.level === filter;
  });

  useEffect(() => {
    if (autoScroll) {
      bottomRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [visible.length, autoScroll]);

  const handleCopySafe = async () => {
    const raw = lines.map((l) => `[${l.timestamp}] [${l.level.toUpperCase()}] ${l.text}`).join('\n');
    const safe = await window.vieLauncher.sanitizeLogText(raw);
    await navigator.clipboard.writeText(safe);
    onNotify(t('copiedSafeLog'));
  };

  return (
    <div className="flex h-full flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-ink-primary">{t('consoleTitle')}</h1>
          <p className="text-[12px] text-ink-secondary">{t('consoleSub')}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => void handleCopySafe()}
            disabled={lines.length === 0}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-crimson px-3.5 text-xs font-semibold text-white hover:bg-crimson-hover disabled:opacity-45"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{t('copySafeLog')}</span>
          </button>
          <button
            onClick={onClear}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink-secondary hover:text-ink-primary"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{t('clearLog')}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex rounded-lg border border-line bg-well p-0.5">
          {(
            [
              { id: 'all', label: t('filterAll') },
              { id: 'info', label: t('filterInfo') },
              { id: 'warn', label: t('filterWarn') },
              { id: 'error', label: t('filterError') },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                filter === f.id ? 'bg-surface-hover text-ink-primary' : 'text-ink-muted hover:text-ink-secondary'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
          <input
            type="checkbox"
            checked={autoScroll}
            onChange={(e) => setAutoScroll(e.target.checked)}
            className="accent-crimson"
          />
          <span>{t('autoScroll')}</span>
        </label>
      </div>

      <div className="panel-inset min-h-0 flex-1 overflow-auto rounded-xl p-4 font-mono text-[12px] leading-relaxed">
        {visible.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center font-sans">
            <Terminal className="mb-2 h-7 w-7 text-ink-muted" />
            <div className="text-[13px] font-medium text-ink-primary">{t('emptyConsole')}</div>
            <div className="mt-1 text-[12px] text-ink-muted">{t('emptyConsoleDesc')}</div>
          </div>
        ) : (
          visible.map((line) => (
            <div key={line.id} className="flex gap-3 py-0.5">
              <span className="shrink-0 text-ink-muted">{line.timestamp}</span>
              <span
                className={
                  line.level === 'error'
                    ? 'text-[#FCA5A5]'
                    : line.level === 'warn'
                      ? 'text-bronze-bright'
                      : line.level === 'system'
                        ? 'text-[#6EE7B7]'
                        : 'text-ink-primary/90'
                }
              >
                {line.text}
              </span>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
