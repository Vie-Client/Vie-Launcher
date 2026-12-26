import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Save, X } from 'lucide-react';
import type { BoostPreset, InstanceConfig, LoaderType, MinecraftVersionItem } from '@shared/types';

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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className="w-full max-w-xl rounded-xl border border-line bg-[#141419] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-ink-primary">Chỉnh Sửa Hồ Sơ Game</h2>
              <button
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary transition hover:bg-surface-hover hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">Tên hồ sơ</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-line bg-well px-3 py-2 text-xs text-ink-primary placeholder:text-ink-muted focus:border-bronze focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">Phiên bản Minecraft</label>
                  <select
                    value={mcVersion}
                    onChange={(e) => setMcVersion(e.target.value)}
                    className="w-full rounded-xl border border-line bg-well px-3 py-2 text-xs text-ink-primary focus:border-bronze focus:outline-none"
                  >
                    {(versions.length > 0 ? versions.map((v) => v.id) : [mcVersion, '1.21.11', '1.21.4', '1.21.1', '1.20.4']).map((v) => (
                      <option key={v} value={v} className="bg-[#141419] text-ink-primary">
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">Bộ nạp (Loader)</label>
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-well p-1">
                    {(['fabric', 'vanilla'] as LoaderType[]).map((l) => (
                      <button
                        key={l}
                        onClick={() => setLoader(l)}
                        className={`rounded-lg py-1.5 text-xs font-semibold capitalize transition ${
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
                    <label className="mb-1 block text-xs font-semibold text-ink-secondary">Phiên bản Fabric</label>
                    <select
                      value={fabricVersion}
                      onChange={(e) => setFabricVersion(e.target.value)}
                      className="w-full rounded-xl border border-line bg-well px-3 py-2 text-xs text-ink-primary focus:border-bronze focus:outline-none"
                    >
                      <option value="" className="bg-[#141419] text-ink-primary">Tự động mới nhất</option>
                      {fabricList.map((fv) => (
                        <option key={fv} value={fv} className="bg-[#141419] text-ink-primary">{fv}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <div className="mb-1.5 flex justify-between text-xs">
                  <span className="font-semibold text-ink-secondary">Dung lượng RAM riêng</span>
                  <span className="font-mono font-bold text-bronze-bright">{ramMb} MB</span>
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
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">Cấu hình Boost</label>
                  <select
                    value={preset}
                    onChange={(e) => setPreset(e.target.value as BoostPreset)}
                    className="w-full rounded-xl border border-line bg-well px-2.5 py-2 text-xs text-ink-primary focus:border-bronze focus:outline-none"
                  >
                    <option value="turbo" className="bg-[#141419] text-ink-primary">Siêu Tốc PvP</option>
                    <option value="competitive" className="bg-[#141419] text-ink-primary">Thi Đấu FPS</option>
                    <option value="balanced" className="bg-[#141419] text-ink-primary">Cân Bằng</option>
                    <option value="low_end" className="bg-[#141419] text-ink-primary">Máy Yếu</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">Rộng (px)</label>
                  <input
                    type="number"
                    value={width}
                    onChange={(e) => setWidth(Number(e.target.value))}
                    className="w-full rounded-xl border border-line bg-well px-3 py-2 font-mono text-xs text-ink-primary focus:border-bronze focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">Cao (px)</label>
                  <input
                    type="number"
                    value={height}
                    onChange={(e) => setHeight(Number(e.target.value))}
                    className="w-full rounded-xl border border-line bg-well px-3 py-2 font-mono text-xs text-ink-primary focus:border-bronze focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-secondary">Cờ JVM tùy chỉnh (tùy chọn)</label>
                <input
                  value={customArgs}
                  onChange={(e) => setCustomArgs(e.target.value)}
                  placeholder="-Dfoo=bar"
                  className="w-full rounded-xl border border-line bg-well px-3 py-2 font-mono text-xs text-ink-primary placeholder:text-ink-muted focus:border-bronze focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={onClose}
                  className="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-medium text-ink-secondary transition hover:bg-surface-hover hover:text-ink-primary"
                >
                  Hủy
                </button>
                <button
                  onClick={() => void handleSave()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-crimson px-5 py-2 text-xs font-bold text-white transition hover:bg-crimson-hover"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Lưu Hồ Sơ</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
