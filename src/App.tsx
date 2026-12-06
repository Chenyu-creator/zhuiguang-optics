import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BGM_DEFAULT_DURATION,
  OPTICS_SCIENTISTS,
  getActiveCue,
  getScientistById,
  getScientistDedicatedLab,
  type OpticsScientist,
} from './data/opticsScientists';
import { BgmEngine } from './audio/bgmEngine';
import {
  OpticsStarfieldEngine,
  type CameraMode,
  type ProjectedStarLabel,
} from './scene/OpticsStarfieldEngine';
import { TopLeftHud } from './components/TopLeftHud';
import { SubtitleBar } from './components/SubtitleBar';
import { ControlDock } from './components/ControlDock';
import { ScientistDossierModal } from './components/ScientistDossierModal';
import { DirectoryDrawer } from './components/DirectoryDrawer';
import { IntroCurtain } from './components/IntroCurtain';
import { FinaleTitleOverlay } from './components/FinaleTitleOverlay';
import { OpticsLabOverlay, type DirectTuneTargetInfo } from './components/OpticsLabOverlay';
import {
  computeLabMetrics,
  getAllDefaultLabParams,
  getDefaultLabParams,
  getLabPreset,
  type LabExperimentId,
  type LabParamValues,
} from './data/opticsLabPresets';
import { exportOpticsPosterPng } from './utils/labMediaExport';

