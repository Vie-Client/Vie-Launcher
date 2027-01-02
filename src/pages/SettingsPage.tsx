import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Download, ExternalLink, FolderOpen, MemoryStick, Play, Volume2 } from 'lucide-react';
import type { JavaRuntimeInfo, LauncherSettings, SoundTheme } from '@shared/types';
import { soundEngine } from '../audio/soundEngine';
import { VieMark, LotusSpinner } from '../components/heritage/VietnameseMotifs';
import { SHADER_SCENES, type WorldSceneId } from '../components/home/MinecraftShaderBanner';
import { Switch } from '../components/ui/Switch';
import { useI18n } from '../i18n/I18nContext';

interface SettingsPageProps {
  settings: LauncherSettings | null;
  sceneId?: WorldSceneId;
  onSelectScene?: (next: WorldSceneId) => void;
  onUpdateSettings: (patch: Partial<LauncherSettings>) => Promise<void>;
  onReplayIntro?: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function SettingsPage({
  settings,
  sceneId = 'sunset',
  onSelectScene,
  onUpdateSettings,
  onReplayIntro,
  onNotify,
}: SettingsPageProps) {
  const { t } = useI18n();
  const [runtimes, setRuntimes] = useState<JavaRuntimeInfo[]>([]);
  const [installingJava, setInstallingJava] = useState(false);
  const [azureId, setAzureId] = useState(settings?.azureClientId ?? '');
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    setAzureId(settings?.azureClientId ?? '');
  }, [settings?.azureClientId]);

  useEffect(() => {
    void window.vieLauncher.detectJavaRuntimes().then(setRuntimes);
  }, []);

  const handleInstallJava = async () => {
    setInstallingJava(true);
    try {
      const installed = await window.vieLauncher.installTemurinJava(21);
      onNotify(t('toastJavaInstalled', { version: installed.versionString }));
      setRuntimes(await window.vieLauncher.detectJavaRuntimes());
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('toastJavaInstallFailed'), true);
    } finally {
      setInstallingJava(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[20px] font-bold tracking-tight text-ink-primary">{t('settingsTitle')}</h1>
        <p className="text-[12px] text-ink-secondary">{t('settingsSub')}</p>
      </div>

      {/* 12-column balanced desktop layout */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Preferences + World Backdrop Theme Picker */}
        <div className="panel divide-y divide-line-subtle overflow-hidden rounded-xl lg:col-span-7">
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <div className="text-[13px] font-medium text-ink-primary">{t('languageLabel')}</div>
              <div className="text-[11px] text-ink-muted">{t('languageDesc')}</div>
            </div>
            <div className="flex rounded-xl border border-white/[0.08] bg-black/35 p-0.5">
              {(['vi', 'en'] as const).map((lang) => {
                const active = settings?.language === lang;
                return (
                  <button
                    key={lang}
                    onClick={() => {
                      soundEngine.playClick();
                      void onUpdateSettings({ language: lang });
                    }}
                    className={`relative rounded-lg px-3 py-1 text-[11px] font-medium transition-colors ${
                      active ? 'text-ink-primary' : 'text-ink-muted hover:text-ink-secondary'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="settingsLangPill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                      />
                    )}
                    <span className="relative z-10">{lang === 'vi' ? 'Tiếng Việt' : 'English'}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {onSelectScene && (
            <div className="px-4 py-3.5">
              <div className="text-[13px] font-medium text-ink-primary">{t('worldThemeLabel')}</div>
              <div className="mb-2.5 text-[11px] text-ink-muted">{t('worldThemeDesc')}</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { id: 'sunset' as const, label: t('sceneSunset') },
                    { id: 'night' as const, label: t('sceneNight') },
                    { id: 'cherry' as const, label: t('sceneCherry') },
                    { id: 'dawn' as const, label: t('sceneDawn') },
                  ]
                ).map((s) => {
                  const active = sceneId === s.id;
                  return (
                    <button
                      key={s.id}
                      onClick={() => onSelectScene(s.id)}
                      className={`group overflow-hidden rounded-lg border text-left transition-all ${
                        active
                          ? 'border-bronze ring-1 ring-bronze/50'
                          : 'border-white/[0.08] hover:border-white/[0.22]'
                      }`}
                    >
                      <div className="relative h-12 w-full overflow-hidden">
                        <img
                          src={SHADER_SCENES[s.id]}
                          alt={s.label}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div className="truncate bg-black/45 px-2 py-1 text-[10.5px] font-medium text-ink-primary">
                        {s.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <div className="text-[13px] font-medium text-ink-primary">{t('splashSettingLabel')}</div>
              <div className="text-[11px] text-ink-muted">{t('splashSettingDesc')}</div>
            </div>
            <div className="flex shrink-0 items-center gap-2.5">
              {onReplayIntro && (
                <button
                  onClick={onReplayIntro}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-well px-2.5 text-[11px] font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>{t('replayIntroBtn')}</span>
                </button>
              )}
              <Switch
                checked={settings?.showStartupSplash !== false}
                label={t('splashSettingLabel')}
                onChange={(next) => void onUpdateSettings({ showStartupSplash: next })}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <div className="text-[13px] font-medium text-ink-primary">{t('reduceMotionLabel')}</div>
              <div className="text-[11px] text-ink-muted">{t('reduceMotionDesc')}</div>
            </div>
            <Switch
              checked={Boolean(settings?.reduceMotion)}
              label={t('reduceMotionLabel')}
              onChange={(next) => void onUpdateSettings({ reduceMotion: next })}
            />
          </div>

          <div className="px-4 py-3.5">
            <div className="mb-2 flex items-center justify-between gap-3">
              <div>
                <div className="text-[13px] font-medium text-ink-primary">{t('soundSectionTitle')}</div>
                <div className="text-[11px] text-ink-muted">{t('soundSectionDesc')}</div>
              </div>
              <button
                onClick={() => soundEngine.playBoostEngage()}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-line bg-well px-2.5 text-[11px] font-medium text-ink-secondary transition-colors hover:border-bronze/45 hover:text-bronze-bright"
              >
                <Volume2 className="h-3 w-3" />
                <span>{t('soundTestBtn')}</span>
              </button>
            </div>
            <div className="mb-2.5 flex rounded-xl border border-white/[0.08] bg-black/35 p-0.5">
              {(
                [
                  { id: 'apple' as SoundTheme, label: t('soundProfileApple') },
                  { id: 'tactile' as SoundTheme, label: t('soundProfileTactile') },
                  { id: 'off' as SoundTheme, label: t('soundProfileOff') },
                ]
              ).map((opt) => {
                const active = (settings?.soundTheme ?? 'apple') === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => {
                      soundEngine.configure(opt.id, settings?.soundVolume ?? 0.55);
                      if (opt.id !== 'off') soundEngine.playToggle(true);
                      void onUpdateSettings({ soundTheme: opt.id });
                    }}
                    className={`relative flex-1 rounded-lg py-1 text-[11px] font-medium transition-colors ${
                      active ? 'text-ink-primary' : 'text-ink-muted hover:text-ink-secondary'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="settingsSoundPill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3">
              <span className="w-24 shrink-0 text-[11px] text-ink-secondary">{t('soundVolumeLabel')}</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round((settings?.soundVolume ?? 0.55) * 100)}
                onChange={(e) => {
                  const vol = Number(e.target.value) / 100;
                  soundEngine.configure(settings?.soundTheme ?? 'apple', vol);
                  soundEngine.playSliderTick(vol);
                  void onUpdateSettings({ soundVolume: vol });
                }}
                className="vie-slider flex-1"
              />
              <span className="w-9 text-right font-mono text-[11px] text-bronze-bright">
                {Math.round((settings?.soundVolume ?? 0.55) * 100)}%
              </span>
            </div>
          </div>

          <div>
            <button
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-[12px] font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary"
            >
              <span>{showAdvanced ? t('hideAdvancedOptions') : t('advancedOptionsToggle')}</span>
              <ChevronDown
                className={`h-4 w-4 text-ink-muted transition-transform duration-150 ${
                  showAdvanced ? 'rotate-180' : ''
                }`}
              />
            </button>
            <AnimatePresence initial={false}>
              {showAdvanced && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden border-t border-white/[0.06]"
                >
                  <div className="px-4 py-3.5">
                    <div className="text-[13px] font-medium text-ink-primary">{t('azureClientIdLabel')}</div>
                    <div className="mb-2 text-[11px] text-ink-muted">{t('azureClientIdDesc')}</div>
                    <div className="flex gap-2">
                      <input
                        value={azureId}
                        onChange={(e) => setAzureId(e.target.value)}
                        placeholder={t('defaultIfEmpty')}
                        className="h-8 flex-1 rounded-xl border border-white/[0.09] bg-black/35 px-3 font-mono text-xs text-ink-primary placeholder-ink-muted focus:border-white/[0.24] focus:outline-none"
                      />
                      <button
                        onClick={() =>
                          void onUpdateSettings({ azureClientId: azureId.trim() }).then(() =>
                            onNotify(t('toastAzureSaved')),
                          )
                        }
                        className="h-8 rounded-xl border border-white/[0.12] bg-white/[0.08] px-3.5 text-xs font-medium text-ink-primary hover:bg-white/[0.14]"
                      >
                        {t('saveBtn')}
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Right: Java Runtime + Vie Brand Card */}
        <div className="space-y-4 lg:col-span-5">
          <div className="panel overflow-hidden rounded-xl">
            <div className="flex items-center justify-between border-b border-line-subtle px-4 py-3">
              <h3 className="text-[13px] font-semibold text-ink-primary">{t('javaSection')}</h3>
              <button
                onClick={() => void handleInstallJava()}
                disabled={installingJava}
                className="inline-flex h-7 items-center gap-1.5 rounded-md bg-bronze px-3 text-[11px] font-semibold text-base hover:bg-bronze-bright disabled:opacity-55"
              >
                {installingJava ? <LotusSpinner size={12} className="text-base" /> : <Download className="h-3 w-3" />}
                <span>{t('installJava21')}</span>
              </button>
            </div>

            <div className="divide-y divide-line-subtle">
              {runtimes.length === 0 ? (
                <div className="px-4 py-4 text-xs text-ink-muted">{t('noJavaFound')}</div>
              ) : (
                runtimes.map((rt) => (
                  <div key={rt.path} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-medium text-ink-primary">
                        Java {rt.majorVersion} · {rt.vendor} ({rt.versionString})
                      </div>
                      <div className="truncate font-mono text-[10.5px] text-ink-muted">{rt.path}</div>
                    </div>
                    <span className="shrink-0 rounded bg-well px-1.5 py-0.5 text-[10px] font-medium uppercase text-ink-secondary">
                      {rt.source === 'managed' ? t('javaSourceManaged') : t('javaSourceSystem')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="panel rounded-xl p-4">
            <h3 className="text-[13px] font-semibold text-ink-primary">{t('storageSectionTitle')}</h3>
            <p className="mt-0.5 text-[11px] text-ink-muted">{t('storageTrimDesc')}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                onClick={() => void window.vieLauncher.openFolder()}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/[0.10] bg-black/35 px-3 text-[11.5px] font-medium text-ink-primary transition-colors hover:border-white/[0.22]"
              >
                <FolderOpen className="h-3.5 w-3.5 text-bronze" />
                <span>{t('storageOpenInstancesBtn')}</span>
              </button>
              <button
                onClick={() =>
                  void window.vieLauncher
                    .trimLauncherMemory()
                    .then(() => onNotify(t('toastRamTrimmed')))
                }
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-white/[0.10] bg-black/35 px-3 text-[11.5px] font-medium text-ink-secondary transition-colors hover:border-jade/40 hover:text-[#6EE7B7]"
              >
                <MemoryStick className="h-3.5 w-3.5 text-jade" />
                <span>{t('trimRamNow')}</span>
              </button>
            </div>
          </div>

          <div className="panel-vie-pass rounded-xl p-4">
            <div className="flex items-start gap-3">
              <VieMark size={32} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[13.5px] font-semibold text-ink-primary">{t('aboutTitle')}</span>
                  <span className="rounded bg-jade-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#86EFAC]">
                    v1.1.1
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-ink-secondary">{t('aboutDesc')}</p>
              </div>
            </div>
            <button
              onClick={() => void window.vieLauncher.openExternal('https://vieservices.top')}
              className="mt-3.5 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-well text-[11.5px] font-medium text-ink-primary transition-colors hover:border-line-strong"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{t('openWebsiteBtn')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
