import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Save, X } from 'lucide-react';
import type { BoostPreset, InstanceConfig, LoaderType, MinecraftVersionItem } from '@shared/types';
import { useI18n } from '../../i18n/I18nContext';

interface EditInstanceModalProps {
  instance: InstanceConfig | null;
  maxRamMb: number;
  onClose: () => void;
  onSaved: (updated: InstanceConfig) => void;
}

export function EditInstanceModal({
  instance,
  maxRamMb,
  onClose,
  onSaved,
}: EditInstanceModalProps) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [mcVersion, setMcVersion] = useState('1.21.11');
  const [loader, setLoader] = useState<LoaderType>('fabric');
  const [fabricVersion, setFabricVersion] = useState('');
  const [fabricList, setFabricList] = useState<string[]>([]);
  const [versions, setVersions] = useState<MinecraftVersionItem[]>([]);
  const [ramMb, setRamMb] = useState(4096);
  const [preset, setPreset] = useState<BoostPreset>('competitive');
  const [width, setWidth] = useState(1280);
  const [height, setHeight] = useState(720);
  const [customArgs, setCustomArgs] = useState('');
  const [iconVariant, setIconVariant] = useState<InstanceConfig['iconVariant']>('dragon');

  useEffect(() => {
    if (!instance) return;
    setName(instance.name);
    setMcVersion(instance.mcVersion);
    setLoader(instance.loader);
    setFabricVersion(instance.fabricVersion ?? '');
    setRamMb(instance.ramMb);
    setPreset(instance.boostPreset);
    setWidth(instance.resolutionWidth);
    setHeight(instance.resolutionHeight);
    setCustomArgs(instance.customJvmArgs);
    setIconVariant(instance.iconVariant);

    void window.vieLauncher.fetchMinecraftVersions().then(setVersions);
  }, [instance]);

  useEffect(() => {
    if (!instance || loader !== 'fabric') return;
    void window.vieLauncher.fetchFabricLoaders(mcVersion).then(setFabricList);
  }, [instance, mcVersion, loader]);

  const ramCap = Math.max(4096, Math.min(16384, Math.floor((maxRamMb - 2048) / 512) * 512));

  const handleSave = async () => {
    if (!instance || !name.trim()) return;
    const updated = await window.vieLauncher.updateInstance(instance.id, {
      name: name.trim(),
      mcVersion,
      loader,
      fabricVersion: loader === 'fabric' && fabricVersion ? fabricVersion : undefined,
      ramMb,
      boostPreset: preset,
      resolutionWidth: Math.max(640, width),
      resolutionHeight: Math.max(480, height),
      customJvmArgs: customArgs.trim(),
      iconVariant,
    });
    onSaved(updated);
    onClose();
  };

  return (
    <AnimatePresence>
      {instance && (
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
            className="panel w-full max-w-xl rounded-2xl p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[16px] font-bold text-ink-primary">{t('modalEditTitle')}</h2>
              <button
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">{t('modalFieldName')}</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-line bg-well px-3 py-2 text-xs text-ink-primary placeholder:text-ink-muted focus:border-bronze focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">{t('modalFieldMcVersion')}</label>
                  <select
                    value={mcVersion}
                    onChange={(e) => setMcVersion(e.target.value)}
                    className="w-full rounded-lg border border-line bg-well px-3 py-2 text-xs text-ink-primary focus:border-bronze focus:outline-none"
                  >
                    {(versions.length > 0 ? versions.map((v) => v.id) : [mcVersion, '1.21.11', '1.21.4', '1.21.1', '1.20.4']).map((v) => (
                      <option key={v} value={v} className="bg-surface text-ink-primary">
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                {loader === 'fabric' && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">{t('modalFieldFabricVersion')}</label>
                    <select
                      value={fabricVersion}
                      onChange={(e) => setFabricVersion(e.target.value)}
                      className="w-full rounded-lg border border-line bg-well px-3 py-2 text-xs text-ink-primary focus:border-bronze focus:outline-none"
                    >
                      <option value="" className="bg-surface text-ink-primary">{t('modalAutoLatest')}</option>
                      {fabricList.map((fv) => (
                        <option key={fv} value={fv} className="bg-surface text-ink-primary">{fv}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <div className="mb-1.5 flex justify-between text-xs">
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

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">{t('perfModeLabel')}</label>
                  <select
                    value={preset}
                    onChange={(e) => setPreset(e.target.value as BoostPreset)}
                    className="w-full rounded-lg border border-line bg-well px-2.5 py-2 text-xs text-ink-primary focus:border-bronze focus:outline-none"
                  >
                    <option value="turbo" className="bg-surface text-ink-primary">{t('turboMode')}</option>
                    <option value="competitive" className="bg-surface text-ink-primary">{t('competitiveMode')}</option>
                    <option value="balanced" className="bg-surface text-ink-primary">{t('balancedMode')}</option>
                    <option value="low_end" className="bg-surface text-ink-primary">{t('lowEndMode')}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">{t('modalFieldWidth')}</label>
                  <input
                    type="number"
                    value={width}
                    onChange={(e) => setWidth(Number(e.target.value))}
                    className="w-full rounded-lg border border-line bg-well px-3 py-2 font-mono text-xs text-ink-primary focus:border-bronze focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">{t('modalFieldHeight')}</label>
                  <input
                    type="number"
                    value={height}
                    onChange={(e) => setHeight(Number(e.target.value))}
                    className="w-full rounded-lg border border-line bg-well px-3 py-2 font-mono text-xs text-ink-primary focus:border-bronze focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">{t('modalFieldCustomJvm')}</label>
                <input
                  value={customArgs}
                  onChange={(e) => setCustomArgs(e.target.value)}
                  placeholder="-Dfoo=bar"
                  className="w-full rounded-lg border border-line bg-well px-3 py-2 font-mono text-xs text-ink-primary placeholder:text-ink-muted focus:border-bronze focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={onClose}
                  className="rounded-lg border border-line bg-well px-4 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary"
                >
                  {t('cancelBtn')}
                </button>
                <button
                  onClick={() => void handleSave()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-crimson px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-crimson-hover"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{t('saveBtn')}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
