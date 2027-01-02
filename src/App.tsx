import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type {
  AccountProfile,
  BoostSettings,
  ConsoleLine,
  HardwareInfo,
  InstanceConfig,
  LaunchProgress,
  LauncherSettings,
  NavPage,
  VieClientSession,
  VieInstalledModInfo,
} from '@shared/types';
import { I18nProvider } from './i18n/I18nContext';
import { translate, type TranslationKey, type TranslationVars } from './i18n/translations';
import { soundEngine } from './audio/soundEngine';
import { TitleBar } from './components/layout/TitleBar';
import { Sidebar } from './components/layout/Sidebar';
import { LaunchDock } from './components/layout/LaunchDock';
import { CommandPalette } from './components/ui/CommandPalette';
import { PageErrorBoundary } from './components/ui/PageErrorBoundary';
import { LauncherSplash } from './components/splash/LauncherSplash';
import { LaunchLoadingOverlay } from './components/splash/LaunchLoadingOverlay';
import {
  SHADER_SCENES,
  type WorldSceneId,
} from './components/home/MinecraftShaderBanner';
import { AddAccountModal } from './components/modals/AddAccountModal';
import { CreateInstanceModal } from './components/modals/CreateInstanceModal';
import { EditInstanceModal } from './components/modals/EditInstanceModal';
import { HomePage } from './pages/HomePage';
import { VieShowcasePage } from './pages/VieShowcasePage';
import { InstancesPage } from './pages/InstancesPage';
import { AccountsPage } from './pages/AccountsPage';
import { SkinsPage } from './pages/SkinsPage';
import { ModsPage } from './pages/ModsPage';
import { BoostPage } from './pages/BoostPage';
import { ConsolePage } from './pages/ConsolePage';
import { SettingsPage } from './pages/SettingsPage';

interface ToastItem {
  id: number;
  text: string;
  isError?: boolean;
}