export default function App() {
  const starfieldMountRef = useRef<HTMLDivElement | null>(null);
  const labelElsRef = useRef<Record<string, HTMLButtonElement | null>>({});

  const bgmRef = useRef<BgmEngine | null>(null);
  const engineRef = useRef<OpticsStarfieldEngine | null>(null);

  const [hasStarted, setHasStarted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(BGM_DEFAULT_DURATION);
  const [volume, setVolume] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);

  const [isOrbitOffset, setIsOrbitOffset] = useState(false);
  const [spectralMode, setSpectralMode] = useState(true);
  const [showPhenomena, setShowPhenomena] = useState(true);
  const [isDockCollapsed, setIsDockCollapsed] = useState(false);
  const [isDirectoryOpen, setIsDirectoryOpen] = useState(false);
  const [selectedScientistId, setSelectedScientistId] = useState<string | null>(null);
  const [webglLost, setWebglLost] = useState(false);
  const [isDownloadingStandalone, setIsDownloadingStandalone] = useState(false);

  // Interactive 3D Optics Lab Mode state
  const [isLabMode, setIsLabMode] = useState(false);
  const [labExperimentId, setLabExperimentId] = useState<LabExperimentId>('newton-prism');
  const [labParamsByExp, setLabParamsByExp] = useState<Record<LabExperimentId, LabParamValues>>(
    () => getAllDefaultLabParams(),
  );
  const [isLabInspectorOpen, setIsLabInspectorOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [isLabExploded, setIsLabExploded] = useState(false);
  const [explodeGuideVisible, setExplodeGuideVisible] = useState(false);
  const explodeTimersRef = useRef<number[]>([]);
  const [directTuneTarget, setDirectTuneTarget] = useState<DirectTuneTargetInfo | null>(null);
  const [hoveredLabTarget, setHoveredLabTarget] = useState<DirectTuneTargetInfo | null>(null);
  const [hoveredLabTargetScreenPos, setHoveredLabTargetScreenPos] = useState<
    { x: number; y: number } | undefined
  >(undefined);
  const wasPlayingBeforeLabRef = useRef(false);

  const isStandaloneRuntime =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { __OPTICS_STANDALONE__?: boolean }).__OPTICS_STANDALONE__);

  const playbackRef = useRef({
    time: 0,
    duration: BGM_DEFAULT_DURATION,
    isPlaying: false,
    hasStarted: false,
    cameraMode: 'cinema' as CameraMode,
    spectralMode: true,
    showPhenomena: true,
    selectedScientistId: null as string | null,
    labMode: false,
    labExperimentId: 'newton-prism' as LabExperimentId,
    labParams: getDefaultLabParams('newton-prism'),
    labInspectorOpen: true,
    labExploded: false,
  });

  useEffect(() => {
    playbackRef.current.isPlaying = isPlaying;
    playbackRef.current.hasStarted = hasStarted;
    playbackRef.current.spectralMode = spectralMode;
    playbackRef.current.showPhenomena = showPhenomena;
    playbackRef.current.selectedScientistId = selectedScientistId;
    playbackRef.current.labMode = isLabMode;
    playbackRef.current.labExperimentId = labExperimentId;
    playbackRef.current.labParams = labParamsByExp[labExperimentId];
    playbackRef.current.labInspectorOpen = isLabInspectorOpen;
    playbackRef.current.labExploded = isLabExploded;
  }, [
    isPlaying,
    hasStarted,
    spectralMode,
    showPhenomena,
    selectedScientistId,
    isLabMode,
    labExperimentId,
    labParamsByExp,
    isLabInspectorOpen,
    isLabExploded,
  ]);

  const clearExplodeTimers = useCallback(() => {
    explodeTimersRef.current.forEach((id) => window.clearTimeout(id));
    explodeTimersRef.current = [];
  }, []);

  // 每次进入 3D 实验台或切换实验时，自动演示「正常 → 快速展开爆炸图 → 平滑复原」并高亮引导用户看见「爆炸图」按钮
  useEffect(() => {
    clearExplodeTimers();
    if (!isLabMode) {
      setIsLabExploded(false);
      setExplodeGuideVisible(false);
      playbackRef.current.labExploded = false;
      engineRef.current?.snapLabExplode(0);
      return;
    }

    // 起始态严格归零（完整装配状态）
    engineRef.current?.snapLabExplode(0);
    setIsLabExploded(false);
    playbackRef.current.labExploded = false;
    setExplodeGuideVisible(false);

    // 260ms 后快速展开为 3D 爆炸图，并点亮「爆炸图」按钮引导气泡
    const tOpen = window.setTimeout(() => {
      setIsLabExploded(true);
      playbackRef.current.labExploded = true;
      setExplodeGuideVisible(true);
    }, 260);

    // 2450ms 后平滑合拢恢复正常光路，方便用户直接观察实验现象
    const tClose = window.setTimeout(() => {
      setIsLabExploded(false);
      playbackRef.current.labExploded = false;
    }, 2450);

    // 按钮引导提示停留至 5600ms 后淡出，确保用户清晰看见爆炸图按钮位置
    const tHideGuide = window.setTimeout(() => {
      setExplodeGuideVisible(false);
    }, 5600);

    explodeTimersRef.current = [tOpen, tClose, tHideGuide];
    return () => clearExplodeTimers();
  }, [isLabMode, labExperimentId, clearExplodeTimers]);

  const handleToggleLabExploded = useCallback(() => {
    clearExplodeTimers();
    setExplodeGuideVisible(false);
    setIsLabExploded((prev) => {
      const next = !prev;
      playbackRef.current.labExploded = next;
      return next;
    });
  }, [clearExplodeTimers]);

  // Initialize unified original-BGM audio engine + real-time 3D WebGL optical modeling engine
  useEffect(() => {
    const mount = starfieldMountRef.current;
    if (!mount) return;

    const bgm = new BgmEngine({
      onDurationChange: (d) => {
        setDuration(d);
        playbackRef.current.duration = d;
      },
      onPlayStateChange: (playing) => {
        setIsPlaying(playing);
        playbackRef.current.isPlaying = playing;
      },
      onEnded: () => {
        const d = bgm.getDuration();
        setIsPlaying(false);
        setCurrentTime(d);
        playbackRef.current.isPlaying = false;
        playbackRef.current.time = d;
      },
    });
    bgmRef.current = bgm;

    const uiTimer = window.setInterval(() => {
      const t = bgm.getCurrentTime();
      playbackRef.current.time = t;
      setCurrentTime(t);
    }, 60);

    let engine: OpticsStarfieldEngine | null = null;
    try {
      engine = new OpticsStarfieldEngine(mount, {
        getPlaybackState: () => {
          playbackRef.current.time = bgm.getCurrentTime();
          return playbackRef.current;
        },
        sampleAudioEnergy: (elapsed) => bgm.sampleEnergy(elapsed),
        onSelectScientist: (id) => {
          setSelectedScientistId(id);
        },
        onOrbitOffsetChange: (offset) => {
          setIsOrbitOffset(offset);
        },
        onLabTargetHover: (target, screenPos) => {
          setHoveredLabTarget(target);
          setHoveredLabTargetScreenPos(screenPos);
        },
        onLabTargetClick: (target) => {
          setDirectTuneTarget(target);
        },
        onLabCanvasClick: () => {
          setDirectTuneTarget(null);
        },
        onLabelsFrame: (labels: ProjectedStarLabel[]) => {
          // Always-front-facing screen-space text projected from 3D world coordinates (zero distortion!)
          for (let i = 0; i < labels.length; i++) {
            const item = labels[i];
            const el = labelElsRef.current[item.id];
            if (!el) continue;

            if (!item.visible) {
              if (el.style.opacity !== '0') {
                el.style.opacity = '0';
                el.style.pointerEvents = 'none';
              }
              continue;
            }

            el.style.transform = `translate3d(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px, 0) translate(16px, -50%) scale(${item.scale.toFixed(3)})`;
            el.style.opacity = item.opacity.toFixed(3);
            el.style.pointerEvents = item.opacity > 0.25 ? 'auto' : 'none';
            el.style.zIndex =
              item.isSelected || item.isHovered ? '25' : item.isFeatured ? '22' : '15';
            el.dataset.active =
              item.isFeatured || item.isSelected || item.isHovered ? 'true' : 'false';
          }
        },
        onWebglContextLost: () => setWebglLost(true),
      });
      engineRef.current = engine;
    } catch {
      setWebglLost(true);
    }

    return () => {
      window.clearInterval(uiTimer);
      engine?.dispose();
      bgm.dispose();
      engineRef.current = null;
      bgmRef.current = null;
    };
  }, []);

  const handleStart = useCallback(async () => {
    setHasStarted(true);
    engineRef.current?.resetOrbitView();
    if (bgmRef.current) {
      bgmRef.current.seek(0);
      playbackRef.current.time = 0;
      setCurrentTime(0);
      await bgmRef.current.play();
    }
  }, []);

  const handleTogglePlay = useCallback(async () => {
    const bgm = bgmRef.current;
    if (!bgm) return;
    if (bgm.isPaused()) {
      if (bgm.getCurrentTime() >= bgm.getDuration() - 0.3) {
        bgm.seek(0);
        engineRef.current?.resetOrbitView();
      }
      await bgm.play();
    } else {
      bgm.pause();
    }
  }, []);

  const handleReplay = useCallback(async () => {
    const bgm = bgmRef.current;
    if (!bgm) return;
    setSelectedScientistId(null);
    engineRef.current?.resetOrbitView();
    bgm.seek(0);
    playbackRef.current.time = 0;
    setCurrentTime(0);
    await bgm.play();
  }, []);

  const handleSeek = useCallback((time: number) => {
    const bgm = bgmRef.current;
    if (!bgm) return;
    bgm.seek(time);
    playbackRef.current.time = time;
    setCurrentTime(time);
  }, []);

  const handleVolumeChange = useCallback(
    (vol: number) => {
      setVolume(vol);
      if (vol > 0 && isMuted) {
        setIsMuted(false);
        bgmRef.current?.setMuted(false);
      }
      bgmRef.current?.setVolume(vol);
    },
    [isMuted],
  );

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      bgmRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleResetOrbitView = useCallback(() => {
    engineRef.current?.resetOrbitView();
  }, []);

  const handleInspectScientist = useCallback((id: string) => {
    engineRef.current?.focusOnScientist(id);
    setSelectedScientistId(id);
  }, []);

  const handleCloseModal = useCallback(() => {
    setSelectedScientistId(null);
    engineRef.current?.clearScientistFocus();
  }, []);

  const handleSelectFromDirectory = useCallback((scientist: OpticsScientist) => {
    setIsDirectoryOpen(false);
    const bgm = bgmRef.current;
    if (bgm) {
      const targetTime = Math.max(scientist.peakTime, 6.2);
      bgm.seek(targetTime);
      playbackRef.current.time = targetTime;
      setCurrentTime(targetTime);
      bgm.pause();
    }
    setSelectedScientistId(scientist.id);
    window.setTimeout(() => {
      engineRef.current?.focusOnScientist(scientist.id);
    }, 80);
  }, []);

  const handleJumpToMoment = useCallback(async (scientist: OpticsScientist) => {
    const bgm = bgmRef.current;
    setSelectedScientistId(null);
    setIsLabMode(false);
    setHasStarted(true);
    engineRef.current?.resetOrbitView();
    if (bgm) {
      const targetTime = Math.max(6.0, scientist.peakTime - 0.8);
      bgm.seek(targetTime);
      playbackRef.current.time = targetTime;
      setCurrentTime(targetTime);
      await bgm.play();
    }
  }, []);

  const handleInspectFootprint = useCallback((scientist: OpticsScientist) => {
    setSelectedScientistId(null);
    setIsLabMode(false);
    setHasStarted(true);
    const bgm = bgmRef.current;
    if (bgm) {
      const t = bgm.getCurrentTime();
      // If the scientist's star trail hasn't emerged yet or we are outside the star-river era, seek cleanly to their milestone
      if (t < Math.max(5.9, scientist.appearTime + 0.6) || t >= 88.64) {
        const targetTime = Math.min(74.8, Math.max(scientist.peakTime + 1.0, 6.2));
        bgm.seek(targetTime);
        playbackRef.current.time = targetTime;
        setCurrentTime(targetTime);
      }
    }
    engineRef.current?.focusOnScientistFootprint(scientist.id);
  }, []);

  const handleOpenLab = useCallback(() => {
    const bgm = bgmRef.current;
    wasPlayingBeforeLabRef.current = Boolean(hasStarted && bgm && !bgm.isPaused());
    bgm?.pause();
    setSelectedScientistId(null);
    setIsDirectoryOpen(false);
    setIsLabMode(true);
    setIsLabInspectorOpen(typeof window !== 'undefined' ? window.innerWidth >= 1024 : true);
    engineRef.current?.resetOrbitView();
  }, [hasStarted]);

  const handleExitLab = useCallback(async () => {
    setIsLabMode(false);
    setSelectedScientistId(null);
    setDirectTuneTarget(null);
    engineRef.current?.resetOrbitView();
    if (hasStarted && wasPlayingBeforeLabRef.current && bgmRef.current) {
      await bgmRef.current.play();
    }
    wasPlayingBeforeLabRef.current = false;
  }, [hasStarted]);

  const handleSelectLabExperiment = useCallback((id: LabExperimentId) => {
    setLabExperimentId(id);
    setDirectTuneTarget(null);
    engineRef.current?.resetOrbitView();
  }, []);

  const handleChangeLabParam = useCallback(
    (key: string, value: number) => {
      setLabParamsByExp((prev) => {
        const current = { ...prev[labExperimentId], [key]: value };
        // Strictly enforce n2 < n1 for optical fiber total internal reflection
        if (labExperimentId === 'fiber-optic') {
          if (key === 'coreIndex') {
            const maxClad = Number((value - 0.02).toFixed(2));
            if ((current.claddingIndex ?? 1.44) > maxClad) {
              current.claddingIndex = Math.max(1.2, maxClad);
            }
          } else if (key === 'claddingIndex') {
            const maxClad = Number(((current.coreIndex ?? 1.52) - 0.02).toFixed(2));
            current.claddingIndex = Math.min(value, maxClad);
          }
        }
        return { ...prev, [labExperimentId]: current };
      });
    },
    [labExperimentId],
  );

  const handleResetLabParams = useCallback(() => {
    setLabParamsByExp((prev) => ({
      ...prev,
      [labExperimentId]: getDefaultLabParams(labExperimentId),
    }));
  }, [labExperimentId]);

  const handleExportLabPoster = useCallback(
    (signature: string) => {
      const engine = engineRef.current;
      if (!engine) return;
      const preset = getLabPreset(labExperimentId);
      const activeParams = labParamsByExp[labExperimentId];
      const computed = computeLabMetrics(labExperimentId, activeParams);
      engine.captureCenteredCanvas((glCanvas) => {
        exportOpticsPosterPng({
          glCanvas,
          preset,
          computed,
          signature,
          hasEntitlement: true,
        });
      });
    },
    [labExperimentId, labParamsByExp],
  );

  const handleDownloadStandalone = useCallback(async () => {
    if (isDownloadingStandalone) return;
    setIsDownloadingStandalone(true);
    try {
      const res = await fetch('/optics-stars-standalone.html');
      if (!res.ok) throw new Error('download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = '光学群星闪耀时.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      const a = document.createElement('a');
      a.href = '/optics-stars-standalone.html';
      a.download = '光学群星闪耀时.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setIsDownloadingStandalone(false);
    }
  }, [isDownloadingStandalone]);

  const handleExploreFreeFromFinale = useCallback(() => {
    const bgm = bgmRef.current;
    if (bgm) {
      bgm.seek(78.0);
      playbackRef.current.time = 78.0;
      setCurrentTime(78.0);
      bgm.pause();
    }
    engineRef.current?.resetOrbitView();
    setIsDockCollapsed(false);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'Escape') {
        if (selectedScientistId) {
          setSelectedScientistId(null);
          engineRef.current?.clearScientistFocus();
        } else if (isDirectoryOpen) {
          setIsDirectoryOpen(false);
        } else if (isLabMode) {
          void handleExitLab();
        }
        return;
      }

      if (isLabMode) {
        if (e.key === 'r' || e.key === 'R') {
          engineRef.current?.resetOrbitView();
        } else if (e.key === 'h' || e.key === 'H') {
          setIsLabInspectorOpen((prev) => !prev);
        }
        return;
      }

      if (!hasStarted) return;

      if (e.code === 'Space') {
        e.preventDefault();
        void handleTogglePlay();
      } else if (e.key === 'h' || e.key === 'H') {
        setIsDockCollapsed((prev) => !prev);
      } else if (e.key === 'r' || e.key === 'R') {
        engineRef.current?.resetOrbitView();
      } else if (e.code === 'ArrowRight') {
        handleSeek(Math.min(duration, (bgmRef.current?.getCurrentTime() ?? 0) + 5));
      } else if (e.code === 'ArrowLeft') {
        handleSeek(Math.max(0, (bgmRef.current?.getCurrentTime() ?? 0) - 5));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    hasStarted,
    duration,
    selectedScientistId,
    isDirectoryOpen,
    isLabMode,
    handleTogglePlay,
    handleSeek,
    handleExitLab,
  ]);

  const activeCue = getActiveCue(currentTime);
  const featuredScientist = getScientistById(activeCue.featuredScientistId);
  const selectedScientist = getScientistById(selectedScientistId ?? undefined) ?? null;

  const isOverlayFinale =
    hasStarted &&
    (activeCue.phenomenon === 'gravitational-lensing' ||
      activeCue.phenomenon === 'finale-rainbow-halo');
  const showFinaleActions =
    activeCue.phenomenon === 'finale-rainbow-halo' && (!isPlaying || currentTime >= duration - 1.7);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#020409] text-[#F5F2EB]">
      {/* Unified True 3D Three.js Modeled Optical Universe Canvas
          50 Volumetric Glowing Starlight Tubes + 19 True 3D Optical Apparatus Models + UnrealBloom
          Drag 360° & scroll to zoom smoothly at ANY time without interrupting playback */}
      <div
        ref={starfieldMountRef}
        aria-label="3D 光学科学家星轨与三维光学实验建模画布"
        className="fixed inset-0 z-[2] w-full h-full"
      />

      {/* Graceful WebGL Context Loss Fallback */}
      {webglLost && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#020409] p-6 text-center">
          <p className="font-editorial text-xl text-[#FFFDF7]">三维渲染上下文已断开</p>
          <p className="mt-2 text-sm text-[#A8A196]">请刷新页面以恢复实时 3D 光学星河场景。</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-lg bg-[#F5D38E] px-4 py-2 text-xs font-semibold text-[#060912] cursor-pointer"
          >
            刷新恢复
          </button>
        </div>
      )}

      {/* Always-Front-Facing 3D-to-2D Projected Chinese Serif Star Names (Zero Distortion at Any Angle) */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {OPTICS_SCIENTISTS.map((sci) => (
          <button
            key={sci.id}
            ref={(el) => {
              labelElsRef.current[sci.id] = el;
            }}
            type="button"
            onClick={() => handleInspectScientist(sci.id)}
            style={{ opacity: 0, transform: 'translate3d(-9999px, -9999px, 0)' }}
            className="absolute top-0 left-0 will-change-transform origin-left font-editorial text-xs sm:text-sm tracking-[0.06em] text-[#F4EFE4] hover:text-[#F5D38E] data-[active=true]:text-[#FFFDF7] data-[active=true]:font-semibold star-text-shadow cursor-pointer whitespace-nowrap transition-colors duration-150 focus-visible:outline-1 focus-visible:outline-[#F5D38E]"
          >
            {sci.name}
          </button>
        ))}
      </div>

      {/* Top-Left Editorial Title, Year & Featured Scientist Card (Always Front-Facing, Zero Distortion) */}
      <TopLeftHud
        cue={activeCue}
        currentTime={currentTime}
        featuredScientist={featuredScientist}
        visible={hasStarted && !isLabMode}
        onInspectScientist={handleInspectScientist}
      />

      {/* Quiet Top-Right 3D Interaction Guidance */}
      {hasStarted && !isLabMode && !selectedScientist && (
        <div
          className={`pointer-events-none fixed top-6 right-7 z-20 text-right star-text-shadow transition-opacity duration-500 hidden md:block ${
            isOrbitOffset ? 'opacity-90' : 'opacity-72'
          }`}
        >
          <div className="text-[11px] font-medium tracking-[0.12em] text-[#F5D38E]/90">
            {isOrbitOffset ? '3D 自由环视中 · 双击画面或按 R 归位' : '实时 3D 光学建模 · 拖拽旋转不影响播放'}
          </div>
          <div className="mt-0.5 text-[11px] text-[#BEB7AA]">
            左键拖拽 360° 立体旋转 · 滚轮缩放 · 点击星核或姓名查阅详情
          </div>
        </div>
      )}

      {/* Bottom Narrative Subtitle (Always Front-Facing, Zero Distortion) */}
      <SubtitleBar
        text={activeCue.subtitle}
        visible={
          hasStarted &&
          !isLabMode &&
          activeCue.phenomenon !== 'finale-rainbow-halo' &&
          !selectedScientist
        }
        dockCollapsed={isDockCollapsed}
      />

      {/* Gravitational Lensing Frontier Questions & Rainbow Halo Finale Title (Always Front-Facing) */}
      <FinaleTitleOverlay
        phenomenon={activeCue.phenomenon}
        localTime={Math.max(0, currentTime - activeCue.startTime)}
        visible={isOverlayFinale && !isLabMode}
        showActions={showFinaleActions}
        onReplay={handleReplay}
        onExploreFree={handleExploreFreeFromFinale}
        onOpenLab={handleOpenLab}
      />

      {/* Unified Collapsible Bottom Control Dock */}
      {hasStarted && !isLabMode && (
        <ControlDock
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          volume={volume}
          isMuted={isMuted}
          isOrbitOffset={isOrbitOffset}
          spectralMode={spectralMode}
          showPhenomena={showPhenomena}
          isCollapsed={isDockCollapsed}
          scientistCount={OPTICS_SCIENTISTS.length}
          showDownloadStandalone={!isStandaloneRuntime}
          isDownloadingStandalone={isDownloadingStandalone}
          onTogglePlay={handleTogglePlay}
          onReplay={handleReplay}
          onSeek={handleSeek}
          onVolumeChange={handleVolumeChange}
          onToggleMute={handleToggleMute}
          onResetOrbitView={handleResetOrbitView}
          onToggleSpectralMode={() => setSpectralMode((v) => !v)}
          onTogglePhenomena={() => setShowPhenomena((v) => !v)}
          onOpenDirectory={() => setIsDirectoryOpen(true)}
          onOpenLab={handleOpenLab}
          onToggleCollapse={() => setIsDockCollapsed((v) => !v)}
          onDownloadStandalone={handleDownloadStandalone}
        />
      )}

      {/* Real-Time Physics-Coupled 3D Interactive Optics Lab Overlay */}
      <OpticsLabOverlay
        visible={isLabMode}
        experimentId={labExperimentId}
        params={labParamsByExp[labExperimentId]}
        isOrbitOffset={isOrbitOffset}
        isInspectorOpen={isLabInspectorOpen}
        isExploded={isLabExploded}
        explodeGuideVisible={explodeGuideVisible}
        directTuneTarget={directTuneTarget}
        hoveredTarget={hoveredLabTarget}
        hoveredTargetScreenPos={hoveredLabTargetScreenPos}
        onCloseDirectTune={() => setDirectTuneTarget(null)}
        onDismissExplodeGuide={() => setExplodeGuideVisible(false)}
        onToggleExploded={handleToggleLabExploded}
        onExit={() => void handleExitLab()}
        onSelectExperiment={handleSelectLabExperiment}
        onChangeParam={handleChangeLabParam}
        onResetParams={handleResetLabParams}
        onResetCamera={handleResetOrbitView}
        onToggleInspector={() => setIsLabInspectorOpen((v) => !v)}
        onInspectScientist={(id) => setSelectedScientistId(id)}
        onExportPoster={handleExportLabPoster}
        getRecordingCanvas={() => engineRef.current?.getCanvasElement() ?? null}
      />

      {/* Opening Curtain */}
      <IntroCurtain
        visible={!hasStarted && !isLabMode}
        scientistCount={OPTICS_SCIENTISTS.length}
        showDownloadStandalone={!isStandaloneRuntime}
        isDownloadingStandalone={isDownloadingStandalone}
        onStart={handleStart}
        onOpenLab={handleOpenLab}
        onDownloadStandalone={handleDownloadStandalone}
      />

      {/* Detailed Scientist Concrete Contribution Modal */}
      <ScientistDossierModal
        scientist={selectedScientist}
        onClose={handleCloseModal}
        onSelectScientist={(id) => {
          setSelectedScientistId(id);
          if (!isLabMode) {
            engineRef.current?.focusOnScientist(id);
          }
        }}
        onJumpToMoment={handleJumpToMoment}
        onInspectFootprint={handleInspectFootprint}
        onOpenDedicatedLab={(sci) => {
          const labInfo = getScientistDedicatedLab(sci);
          setLabExperimentId(labInfo.labId);
          setLabParamsByExp((prev) => ({
            ...prev,
            [labInfo.labId]: {
              ...prev[labInfo.labId],
              ...labInfo.paramOverrides,
            },
          }));
          setIsLabMode(true);
          setIsLabInspectorOpen(typeof window !== 'undefined' ? window.innerWidth >= 1024 : true);
          setDirectTuneTarget(null);
          engineRef.current?.resetOrbitView();
        }}
      />

      {/* Searchable & Era-Filterable Scientist Directory */}
      <DirectoryDrawer
        open={isDirectoryOpen}
        onClose={() => setIsDirectoryOpen(false)}
        onSelectScientist={handleSelectFromDirectory}
      />
    </main>
  );
}
