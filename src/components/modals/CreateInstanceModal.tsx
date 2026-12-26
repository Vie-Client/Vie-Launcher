import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Blocks, Cpu, Plus, X } from 'lucide-react';
import type { BoostPreset, InstanceConfig, LoaderType, MinecraftVersionItem } from '@shared/types';
import { LotusSpinner } from '../heritage/VietnameseMotifs';

interface CreateInstanceModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (instance: InstanceConfig) => void;
  maxRamMb: number;
}

export function CreateInstanceModal({ open, onClose, onCreated, maxRamMb }: CreateInstanceModalProps) {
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
      setError('Vui lòng nhập tên hồ sơ game.');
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
      setError(err instanceof Error ? err.message : 'Không thể tạo hồ sơ game.');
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className="w-full max-w-lg rounded-xl border border-line bg-[#141419] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-ink-primary">Tạo Hồ Sơ Game Mới</h2>
                <p className="text-xs text-ink-secondary">Tách biệt thư mục mods, cài đặt và cấu hình tối ưu riêng.</p>
              </div>
              <button
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary transition hover:bg-surface-hover hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-crimson/40 bg-crimson/15 px-3 py-2 text-xs text-[#FFD5D2]">
                {error}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-secondary">Tên hồ sơ</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-line bg-well px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-bronze focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">Phiên bản Minecraft</label>
                  <select
                    value={mcVersion}
                    onChange={(e) => setMcVersion(e.target.value)}
                    className="w-full rounded-xl border border-line bg-well px-3 py-2 text-sm text-ink-primary focus:border-bronze focus:outline-none"
                  >
                    {(versions.length > 0
                      ? versions.map((v) => v.id)
                      : ['1.21.11', '1.21.4', '1.21.1', '1.20.4', '1.20.1']
                    ).map((id) => (
                      <option key={id} value={id} className="bg-[#141419] text-ink-primary">
                        {id}
                      </option>
                    ))}
                  </select>
                </div>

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
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink-secondary">Dung lượng RAM cấp phát</span>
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

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">Chế độ hiệu năng</label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      { id: 'turbo', label: 'Siêu Tốc' },
                      { id: 'competitive', label: 'Thi Đấu' },
                      { id: 'balanced', label: 'Cân Bằng' },
                      { id: 'low_end', label: 'Máy Yếu' },
                    ] as Array<{ id: BoostPreset; label: string }>
                  ).map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setPreset(p.id)}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition ${
                        preset === p.id
                          ? 'border-bronze/50 bg-bronze-soft text-bronze-bright'
                          : 'border-line bg-well text-ink-secondary hover:bg-surface-hover hover:text-ink-primary'
                      }`}
                    >
                      <Cpu className="h-3.5 w-3.5" />
                      <span>{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {loader === 'fabric' && (
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-jade/25 bg-jade/10 p-3">
                  <input
                    type="checkbox"
                    checked={installFpsPack}
                    onChange={(e) => setInstallFpsPack(e.target.checked)}
                    className="h-4 w-4 accent-[#10B981]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#6EE7B7]">
                      <Blocks className="h-3.5 w-3.5" />
                      <span>Tự động cài Gói Tối Ưu FPS</span>
                    </div>
                    <p className="text-[11px] text-ink-secondary">Tải trực tiếp bản tương thích mới nhất từ Modrinth.</p>
                  </div>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={onClose}
                  className="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-medium text-ink-secondary transition hover:bg-surface-hover hover:text-ink-primary"
                >
                  Hủy
                </button>
                <button
                  onClick={() => void handleSubmit()}
                  disabled={loading}
                  className="inline-flex items-center gap-2 rounded-xl bg-crimson px-5 py-2 text-xs font-semibold text-white transition hover:bg-crimson-hover disabled:opacity-60"
                >
                  {loading ? <LotusSpinner size={14} /> : <Plus className="h-4 w-4" />}
                  <span>Tạo Hồ Sơ</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
