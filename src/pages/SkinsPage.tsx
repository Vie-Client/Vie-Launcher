import React, { useEffect, useState } from 'react';
import { Check, Download, Shirt, Sun, Trash2, Upload } from 'lucide-react';
import type {
  AccountProfile,
  MojangSkinState,
  SavedSkinItem,
  SkinVariant,
} from '@shared/types';
import defaultSkinUrl from '../assets/default-vie-skin.png';
import { LotusSpinner } from '../components/heritage/VietnameseMotifs';
import { InteractiveGlassCard } from '../components/ui/InteractiveGlass';
import { soundEngine } from '../audio/soundEngine';
import { SHADER_SCENES, type WorldSceneId } from '../components/home/MinecraftShaderBanner';
import {
  SkinPreviewCanvas,
  type SkinStageLighting,
  type SkinStagePose,
} from '../components/skins/SkinPreviewCanvas';
import { useI18n } from '../i18n/I18nContext';

const POPULAR_SKINS = [
  'Technoblade',
  'Dream',
  'ClownPierce',
  'Marlowww',
  'Notch',
  'Wemmbu',
  'ItzRealMe',
  'Minemanner',
] as const;

interface SkinsPageProps {
  activeAccount: AccountProfile | null;
  sceneId?: WorldSceneId;
  onAccountUpdated: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function SkinsPage({
  activeAccount,
  sceneId = 'sunset',
  onAccountUpdated,
  onNotify,
}: SkinsPageProps) {
  const { t } = useI18n();
  const [wardrobe, setWardrobe] = useState<SavedSkinItem[]>([]);
  const [selectedSkin, setSelectedSkin] = useState<SavedSkinItem | null>(null);
  const [accountSkin, setAccountSkin] = useState<MojangSkinState | null>(null);
  const [variant, setVariant] = useState<SkinVariant>('classic');
  const [showOuter, setShowOuter] = useState(true);
  const [animateWalk, setAnimateWalk] = useState(true);
  const [pose, setPose] = useState<SkinStagePose>('walk');
  const [lighting, setLighting] = useState<SkinStageLighting>('studio');
  const [fetchName, setFetchName] = useState('');
  const [busy, setBusy] = useState(false);

  const loadWardrobe = async () => {
    const list = await window.vieLauncher.listWardrobeSkins();
    setWardrobe(list);
    if (!selectedSkin && list.length > 0) setSelectedSkin(list[0]);
  };

  useEffect(() => {
    void loadWardrobe();
  }, []);

  useEffect(() => {
    if (!activeAccount) {
      setAccountSkin(null);
      return;
    }
    void window.vieLauncher.getActiveAccountSkin(activeAccount.id).then((state) => {
      setAccountSkin(state);
      setVariant(state.variant);
    });
  }, [activeAccount?.id]);

  const handleUpload = async () => {
    try {
      const added = await window.vieLauncher.importSkinFromFile(undefined, variant);
      if (added) {
        await loadWardrobe();
        setSelectedSkin(added);
        onNotify(t('toastSkinAdded', { name: added.name }));
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('toastSkinImportFailed'), true);
    }
  };

  const handleFetchUsername = async (overrideName?: string) => {
    const name = (overrideName ?? fetchName).trim();
    if (!name) return;
    setBusy(true);
    try {
      const added = await window.vieLauncher.importSkinByUsername(name, variant);
      if (!overrideName) setFetchName('');
      await loadWardrobe();
      setSelectedSkin(added);
      onNotify(t('toastSkinFetched', { name: added.name }));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('toastSkinFetchFailed'), true);
    } finally {
      setBusy(false);
    }
  };

