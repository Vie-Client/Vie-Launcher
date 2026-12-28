import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Blocks, Cpu, Plus, X } from 'lucide-react';
import type { BoostPreset, InstanceConfig, LoaderType, MinecraftVersionItem } from '@shared/types';
import { LotusSpinner } from '../heritage/VietnameseMotifs';
import { useI18n } from '../../i18n/I18nContext';

interface CreateInstanceModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (instance: InstanceConfig) => void;
  maxRamMb: number;
}

export function CreateInstanceModal({ open, onClose, onCreated, maxRamMb }: CreateInstanceModalProps) {
  const { t } = useI18n();
  const [name, setName] = useState('Vie 1.21.11');
  const [mcVersion, setMcVersion] = useState('1.21.11');
  const [versions, setVersions] = useState<MinecraftVersionItem[]>([]);
  const [loader, setLoader] = useState<LoaderType>('fabric');
  const [ramMb, setRamMb] = useState(4096);
  const [preset, setPreset] = useState<BoostPreset>('competitive');
  const [installFpsPack, setInstallFpsPack] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    void window.vieLauncher.fetchMinecraftVersions().then((list) => {
      if (list.length > 0) {
        setVersions(list);
        if (!list.some((v) => v.id === mcVersion)) {
          setMcVersion(list[0].id);
        }
      }
    });
  }, [open, mcVersion]);

  const handleSubmit = async () => {
    if (!name.trim()) {
      setError(t('modalErrEmptyName'));
      return;
    }
    setError('');
    setLoading(true);
    try {
      const created = await window.vieLauncher.createInstance({
        name: name.trim(),
        mcVersion,
        loader,
        ramMb,
        boostPreset: preset,
        installFpsPack: loader === 'fabric' && installFpsPack,
        iconVariant: loader === 'fabric' ? 'dragon' : 'drum',
      });
      onCreated(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('modalErrCreateFailed'));
    } finally {
      setLoading(false);
    }
  };

  const ramCap = Math.max(4096, Math.min(16384, Math.floor((maxRamMb - 2048) / 512) * 512));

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
            className="panel w-full max-w-lg rounded-2xl p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-[16px] font-bold text-ink-primary">{t('modalCreateTitle')}</h2>
                <p className="text-xs text-ink-secondary">{t('modalCreateSub')}</p>
              </div>
              <button
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-lg border border-crimson/40 bg-crimson-soft px-3 py-2 text-xs text-[#FCA5A5]">
                {error}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">{t('modalFieldName')}</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-line bg-well px-3 py-2 text-xs text-ink-primary placeholder:text-ink-muted focus:border-bronze focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">{t('modalFieldMcVersion')}</label>
                  <select
                    value={mcVersion}
                    onChange={(e) => setMcVersion(e.target.value)}
                    className="w-full rounded-lg border border-line bg-well px-3 py-2 text-xs text-ink-primary focus:border-bronze focus:outline-none"
                  >
                    {(versions.length > 0
                      ? versions.map((v) => v.id)
                      : ['1.21.11', '1.21.4', '1.21.1', '1.20.4', '1.20.1']
                    ).map((id) => (
                      <option key={id} value={id} className="bg-surface text-ink-primary">
                        {id}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">{t('modalFieldLoader')}</label>
                  <div className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-well p-1">
                    {(['fabric', 'vanilla'] as LoaderType[]).map((l) => (
                      <button
                        key={l}
                        onClick={() => setLoader(l)}
                        className={`rounded-md py-1.5 text-xs font-semibold capitalize transition-colors ${
                          loader === l ? 'bg-crimson text-white' : 'text-ink-secondary hover:text-ink-primary'
                        }`}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-ink-secondary">{t('modalFieldRam')}</span>
                  <span className="font-mono font-semibold text-bronze-bright">{ramMb} MB</span>
                </div>
                <input
                  type="range"
                  min={2048}
                  max={ramCap}
                  step={512}
                  value={Math.min(ramMb, ramCap)}
                  onChange={(e) => setRamMb(Number(e.target.value))}
                  className="vie-slider w-full"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-ink-secondary">{t('perfModeLabel')}</label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      { id: 'turbo', label: t('turboMode') },
                      { id: 'competitive', label: t('competitiveMode') },
                      { id: 'balanced', label: t('balancedMode') },
                      { id: 'low_end', label: t('lowEndMode') },
                    ] as Array<{ id: BoostPreset; label: string }>
                  ).map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setPreset(p.id)}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[11px] font-semibold transition-colors ${
                        preset === p.id
                          ? 'border-bronze/55 bg-bronze-soft text-bronze-bright'
                          : 'border-line bg-well text-ink-secondary hover:bg-surface-hover hover:text-ink-primary'
                      }`}
                    >
                      <Cpu className="h-3 w-3 shrink-0" />
                      <span className="truncate">{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {loader === 'fabric' && (
                <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-line bg-well p-3">
                  <input
                    type="checkbox"
                    checked={installFpsPack}
                    onChange={(e) => setInstallFpsPack(e.target.checked)}
                    className="h-4 w-4 accent-[#16A34A]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                      <Blocks className="h-3.5 w-3.5 text-jade" />
                      <span>{t('modalAutoFpsPack')}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-muted">{t('modalAutoFpsPackSub')}</p>
                  </div>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={onClose}
                  className="rounded-lg border border-line bg-well px-4 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary"
                >
                  {t('cancelBtn')}
                </button>
                <button
                  onClick={() => void handleSubmit()}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-crimson px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-crimson-hover disabled:opacity-60"
                >
                  {loading ? <LotusSpinner size={14} /> : <Plus className="h-3.5 w-3.5" />}
                  <span>{t('createInstance')}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
