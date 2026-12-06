import { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, Compass } from 'lucide-react';
import {
  BGM_DEFAULT_DURATION,
  OPTICS_SCIENTISTS,
  getActiveCue,
  getScientistById,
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
import { OpticsLabOverlay, type ActiveLabPartPopup } from './components/OpticsLabOverlay';
import { AiExploreDrawer } from './components/AiExploreDrawer';
import { LearningPathModal } from './components/LearningPathModal';
import {
  computeLabMetrics,
  getAllDefaultLabParams,
  getDefaultLabParams,
  getLabPreset,
  type LabExperimentId,
  type LabParamValues,
} from './data/opticsLabPresets';
import { getScientist3DLabProfile } from './data/scientist3DLabMap';
import { exportOpticsPosterPng } from './utils/labMediaExport';
import { fetchBackendHealth } from './services/aiClient';
import type { BackendHealthStatus } from './types/aiExplore';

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

  // AI Tutor Drawer + Learning Path Modal + Backend Health state
  const [isAiDrawerOpen, setIsAiDrawerOpen] = useState(false);
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | null>(null);
  const [isLearningPathOpen, setIsLearningPathOpen] = useState(false);
  const [backendHealth, setBackendHealth] = useState<BackendHealthStatus | null>(null);

  // Interactive 3D Optics Lab Mode state
  const [isLabMode, setIsLabMode] = useState(false);
  const [labExperimentId, setLabExperimentId] = useState<LabExperimentId>('newton-prism');
  const [activeLabScientistId, setActiveLabScientistId] = useState<string | null>('newton');
  const [labParamsByExp, setLabParamsByExp] = useState<Record<LabExperimentId, LabParamValues>>(
    () => getAllDefaultLabParams(),
  );
  const [isLabInspectorOpen, setIsLabInspectorOpen] = useState(true);
  const [hoveredLabPart, setHoveredLabPart] = useState<ActiveLabPartPopup | null>(null);
  const [activeLabPartPopup, setActiveLabPartPopup] = useState<ActiveLabPartPopup | null>(null);
  const wasPlayingBeforeLabRef = useRef(false);

  useEffect(() => {
    void fetchBackendHealth().then((status) => {
      if (status) setBackendHealth(status);
    });
  }, []);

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
  ]);

  // Initialize BGM audio engine + real-time 3D WebGL optical modeling engine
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
        onHoverLabPart: (part, clientX, clientY) => {
          setHoveredLabPart(part ? { part, x: clientX, y: clientY } : null);
        },
        onClickLabPart: (part, clientX, clientY) => {
          setActiveLabPartPopup({ part, x: clientX, y: clientY });
        },
        onClickLabEmpty: () => {
          setActiveLabPartPopup(null);
        },
        onLabelsFrame: (labels: ProjectedStarLabel[]) => {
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
    setHasStarted(true);
    setIsLabMode(false);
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
      if (t < Math.max(5.9, scientist.appearTime + 0.6) || t >= 88.64) {
        const targetTime = Math.min(74.8, Math.max(scientist.peakTime + 1.0, 6.2));
        bgm.seek(targetTime);
        playbackRef.current.time = targetTime;
        setCurrentTime(targetTime);
      }
    }
    engineRef.current?.focusOnScientistFootprint(scientist.id);
  }, []);

  const handleOpenLab = useCallback(
    (targetExp?: LabExperimentId) => {
      const bgm = bgmRef.current;
      wasPlayingBeforeLabRef.current = Boolean(hasStarted && bgm && !bgm.isPaused());
      bgm?.pause();
      setSelectedScientistId(null);
      setIsDirectoryOpen(false);
      if (targetExp) setLabExperimentId(targetExp);
      setIsLabMode(true);
      setIsLabInspectorOpen(true);
      engineRef.current?.resetOrbitView();
    },
    [hasStarted],
  );

  const handleExitLab = useCallback(async () => {
    setIsLabMode(false);
    setSelectedScientistId(null);
    setHoveredLabPart(null);
    setActiveLabPartPopup(null);
    engineRef.current?.resetOrbitView();
    if (hasStarted && wasPlayingBeforeLabRef.current && bgmRef.current) {
      await bgmRef.current.play();
    }
    wasPlayingBeforeLabRef.current = false;
  }, [hasStarted]);

  const handleSelectLabExperiment = useCallback((id: LabExperimentId) => {
    setLabExperimentId(id);
    setActiveLabScientistId(getLabPreset(id).scientistId);
    setHoveredLabPart(null);
    setActiveLabPartPopup(null);
    engineRef.current?.resetOrbitView();
  }, []);

  /** 在 3D 实验台中直接切换至任意一位科学家的专属 3D 实验与经典参数 */
  const handleSelectScientistLab = useCallback(
    (scientistId: string) => {
      const profile = getScientist3DLabProfile(scientistId);
      const bgm = bgmRef.current;
      if (!isLabMode) {
        wasPlayingBeforeLabRef.current = Boolean(hasStarted && bgm && !bgm.isPaused());
        bgm?.pause();
      }
      setSelectedScientistId(null);
      setIsDirectoryOpen(false);
      setHoveredLabPart(null);
      setActiveLabPartPopup(null);
      setActiveLabScientistId(scientistId);
      setLabExperimentId(profile.experimentId);
      setLabParamsByExp((prev) => ({
        ...prev,
        [profile.experimentId]: {
          ...getDefaultLabParams(profile.experimentId),
          ...profile.params,
        },
      }));
      setIsLabMode(true);
      setIsLabInspectorOpen(true);
      engineRef.current?.resetOrbitView();
    },
    [hasStarted, isLabMode],
  );

  const handleChangeLabParam = useCallback(
    (key: string, value: number) => {
      setLabParamsByExp((prev) => {
        const current = { ...prev[labExperimentId], [key]: value };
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

  /** AI 导师或学习路径一键驱动 3D 实验台与实时参数 */
  const handleAiApplyLabParams = useCallback(
    (experimentId: LabExperimentId, nextParams?: LabParamValues) => {
      const bgm = bgmRef.current;
      if (!isLabMode) {
        wasPlayingBeforeLabRef.current = Boolean(hasStarted && bgm && !bgm.isPaused());
        bgm?.pause();
      }
      setSelectedScientistId(null);
      setIsDirectoryOpen(false);
      setLabExperimentId(experimentId);
      setIsLabMode(true);
      setIsLabInspectorOpen(true);
      if (nextParams && Object.keys(nextParams).length > 0) {
        setLabParamsByExp((prev) => {
          const merged = {
            ...getDefaultLabParams(experimentId),
            ...prev[experimentId],
            ...nextParams,
          };
          if (experimentId === 'fiber-optic') {
            const maxClad = Number(((merged.coreIndex ?? 1.52) - 0.02).toFixed(2));
            if ((merged.claddingIndex ?? 1.44) > maxClad) {
              merged.claddingIndex = Math.max(1.2, maxClad);
            }
          }
          return { ...prev, [experimentId]: merged };
        });
      }
      engineRef.current?.resetOrbitView();
    },
    [hasStarted, isLabMode],
  );

  const handleOpenAiTutor = useCallback((prompt?: string) => {
    if (prompt) {
      setAiInitialPrompt(prompt);
    }
    setIsAiDrawerOpen(true);
  }, []);

  const handleFocusScientistFromAi = useCallback((scientistId: string) => {
    const sci = getScientistById(scientistId);
    if (!sci) return;
    setIsAiDrawerOpen(false);
    setHasStarted(true);
    setIsLabMode(false);
    const bgm = bgmRef.current;
    if (bgm) {
      const targetTime = Math.max(sci.peakTime, 6.2);
      bgm.seek(targetTime);
      playbackRef.current.time = targetTime;
      setCurrentTime(targetTime);
      bgm.pause();
    }
    setSelectedScientistId(sci.id);
    window.setTimeout(() => {
      engineRef.current?.focusOnScientist(sci.id);
    }, 80);
  }, []);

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
        });
      });
    },
    [labExperimentId, labParamsByExp],
  );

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
        if (activeLabPartPopup) {
          setActiveLabPartPopup(null);
        } else if (isLearningPathOpen) {
          setIsLearningPathOpen(false);
        } else if (isAiDrawerOpen) {
          setIsAiDrawerOpen(false);
        } else if (selectedScientistId) {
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
    activeLabPartPopup,
    isLearningPathOpen,
    isAiDrawerOpen,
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
      {/* Unified True 3D Three.js Modeled Optical Universe Canvas */}
      <div
        ref={starfieldMountRef}
        aria-label="追光 3D 光学科学家星轨与三维光学实验建模画布"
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

      {/* Always-Front-Facing 3D-to-2D Projected Chinese Serif Star Names */}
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

      {/* Top-Left Editorial Title, Year & Featured Scientist Card */}
      <TopLeftHud
        cue={activeCue}
        currentTime={currentTime}
        featuredScientist={featuredScientist}
        visible={hasStarted && !isLabMode}
        onInspectScientist={handleInspectScientist}
      />

      {/* Top-Right AI Quick Entry Pills & 3D Interaction Guidance */}
      {hasStarted && !isLabMode && !selectedScientist && (
        <div className="fixed top-6 right-7 z-20 flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleOpenAiTutor()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#38BDF8]/55 bg-[#071526]/90 px-3.5 py-1.5 text-xs font-semibold tracking-wider text-[#E0F2FE] hover:bg-[#38BDF8]/22 transition-all cursor-pointer shadow-[0_6px_24px_rgba(0,0,0,0.45)]"
            >
              <Bot className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>AI 追光导师 · 对话调实验</span>
            </button>
            <button
              type="button"
              onClick={() => setIsLearningPathOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#F5D38E]/45 bg-[#060B16]/88 px-3 py-1.5 text-xs font-medium text-[#FCE3AE] hover:bg-[#F5D38E]/18 transition-all cursor-pointer shadow-[0_6px_24px_rgba(0,0,0,0.45)]"
            >
              <Compass className="w-3.5 h-3.5 text-[#F5D38E]" />
              <span>AI 追光路线</span>
            </button>
          </div>

          <div
            className={`pointer-events-none text-right star-text-shadow transition-opacity duration-500 hidden md:block ${
              isOrbitOffset ? 'opacity-90' : 'opacity-72'
            }`}
          >
            <div className="text-[11px] font-medium tracking-[0.12em] text-[#F5D38E]/90">
              {isOrbitOffset ? '3D 自由环视中 · 双击画面或按 R 归位' : '实时 3D 光学建模 · 拖拽旋转不影响播放'}
            </div>
            <div className="mt-0.5 text-[11px] text-[#BEB7AA]">
              点击任意星核查阅科学家档案与知乎社区思辨对照
            </div>
          </div>
        </div>
      )}

      {/* Bottom Narrative Subtitle */}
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

      {/* Gravitational Lensing Frontier Questions & Rainbow Halo Finale Title */}
      <FinaleTitleOverlay
        phenomenon={activeCue.phenomenon}
        localTime={Math.max(0, currentTime - activeCue.startTime)}
        visible={isOverlayFinale && !isLabMode}
        showActions={showFinaleActions}
        onReplay={handleReplay}
        onExploreFree={handleExploreFreeFromFinale}
        onOpenLab={() => handleOpenLab()}
        onOpenAiTutor={() => handleOpenAiTutor()}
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
          onTogglePlay={handleTogglePlay}
          onReplay={handleReplay}
          onSeek={handleSeek}
          onVolumeChange={handleVolumeChange}
          onToggleMute={handleToggleMute}
          onResetOrbitView={handleResetOrbitView}
          onToggleSpectralMode={() => setSpectralMode((v) => !v)}
          onTogglePhenomena={() => setShowPhenomena((v) => !v)}
          onOpenDirectory={() => setIsDirectoryOpen(true)}
          onOpenLab={() => handleOpenLab()}
          onOpenAiTutor={() => handleOpenAiTutor()}
          onOpenLearningPath={() => setIsLearningPathOpen(true)}
          onToggleCollapse={() => setIsDockCollapsed((v) => !v)}
        />
      )}

      {/* Real-Time Physics-Coupled 3D Interactive Optics Lab Overlay */}
      <OpticsLabOverlay
        visible={isLabMode}
        experimentId={labExperimentId}
        activeScientistId={activeLabScientistId}
        params={labParamsByExp[labExperimentId]}
        isOrbitOffset={isOrbitOffset}
        isInspectorOpen={isLabInspectorOpen}
        hoveredPart={hoveredLabPart}
        activePartPopup={activeLabPartPopup}
        onDismissPartPopup={() => setActiveLabPartPopup(null)}
        onExit={() => void handleExitLab()}
        onSelectExperiment={handleSelectLabExperiment}
        onSelectScientistLab={handleSelectScientistLab}
        onChangeParam={handleChangeLabParam}
        onResetParams={handleResetLabParams}
        onResetCamera={handleResetOrbitView}
        onToggleInspector={() => setIsLabInspectorOpen((v) => !v)}
        onInspectScientist={(id) => setSelectedScientistId(id)}
        onOpenAiTutor={(prompt) => handleOpenAiTutor(prompt)}
        onExportPoster={handleExportLabPoster}
        getRecordingCanvas={() => engineRef.current?.getCanvasElement() ?? null}
      />

      {/* Opening Curtain */}
      <IntroCurtain
        visible={!hasStarted && !isLabMode}
        scientistCount={OPTICS_SCIENTISTS.length}
        onStart={handleStart}
        onOpenLab={() => handleOpenLab()}
        onOpenAiTutor={() => handleOpenAiTutor()}
        onOpenLearningPath={() => setIsLearningPathOpen(true)}
      />

      {/* Detailed Scientist Modal + Zhihu Community Insights */}
      <ScientistDossierModal
        scientist={selectedScientist}
        onClose={handleCloseModal}
        onSelectScientist={(id) => {
          setSelectedScientistId(id);
          engineRef.current?.focusOnScientist(id);
        }}
        onJumpToMoment={handleJumpToMoment}
        onInspectFootprint={handleInspectFootprint}
        onLaunchScientist3DLab={handleSelectScientistLab}
        onAskAi={(q) => handleOpenAiTutor(q)}
      />

      {/* Searchable & Era-Filterable Scientist Directory */}
      <DirectoryDrawer
        open={isDirectoryOpen}
        onClose={() => setIsDirectoryOpen(false)}
        onSelectScientist={handleSelectFromDirectory}
      />

      {/* AI Optics Tutor Drawer with Real-Time 3D Lab Parameter Control */}
      <AiExploreDrawer
        open={isAiDrawerOpen}
        onClose={() => setIsAiDrawerOpen(false)}
        currentExperimentId={labExperimentId}
        currentParams={labParamsByExp[labExperimentId]}
        isLabMode={isLabMode}
        selectedScientistId={selectedScientistId}
        health={backendHealth}
        initialPrompt={aiInitialPrompt}
        onConsumeInitialPrompt={() => setAiInitialPrompt(null)}
        onApplyLabParams={handleAiApplyLabParams}
        onFocusScientist={handleFocusScientistFromAi}
      />

      {/* AI Personalized Learning Path Planner Modal */}
      <LearningPathModal
        open={isLearningPathOpen}
        onClose={() => setIsLearningPathOpen(false)}
        onLaunchLabStep={(expId, params) => handleAiApplyLabParams(expId, params)}
        onInspectScientist={(sciId) => handleFocusScientistFromAi(sciId)}
        onAskAiAboutChallenge={(q) => handleOpenAiTutor(q)}
      />
    </main>
  );
}