  const handleApply = async (skin: SavedSkinItem) => {
    if (!activeAccount) {
      onNotify(t('toastSkinNeedAccount'), true);
      return;
    }
    setBusy(true);
    try {
      const res = await window.vieLauncher.applySkinToAccount(activeAccount.id, skin.id, variant);
      onNotify(res.message);
      onAccountUpdated();
      const updated = await window.vieLauncher.getActiveAccountSkin(activeAccount.id);
      setAccountSkin(updated);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('toastSkinApplyFailed'), true);
    } finally {
      setBusy(false);
    }
  };

  const handleCape = async (capeId: string | null) => {
    if (!activeAccount) return;
    setBusy(true);
    try {
      await window.vieLauncher.setActiveCape(activeAccount.id, capeId);
      const updated = await window.vieLauncher.getActiveAccountSkin(activeAccount.id);
      setAccountSkin(updated);
      onNotify(capeId ? t('toastCapeEquipped') : t('toastCapeHidden'));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('toastCapeFailed'), true);
    } finally {
      setBusy(false);
    }
  };

  const previewSrc = selectedSkin?.dataUrl ?? accountSkin?.activeSkinDataUrl ?? defaultSkinUrl;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[20px] font-bold tracking-tight text-ink-primary">{t('skinsTitle')}</h1>
        <p className="text-[12px] text-ink-secondary">{t('skinsSub')}</p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Clean 3D Stage */}
        <div className="panel relative flex flex-col items-center overflow-hidden rounded-xl p-5 lg:col-span-5">
          <div className="flex w-full items-center justify-between text-[12px]">
            <span className="truncate font-semibold text-ink-primary">
              {selectedSkin ? selectedSkin.name : activeAccount?.username ?? t('skinsTitle')}
            </span>
            <span className="text-[11px] text-ink-muted">{t('skinDragHint')}</span>
          </div>

          <div className="relative my-3 flex w-full flex-1 items-center justify-center overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0B0B10] py-2">
            {/* Soft ambient world lighting behind 3D model */}
            <img
              src={SHADER_SCENES[sceneId]}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-28 blur-lg"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 50% 42%, rgba(12,12,18,0.22) 0%, rgba(10,10,14,0.74) 68%, rgba(8,8,12,0.92) 100%)',
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-5 h-5 w-32 rounded-full bg-black/65 blur-md"
            />
            <div className="relative z-10">
              <SkinPreviewCanvas
                skinSrc={previewSrc}
                variant={variant}
                showOuterLayer={showOuter}
                animateWalk={animateWalk}
                pose={pose}
                lighting={lighting}
                width={250}
                height={310}
              />
            </div>
          </div>

          <div className="mb-2.5 flex w-full flex-wrap items-center justify-center gap-1.5">
            {(['classic', 'slim'] as SkinVariant[]).map((v) => (
              <button
                key={v}
                onClick={() => {
                  soundEngine.playClick();
                  setVariant(v);
                }}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 ${
                  variant === v
                    ? 'border-bronze/50 bg-bronze-soft text-bronze-bright'
                    : 'border-line bg-well text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {v === 'classic' ? t('skinVariantClassic') : t('skinVariantSlim')}
              </button>
            ))}
            <button
              onClick={() => {
                soundEngine.playToggle(!showOuter);
                setShowOuter((x) => !x);
              }}
              className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                showOuter
                  ? 'border-jade/40 bg-jade-soft text-[#6EE7B7]'
                  : 'border-line bg-well text-ink-secondary'
              }`}
            >
              {t('skinLayer3d')}
            </button>
            <button
              onClick={() => {
                soundEngine.playToggle(!animateWalk);
                setAnimateWalk((x) => !x);
              }}
              className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                animateWalk
                  ? 'border-line-strong bg-surface-hover text-ink-primary'
                  : 'border-line bg-well text-ink-secondary'
              }`}
            >
              {t('skinAnimateWalk')}
            </button>
          </div>

          {/* Interactive 3D Stage Pose & Studio Lighting Bar */}
          <div className="mb-3 w-full space-y-1.5 rounded-lg border border-white/[0.08] bg-black/35 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-medium text-ink-muted">{t('skinStagePose')}</span>
              <div className="flex gap-1">
                {(
                  [
                    { id: 'walk', label: t('skinPoseWalk') },
                    { id: 'idle', label: t('skinPoseIdle') },
                    { id: 'swing', label: t('skinPoseSwing') },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      soundEngine.playClick();
                      setPose(item.id);
                      if (!animateWalk) setAnimateWalk(true);
                    }}
                    className={`rounded px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
                      pose === item.id
                        ? 'border border-bronze/45 bg-bronze-soft text-bronze-bright'
                        : 'border border-transparent bg-well text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-1.5">
              <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-ink-muted">
                <Sun className="h-3 w-3 text-bronze" />
                {t('skinStageLight')}
              </span>
              <div className="flex gap-1">
                {(
                  [
                    { id: 'studio', label: t('skinLightStudio') },
                    { id: 'sunset', label: t('skinLightSunset') },
                    { id: 'midnight', label: t('skinLightMidnight') },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      soundEngine.playClick();
                      setLighting(item.id);
                    }}
                    className={`rounded px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
                      lighting === item.id
                        ? 'border border-jade/40 bg-jade-soft text-[#6EE7B7]'
                        : 'border border-transparent bg-well text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {selectedSkin && (
            <button
              onClick={() => void handleApply(selectedSkin)}
              disabled={busy}
              className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-crimson text-[12px] font-semibold text-white transition-colors hover:bg-crimson-hover disabled:opacity-55"
            >
              {busy ? <LotusSpinner size={14} className="text-white" /> : <Check className="h-3.5 w-3.5" />}
              <span>
                {activeAccount
                  ? `${t('skinApplyFor')} ${activeAccount.username}`
                  : t('skinSelectToApply')}
              </span>
            </button>
          )}
        </div>

        {/* Right: Import bar + Capes + Wardrobe */}
        <div className="space-y-4 lg:col-span-7">
          <div className="panel space-y-3 rounded-xl p-4">
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => void handleUpload()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-bronze px-3.5 text-xs font-semibold text-base hover:bg-bronze-bright"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{t('skinUploadPng')}</span>
              </button>

              <div className="flex flex-1 gap-2">
                <input
                  value={fetchName}
                  onChange={(e) => setFetchName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void handleFetchUsername()}
                  placeholder={t('skinFetchPlaceholder')}
                  className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-well px-3 text-xs text-ink-primary placeholder-ink-muted focus:border-bronze focus:outline-none"
                />
                <button
                  onClick={() => void handleFetchUsername()}
                  disabled={busy || !fetchName.trim()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface-hover px-3 text-xs font-medium text-ink-primary hover:border-line-strong disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t('skinFetchBtn')}</span>
                </button>
              </div>
            </div>

            {accountSkin && accountSkin.capes.length > 0 && (
              <div className="border-t border-line-subtle pt-3">
                <div className="mb-2 text-[11px] font-medium text-ink-muted">{t('skinCapesTitle')}</div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => void handleCape(null)}
                    className="rounded-md border border-line bg-well px-2.5 py-1 text-[11px] text-ink-secondary hover:text-ink-primary"
                  >
                    {t('skinHideCape')}
                  </button>
                  {accountSkin.capes.map((cape) => (
                    <button
                      key={cape.id}
                      onClick={() => void handleCape(cape.id)}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        cape.state === 'ACTIVE'
                          ? 'border-jade/50 bg-jade-soft text-[#6EE7B7]'
                          : 'border-line bg-well text-ink-primary hover:border-line-strong'
                      }`}
                    >
                      {cape.alias}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <InteractiveGlassCard className="panel rounded-xl p-4">
            <div className="relative z-20">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[13px] font-semibold text-ink-primary">
                  {t('skinWardrobeTitle')} ({wardrobe.length})
                </h3>
              </div>
              {wardrobe.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-line py-8 text-center">
                  <Shirt className="mb-2 h-7 w-7 text-ink-muted" />
                  <div className="text-[13px] font-medium text-ink-primary">{t('skinWardrobeEmpty')}</div>
                  <p className="mt-1 text-[12px] text-ink-muted">
                    {t('skinWardrobeEmptyDesc')}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {wardrobe.map((s) => {
                    const active = selectedSkin?.id === s.id;
                    return (
                      <div
                        key={s.id}
                        onClick={() => {
                          soundEngine.playClick();
                          setSelectedSkin(s);
                          setVariant(s.variant);
                        }}
                        className={`cursor-pointer rounded-lg border p-2.5 transition-all hover:-translate-y-0.5 ${
                          active
                            ? 'border-bronze bg-[#1A1815]'
                            : 'border-line bg-well hover:border-line-strong'
                        }`}
                      >
                        <div className="mb-2 flex items-center justify-center rounded-md bg-surface p-2">
                          <img
                            src={s.dataUrl}
                            alt={s.name}
                            className="h-12 w-12 object-contain"
                            style={{ imageRendering: 'pixelated' }}
                          />
                        </div>
                        <div className="truncate text-[12px] font-medium text-ink-primary">{s.name}</div>
                        <div className="mt-1 flex items-center justify-between">
                          <span className="text-[10px] text-ink-muted">
                            {s.variant === 'classic' ? t('skinVariantClassic') : t('skinVariantSlim')}
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              void window.vieLauncher.deleteWardrobeSkin(s.id).then((next) => {
                                setWardrobe(next);
                                if (selectedSkin?.id === s.id) setSelectedSkin(next[0] ?? null);
                              });
                            }}
                            className="text-ink-muted hover:text-[#FCA5A5]"
                            title={t('delete')}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </InteractiveGlassCard>

          <InteractiveGlassCard className="panel rounded-xl p-4">
            <div className="relative z-20">
              <div className="mb-3">
                <h3 className="text-[13px] font-semibold text-ink-primary">{t('skinPresetsTitle')}</h3>
                <p className="text-[11px] text-ink-muted">{t('skinPresetsSub')}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {POPULAR_SKINS.map((name) => (
                  <button
                    key={name}
                    disabled={busy}
                    onClick={() => {
                      soundEngine.playClick();
                      void handleFetchUsername(name);
                    }}
                    className="flex items-center gap-2.5 rounded-lg border border-white/[0.06] bg-black/35 px-2.5 py-2 text-left transition-all hover:-translate-y-0.5 hover:border-bronze/45 hover:bg-white/[0.05] disabled:opacity-50"
                  >
                    <img
                      src={`https://mc-heads.net/avatar/${name}/32`}
                      alt={name}
                      className="h-7 w-7 shrink-0 rounded-[5px] border border-white/10 bg-surface object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.visibility = 'hidden';
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11.5px] font-medium text-ink-primary">{name}</div>
                      <div className="text-[10px] text-ink-muted">{t('skinFetchBtn')}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </InteractiveGlassCard>
        </div>
      </div>
    </div>
  );
}