export function App() {
  const [activePage, setActivePage] = useState<NavPage>('home');
  const [hw, setHw] = useState<HardwareInfo | null>(null);
  const [settings, setSettings] = useState<LauncherSettings | null>(null);
  const [instances, setInstances] = useState<InstanceConfig[]>([]);
  const [selectedInstanceId, setSelectedInstanceId] = useState<string>('');
  const [accounts, setAccounts] = useState<AccountProfile[]>([]);
  const [launchProgress, setLaunchProgress] = useState<LaunchProgress | null>(null);
  const [runningInstanceId, setRunningInstanceId] = useState<string | null>(null);
  const [consoleLines, setConsoleLines] = useState<ConsoleLine[]>([]);
  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [addAccountTab, setAddAccountTab] = useState<AccountProfile['type']>('microsoft');
  const [createInstanceOpen, setCreateInstanceOpen] = useState(false);
  const [editingInstance, setEditingInstance] = useState<InstanceConfig | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const backdropImgRef = useRef<HTMLImageElement | null>(null);
  const [vieSession, setVieSession] = useState<VieClientSession>({ authenticated: false });
  const [vieInstalled, setVieInstalled] = useState<VieInstalledModInfo>({ installed: false });
  const [vieBusy, setVieBusy] = useState(false);
  const [appReady, setAppReady] = useState(false);
  const [showSplash, setShowSplash] = useState(() => {
    return !(window as unknown as { __vieCaptureMode?: boolean }).__vieCaptureMode;
  });
  const [splashForceDragon, setSplashForceDragon] = useState(false);
  const [splashSeekSec, setSplashSeekSec] = useState<number | null>(null);
  const [revealStage, setRevealStage] = useState<'idle' | 'inhale' | 'pop'>('idle');
  const [popEpoch, setPopEpoch] = useState(0);
  const revealTimerRef = useRef<number | null>(null);
  const [launchOverlayMinimized, setLaunchOverlayMinimized] = useState(false);
  const [previewLaunchOverlay, setPreviewLaunchOverlay] = useState(false);
  const [sceneId, setSceneId] = useState<WorldSceneId>(() => {
    try {
      const saved = window.localStorage.getItem('vie-hero-scene');
      if (saved === 'sunset' || saved === 'night' || saved === 'cherry' || saved === 'dawn') {
        return saved;
      }
    } catch {
      // Ignore restricted storage
    }
    return 'sunset';
  });
  const [toast, setToast] = useState<ToastItem | null>(null);

  const handleSelectScene = (next: WorldSceneId) => {
    setSceneId(next);
    try {
      window.localStorage.setItem('vie-hero-scene', next);
    } catch {
      // Ignore restricted storage
    }
  };

  const notify = (text: string, isError = false) => {
    const cleanText = text
      .replace(/^Error invoking remote method '[^']+':\s*/i, '')
      .replace(/^Error:\s*/i, '')
      .trim() || text;
    soundEngine.playToast(isError);
    const id = Date.now();
    setToast({ id, text: cleanText, isError });
    window.setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, 3200);
  };

  useEffect(() => {
    soundEngine.configure(settings?.soundTheme ?? 'apple', settings?.soundVolume ?? 0.55);
  }, [settings?.soundTheme, settings?.soundVolume]);

  useEffect(() => {
    const unlock = () => soundEngine.unlock();
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const instancesRef = useRef<InstanceConfig[]>([]);
  instancesRef.current = instances;

  useEffect(() => {
    // Allow automated visual capture script to switch pages and preview overlays cleanly
    const win = window as unknown as {
      __vieSetPage?: (p: NavPage) => void;
      __vieShowSplash?: (show: boolean, dragon?: boolean, seekSec?: number | null) => void;
      __viePreviewLaunch?: (show: boolean) => void;
      __viePreviewModal?: (m: 'edit' | 'create' | 'account' | null) => void;
      __vieOpenCommandPalette?: (show: boolean) => void;
    };
    win.__vieSetPage = setActivePage;
    win.__vieShowSplash = (show: boolean, dragon = false, seekSec: number | null = null) => {
      setSplashForceDragon(dragon);
      setSplashSeekSec(seekSec ?? null);
      setShowSplash(show);
    };
    win.__viePreviewLaunch = (show: boolean) => setPreviewLaunchOverlay(show);
    win.__viePreviewModal = (m) => {
      setEditingInstance(m === 'edit' ? (instancesRef.current[0] ?? null) : null);
      setCreateInstanceOpen(m === 'create');
      setAddAccountOpen(m === 'account');
    };
    win.__vieOpenCommandPalette = (show: boolean) => setCommandPaletteOpen(show);
    return () => {
      delete win.__vieSetPage;
      delete win.__vieShowSplash;
      delete win.__viePreviewLaunch;
      delete win.__viePreviewModal;
      delete win.__vieOpenCommandPalette;
    };
  }, []);

  useEffect(() => {
    const api = window.vieLauncher;
    if (!api) return;

    void Promise.all([
      api.probeHardware(),
      api.getSettings(),
      api.listInstances(),
      api.listAccounts(),
      api.getRunningInstanceId(),
    ]).then(([hwRes, setRes, instRes, accRes, runId]) => {
      setHw(hwRes);
      setSettings(setRes);
      setInstances(instRes);
      if (instRes.length > 0) setSelectedInstanceId(instRes[0].id);
      setAccounts(accRes);
      setRunningInstanceId(runId);
      setAppReady(true);
      if (setRes.showStartupSplash === false) {
        setShowSplash(false);
      }
    });

    void api.getVieSession().then(setVieSession).catch(() => {
      setVieSession({ authenticated: false });
    });

    const unsubProgress = api.onLaunchProgress((p) => {
      setLaunchProgress(p);
      if (['auth', 'java'].includes(p.stage)) setLaunchOverlayMinimized(false);
      if (p.stage === 'running') setRunningInstanceId(p.instanceId);
      if (p.stage === 'exited' || p.stage === 'error') {
        setRunningInstanceId(null);
        setLaunchOverlayMinimized(false);
        void api.listInstances().then(setInstances);
      }
    });
    const unsubConsole = api.onConsoleLine((line) => {
      setConsoleLines((prev) => (prev.length >= 1200 ? [...prev.slice(-1000), line] : [...prev, line]));
    });

    return () => {
      unsubProgress();
      unsubConsole();
    };
  }, []);

  const activeAccount = accounts.find((a) => a.active) ?? accounts[0] ?? null;
  const activeInstance = instances.find((i) => i.id === selectedInstanceId) ?? instances[0] ?? null;
  const language = settings?.language ?? 'vi';
  const tr = (key: TranslationKey, vars?: TranslationVars) => translate(language, key, vars);
  const reduceMotion = Boolean(settings?.reduceMotion);
  const shellPopSpring = {
    type: 'spring' as const,
    stiffness: 410,
    damping: 26,
    mass: 0.82,
  };

  useEffect(() => {
    return () => {
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const api = window.vieLauncher;
    if (!api || !selectedInstanceId) {
      setVieInstalled({ installed: false });
      return;
    }
    void api.getInstalledVieClient(selectedInstanceId).then(setVieInstalled).catch(() => {
      setVieInstalled({ installed: false });
    });
  }, [selectedInstanceId]);

  const handleLoginDiscord = async () => {
    setVieBusy(true);
    try {
      const sess = await window.vieLauncher.loginVieDiscord();
      setVieSession(sess);
      if (sess.authenticated) {
        const tierLabel = sess.license?.hasKey
          ? sess.license.tier === 'paid'
            ? tr('vieTierPaid')
            : tr('vieTierFree')
          : tr('vieTierNone');
        notify(
          tr('toastDiscordLinked', {
            user: sess.user?.username ?? '',
            tier: tierLabel,
          }),
        );
      } else if (sess.error) {
        notify(sess.error, true);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : tr('toastDiscordLoginFailed'), true);
    } finally {
      setVieBusy(false);
    }
  };

  const handleRefreshVie = async () => {
    setVieBusy(true);
    try {
      const sess = await window.vieLauncher.refreshVieSession();
      setVieSession(sess);
      if (selectedInstanceId) {
        setVieInstalled(await window.vieLauncher.getInstalledVieClient(selectedInstanceId));
      }
      if (sess.authenticated) {
        notify(tr('toastVieRefreshed'));
      } else if (sess.error) {
        notify(sess.error, true);
      }
    } finally {
      setVieBusy(false);
    }
  };

  const handleLogoutDiscord = async () => {
    setVieBusy(true);
    try {
      const sess = await window.vieLauncher.logoutVieDiscord();
      setVieSession(sess);
      notify(tr('toastDiscordLoggedOut'));
    } finally {
      setVieBusy(false);
    }
  };

  const handleClaimVieFree = async () => {
    setVieBusy(true);
    try {
      const res = await window.vieLauncher.claimVieFreeLicense();
      if (res.session) setVieSession(res.session);
      notify(res.message, !res.ok);
    } catch (err) {
      notify(err instanceof Error ? err.message : tr('toastVieClaimFailed'), true);
    } finally {
      setVieBusy(false);
    }
  };

  const handleInstallVieClient = async () => {
    if (!vieSession.authenticated) {
      await handleLoginDiscord();
      return;
    }
    if (!selectedInstanceId) {
      setCreateInstanceOpen(true);
      return;
    }
    setVieBusy(true);
    notify(tr('toastVieDownloading'));
    try {
      const res = await window.vieLauncher.installVieClient(selectedInstanceId);
      if (res.ok) {
        setVieInstalled(await window.vieLauncher.getInstalledVieClient(selectedInstanceId));
        notify(res.message);
      } else {
        notify(res.message, true);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : tr('toastVieInstallFailed'), true);
    } finally {
      setVieBusy(false);
    }
  };

  const handleToggleLanguage = async () => {
    const next = language === 'vi' ? 'en' : 'vi';
    setSettings(await window.vieLauncher.updateSettings({ language: next }));
  };

  const handleUpdateSettings = async (patch: Partial<LauncherSettings>) => {
    setSettings(await window.vieLauncher.updateSettings(patch));
  };

  const handleUpdateBoost = async (patch: Partial<BoostSettings>) => {
    setSettings(await window.vieLauncher.updateBoostSettings(patch));
  };

  const handleQuickPreset = async (preset: BoostSettings['preset']) => {
    const next = await window.vieLauncher.updateBoostSettings({ preset });
    setSettings(next);
    if (selectedInstanceId) {
      const updated = await window.vieLauncher.updateInstance(selectedInstanceId, {
        boostPreset: preset,
      });
      setInstances((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    }
    notify(tr('toastPresetSwitched'));
  };

  const handleAutoOptimize = async () => {
    setSettings(await window.vieLauncher.autoOptimizeBoost());
    notify(tr('toastAutoOptimized'));
  };

  const handleTuneFps = async (inst: InstanceConfig) => {
    const r = await window.vieLauncher.tuneInGameFps(inst.id, inst.boostPreset, false);
    if (r.ok) {
      notify(tr('toastTunedForInstance', { count: r.appliedKeys.length, name: inst.name }));
    } else {
      notify(tr('toastTuneInGameFailed'), true);
    }
  };

  const handlePlay = async (instanceId?: string, quickPlayServer?: string) => {
    const targetId = instanceId ?? selectedInstanceId;
    if (!targetId) {
      setCreateInstanceOpen(true);
      return;
    }
    if (!activeAccount) {
      setAddAccountOpen(true);
      notify(tr('toastNeedAccountBeforePlay'), true);
      return;
    }
    const res = await window.vieLauncher.launchInstance(targetId, quickPlayServer);
    if (!res.ok) notify(res.error ?? tr('toastLaunchFailed'), true);
    else setLaunchOverlayMinimized(false);
  };

  const handleStop = async () => {
    await window.vieLauncher.stopRunningGame();
    setRunningInstanceId(null);
    setLaunchProgress(null);
    notify(tr('toastGameStopped'));
  };

  const handleInstallFpsPackQuick = async () => {
    if (!selectedInstanceId) return;
    notify(tr('toastInstallingFpsPack'));
    try {
      const res = await window.vieLauncher.installFpsPack(selectedInstanceId);
      const libs = res.librariesInstalled?.length ?? 0;
      notify(
        libs > 0
          ? tr('toastFpsPackInstalledWithLibs', {
              installed: res.installed.length,
              libs,
              skipped: res.skipped.length,
            })
          : tr('toastFpsPackInstalled', {
              installed: res.installed.length,
              skipped: res.skipped.length,
            }),
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : tr('toastFpsPackFailed'), true);
    }
  };

  const handleImportModQuick = async () => {
    if (!selectedInstanceId) return;
    const mod = await window.vieLauncher.importLocalModJar(selectedInstanceId);
    if (mod) notify(tr('toastModImported', { name: mod.displayName }));
  };

  const handleQuickCreateTemplate = async (tpl: 'pvp' | 'shader' | 'vanilla') => {
    const map = {
      pvp: {
        name: tr('tplNamePvp'),
        mcVersion: '1.21.11',
        loader: 'fabric' as const,
        ramMb: Math.min(6144, Math.max(4096, Math.round((hw?.totalRamMb ?? 8192) * 0.4 / 512) * 512)),
        boostPreset: 'competitive' as const,
        installFpsPack: true,
        iconVariant: 'dragon' as const,
      },
      shader: {
        name: tr('tplNameShader'),
        mcVersion: '1.21.11',
        loader: 'fabric' as const,
        ramMb: Math.min(6144, Math.max(4096, Math.round((hw?.totalRamMb ?? 8192) * 0.4 / 512) * 512)),
        boostPreset: 'balanced' as const,
        installFpsPack: false,
        iconVariant: 'lotus' as const,
      },
      vanilla: {
        name: tr('tplNameVanilla'),
        mcVersion: '1.21.11',
        loader: 'vanilla' as const,
        ramMb: 4096,
        boostPreset: 'low_end' as const,
        installFpsPack: false,
        iconVariant: 'jade' as const,
      },
    };
    const spec = map[tpl];
    try {
      const created = await window.vieLauncher.createInstance(spec);
      setInstances((prev) => [created, ...prev]);
      setSelectedInstanceId(created.id);
      notify(tr('toastProfileCreated', { name: created.name }));
    } catch (err) {
      notify(err instanceof Error ? err.message : tr('modalErrCreateFailed'), true);
    }
  };

  const isLaunchBusy =
    launchProgress !== null &&
    ['auth', 'java', 'manifest', 'libraries', 'assets', 'natives', 'launching'].includes(
      launchProgress.stage,
    );
  const showLaunchOverlay = (isLaunchBusy && !launchOverlayMinimized) || previewLaunchOverlay;
  const overlayProgress: LaunchProgress = previewLaunchOverlay
    ? {
        instanceId: activeInstance?.id ?? 'preview',
        stage: 'libraries',
        message: tr('launchStageSync'),
        percent: 62,
      }
    : launchProgress ?? {
        instanceId: activeInstance?.id ?? '',
        stage: 'launching',
        message: '',
        percent: 0,
      };

  return (
    <I18nProvider language={language}>
      <div
        className="relative flex h-screen flex-col overflow-hidden bg-base text-ink-primary"
        onMouseMove={(e) => {
          if (reduceMotion || !backdropImgRef.current) return;
          const nx = (e.clientX / window.innerWidth - 0.5) * -10;
          const ny = (e.clientY / window.innerHeight - 0.5) * -10;
          backdropImgRef.current.style.transform = `scale(1.1) translate3d(${nx.toFixed(1)}px, ${ny.toFixed(1)}px, 0)`;
        }}
      >
        {/* Zero-re-render GPU vibrancy backdrop giving smoked-glass panels real depth */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          <img
            ref={backdropImgRef}
            src={SHADER_SCENES[sceneId]}
            alt=""
            className="h-full w-full scale-110 object-cover opacity-[0.14] blur-3xl transition-opacity duration-500 will-change-transform"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#09090D]/82 via-[#0A0A0E]/88 to-[#08080B]/95" />
        </div>

        <div className="relative z-10 flex h-screen flex-col overflow-hidden">
        <motion.div
          animate={
            reduceMotion || revealStage === 'idle'
              ? {}
              : revealStage === 'inhale'
                ? { y: 42, scale: 0.86, opacity: 0 }
                : { y: 0, scale: 1, opacity: 1 }
          }
          transition={
            revealStage === 'inhale'
              ? { duration: 0.28, ease: [0.55, 0, 0.95, 0.3] }
              : { ...shellPopSpring, delay: 0.065 }
          }
          className="relative z-40 shrink-0"
        >
          <TitleBar
            accounts={accounts}
            activeAccount={activeAccount}
            language={language}
            soundMuted={(settings?.soundTheme ?? 'apple') === 'off'}
            onToggleSound={() => {
              const nextTheme = (settings?.soundTheme ?? 'apple') === 'off' ? 'apple' : 'off';
              soundEngine.configure(nextTheme, settings?.soundVolume ?? 0.55);
              if (nextTheme !== 'off') soundEngine.playToggle(true);
              void handleUpdateSettings({ soundTheme: nextTheme });
            }}
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
            onToggleLanguage={() => void handleToggleLanguage()}
            onSelectAccount={(id) =>
              void window.vieLauncher.setActiveAccount(id).then(setAccounts)
            }
            onOpenAddAccount={() => setAddAccountOpen(true)}
            onManageAccounts={() => setActivePage('accounts')}
          />
        </motion.div>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <motion.div
            animate={
              reduceMotion || revealStage === 'idle'
                ? {}
                : revealStage === 'inhale'
                  ? { x: 112, y: 10, scale: 0.78, opacity: 0 }
                  : { x: 0, y: 0, scale: 1, opacity: 1 }
            }
            transition={
              revealStage === 'inhale'
                ? { duration: 0.28, ease: [0.55, 0, 0.95, 0.3] }
                : { ...shellPopSpring, delay: 0.035 }
            }
            className="flex shrink-0 origin-right"
          >
            <Sidebar
              activePage={activePage}
              onSelectPage={setActivePage}
              hw={hw}
              instanceCount={instances.length}
              accountCount={accounts.length}
            />
          </motion.div>

          <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
            <motion.main
              animate={
                reduceMotion || revealStage === 'idle'
                  ? {}
                  : revealStage === 'inhale'
                    ? { scale: 0.64, opacity: 0, y: 16 }
                    : { scale: 1, opacity: 1, y: 0 }
              }
              transition={
                revealStage === 'inhale'
                  ? { duration: 0.28, ease: [0.55, 0, 0.95, 0.3] }
                  : { ...shellPopSpring, delay: 0 }
              }
              className="min-h-0 flex-1 origin-center overflow-y-auto px-6 py-4"
            >
              <PageErrorBoundary resetKey={`${activePage}:${language}`}>
                <motion.div
                  key={activePage}
                  initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="mx-auto h-full max-w-[1160px]"
                >
                  {activePage === 'home' && (
                    <HomePage
                      instances={instances}
                      selectedInstanceId={selectedInstanceId}
                      activeAccount={activeAccount}
                      hw={hw}
                      settings={settings}
                      reduceMotion={reduceMotion}
                      isGameRunning={runningInstanceId !== null}
                      sceneId={sceneId}
                      onSelectScene={handleSelectScene}
                      popStage={revealStage}
                      popEpoch={popEpoch}
                      vieSession={vieSession}
                      vieInstalled={vieInstalled}
                      vieBusy={vieBusy}
                      onLoginDiscord={() => void handleLoginDiscord()}
                      onInstallVieClient={() => void handleInstallVieClient()}
                      onJoinServer={(instId, ip) => {
                        setSelectedInstanceId(instId);
                        void handlePlay(instId, ip);
                      }}
                      onNavigate={setActivePage}
                      onEditInstance={setEditingInstance}
                      onTuneFps={(inst) => void handleTuneFps(inst)}
                      onQuickPreset={(preset) => void handleQuickPreset(preset)}
                      onInstallFpsPack={() => void handleInstallFpsPackQuick()}
                      onImportMod={() => void handleImportModQuick()}
                      onNotify={notify}
                    />
                  )}

                  {activePage === 'vie' && (
                    <VieShowcasePage
                      vieSession={vieSession}
                      vieInstalled={vieInstalled}
                      vieBusy={vieBusy}
                      reduceMotion={reduceMotion}
                      onLoginDiscord={() => void handleLoginDiscord()}
                      onClaimVieFree={() => void handleClaimVieFree()}
                      onInstallVieClient={() => void handleInstallVieClient()}
                    />
                  )}

                  {activePage === 'instances' && (
                    <InstancesPage
                      instances={instances}
                      selectedInstanceId={selectedInstanceId}
                      hw={hw}
                      reduceMotion={reduceMotion}
                      onSelect={setSelectedInstanceId}
                      onQuickCreateTemplate={(tpl) => void handleQuickCreateTemplate(tpl)}
                      onLaunch={(id) => {
                        setSelectedInstanceId(id);
                        void handlePlay(id);
                      }}
                      onOpenCreate={() => setCreateInstanceOpen(true)}
                      onEdit={setEditingInstance}
                      onTuneFps={(inst) => void handleTuneFps(inst)}
                      onDuplicate={(id) =>
                        void window.vieLauncher.duplicateInstance(id).then((copy) => {
                          setInstances((prev) => [copy, ...prev]);
                          notify(tr('toastProfileDuplicated', { name: copy.name }));
                        })
                      }
                      onDelete={(id) =>
                        void window.vieLauncher.deleteInstance(id).then(() => {
                          setInstances((prev) => {
                            const next = prev.filter((x) => x.id !== id);
                            if (selectedInstanceId === id) setSelectedInstanceId(next[0]?.id ?? '');
                            return next;
                          });
                          notify(tr('toastProfileDeleted'));
                        })
                      }
                    />
                  )}

                  {activePage === 'accounts' && (
                    <AccountsPage
                      accounts={accounts}
                      vieSession={vieSession}
                      vieInstalled={vieInstalled}
                      vieBusy={vieBusy}
                      activeInstanceName={activeInstance?.name}
                      activeInstanceLoader={activeInstance?.loader}
                      onNavigate={setActivePage}
                      onLoginDiscord={() => void handleLoginDiscord()}
                      onLogoutDiscord={() => void handleLogoutDiscord()}
                      onRefreshVie={() => void handleRefreshVie()}
                      onClaimVieFree={() => void handleClaimVieFree()}
                      onInstallVieClient={() => void handleInstallVieClient()}
                      onOpenAdd={(initialTab) => {
                        setAddAccountTab(initialTab ?? 'microsoft');
                        setAddAccountOpen(true);
                      }}
                      onSelectActive={(id) =>
                        void window.vieLauncher.setActiveAccount(id).then(setAccounts)
                      }
                      onRemove={(id) =>
                        void window.vieLauncher.removeAccount(id).then((next) => {
                          setAccounts(next);
                          notify(tr('toastAccountRemoved'));
                        })
                      }
                      onRefreshAccounts={() => void window.vieLauncher.listAccounts().then(setAccounts)}
                      onNotify={notify}
                    />
                  )}

                  {activePage === 'skins' && (
                    <SkinsPage
                      activeAccount={activeAccount}
                      sceneId={sceneId}
                      onAccountUpdated={() => void window.vieLauncher.listAccounts().then(setAccounts)}
                      onNotify={notify}
                    />
                  )}

                  {activePage === 'mods' && (
                    <ModsPage
                      instances={instances}
                      selectedInstanceId={selectedInstanceId}
                      onSelectInstance={setSelectedInstanceId}
                      onNotify={notify}
                    />
                  )}

                  {activePage === 'boost' && (
                    <BoostPage
                      hw={hw}
                      settings={settings}
                      selectedInstanceId={selectedInstanceId}
                      reduceMotion={reduceMotion}
                      onUpdateBoost={handleUpdateBoost}
                      onAutoOptimize={handleAutoOptimize}
                      onNotify={notify}
                    />
                  )}

                  {activePage === 'console' && (
                    <ConsolePage
                      lines={consoleLines}
                      onClear={() => setConsoleLines([])}
                      onNotify={notify}
                    />
                  )}

                  {activePage === 'settings' && (
                    <SettingsPage
                      settings={settings}
                      sceneId={sceneId}
                      onSelectScene={handleSelectScene}
                      onUpdateSettings={handleUpdateSettings}
                      onReplayIntro={() => {
                        setSplashForceDragon(false);
                        setShowSplash(true);
                      }}
                      onNotify={notify}
                    />
                  )}
                </motion.div>
              </PageErrorBoundary>
            </motion.main>

            <AnimatePresence>
              {showLaunchOverlay && (
                <LaunchLoadingOverlay
                  instanceName={activeInstance?.name ?? 'Vie Client'}
                  progress={overlayProgress}
                  reduceMotion={reduceMotion}
                  onMinimize={() => {
                    setPreviewLaunchOverlay(false);
                    setLaunchOverlayMinimized(true);
                  }}
                  onCancel={() => {
                    setPreviewLaunchOverlay(false);
                    void handleStop();
                  }}
                />
              )}
            </AnimatePresence>

            <motion.div
              animate={
                reduceMotion || revealStage === 'idle'
                  ? {}
                  : revealStage === 'inhale'
                    ? { y: -56, scale: 0.84, opacity: 0 }
                    : { y: 0, scale: 1, opacity: 1 }
              }
              transition={
                revealStage === 'inhale'
                  ? { duration: 0.28, ease: [0.55, 0, 0.95, 0.3] }
                  : { ...shellPopSpring, delay: 0.05 }
              }
              className="relative z-30 shrink-0 origin-top"
            >
              <LaunchDock
                instances={instances}
                selectedInstanceId={selectedInstanceId}
                onSelectInstance={setSelectedInstanceId}
                onOpenCreateInstance={() => setCreateInstanceOpen(true)}
                onOpenBoost={() => setActivePage('boost')}
                settings={settings}
                launchProgress={launchProgress}
                runningInstanceId={runningInstanceId}
                onPlay={() => void handlePlay()}
                onStop={() => void handleStop()}
              />
            </motion.div>
          </div>
        </div>

        <AddAccountModal
          open={addAccountOpen}
          initialTab={addAccountTab}
          onClose={() => setAddAccountOpen(false)}
          onAdded={(acc) => {
            void window.vieLauncher.listAccounts().then(setAccounts);
            notify(tr('toastAccountAdded', { name: acc.username }));
          }}
        />

        <CreateInstanceModal
          open={createInstanceOpen}
          onClose={() => setCreateInstanceOpen(false)}
          maxRamMb={hw?.totalRamMb ?? 16384}
          onCreated={(inst) => {
            setInstances((prev) => [inst, ...prev]);
            setSelectedInstanceId(inst.id);
            notify(tr('toastProfileCreated', { name: inst.name }));
          }}
        />

        <EditInstanceModal
          instance={editingInstance}
          maxRamMb={hw?.totalRamMb ?? 16384}
          onClose={() => setEditingInstance(null)}
          onSaved={(updated) => {
            setInstances((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
            notify(tr('toastProfileSaved', { name: updated.name }));
          }}
        />

        <CommandPalette
          open={commandPaletteOpen}
          onClose={() => setCommandPaletteOpen(false)}
          instances={instances}
          accounts={accounts}
          soundMuted={(settings?.soundTheme ?? 'apple') === 'off'}
          onNavigate={setActivePage}
          onLaunchInstance={(id) => {
            setSelectedInstanceId(id);
            soundEngine.playLaunchIgnite();
            void handlePlay(id);
          }}
          onSwitchAccount={(id) => {
            void window.vieLauncher.setActiveAccount(id).then((list) => {
              setAccounts(list);
              notify(tr('toastAccountSwitched'));
            });
          }}
          onTurboBoost={() => {
            if (!selectedInstanceId) return;
            soundEngine.playBoostEngage();
            void window.vieLauncher.applyFullStackBoost(selectedInstanceId, 'turbo').then((res) => {
              notify(
                tr('toastTurboDone', {
                  mods: res.modsInstalled.length,
                  configs: res.tuneReport.configsTuned?.length ?? 0,
                }),
              );
            });
          }}
          onInstallFpsPack={() => void handleInstallFpsPackQuick()}
          onTrimRam={() => {
            void window.vieLauncher.trimLauncherMemory().then(() => notify(tr('toastRamTrimmed')));
          }}
          onToggleSound={() => {
            const nextTheme = (settings?.soundTheme ?? 'apple') === 'off' ? 'apple' : 'off';
            soundEngine.configure(nextTheme, settings?.soundVolume ?? 0.55);
            if (nextTheme !== 'off') soundEngine.playToggle(true);
            void handleUpdateSettings({ soundTheme: nextTheme });
          }}
        />

        {/* Animated toast with countdown hairline */}
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 460, damping: 32 }}
              className={`fixed bottom-[82px] right-5 z-50 overflow-hidden rounded-lg border text-xs font-medium shadow-2xl ${
                toast.isError
                  ? 'border-crimson/50 bg-[#1F1213] text-[#FCA5A5]'
                  : 'border-line-strong bg-surface text-ink-primary'
              }`}
            >
              <div className="flex items-center gap-2 px-3.5 py-2.5">
                {toast.isError ? (
                  <AlertTriangle className="h-3.5 w-3.5 text-crimson" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-jade" />
                )}
                <span>{toast.text}</span>
              </div>
              {!reduceMotion && (
                <motion.div
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: 2.8, ease: 'linear' }}
                  className={`h-[2px] origin-left ${toast.isError ? 'bg-crimson' : 'bg-jade'}`}
                />
              )}
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence>
          {showSplash && (
            <LauncherSplash
              appReady={appReady}
              reduceMotion={reduceMotion}
              forceDragonMode={splashForceDragon}
              seekTimeSec={splashSeekSec}
              onInhaleStart={() => {
                if (reduceMotion) return;
                if (revealTimerRef.current !== null) {
                  window.clearTimeout(revealTimerRef.current);
                }
                setRevealStage('inhale');
              }}
              onDone={() => {
                setSplashSeekSec(null);
                setShowSplash(false);
                if (!reduceMotion) {
                  setPopEpoch((n) => n + 1);
                  setRevealStage('pop');
                  if (revealTimerRef.current !== null) {
                    window.clearTimeout(revealTimerRef.current);
                  }
                  revealTimerRef.current = window.setTimeout(() => {
                    setRevealStage('idle');
                    revealTimerRef.current = null;
                  }, 880);
                }
              }}
            />
          )}
        </AnimatePresence>
        </div>
      </div>
    </I18nProvider>
  );
}
