import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  type LensMode,
  type ParticleMode,
  type FilterMode,
  type BaseStyle,
  type LedColorMode,
  type Particle,
  type SlideSpeedId,
  type VideoDurationId,
  type TransitionStyleId,
  SLIDE_SPEED_OPTIONS,
  VIDEO_DURATION_OPTIONS,
  TRANSITION_OPTIONS,
  STYLE_PRESETS,
  LENS_OPTIONS,
  PARTICLE_OPTIONS,
  FILTER_OPTIONS,
  BASE_OPTIONS,
  LED_COLORS,
} from './types';
import { TsumButton, SlideOptionGroup, triggerHaptic } from './components/TsumUI';
import { soundEngine } from './utils/soundEngine';
import {
  drawSevenSegmentText,
  createDefaultSampleImage,
  detectImageIsNight,
  extractColorsFromSource,
  drawAmbientGlassBackdrop,
  drawBlurredPhotoBackdrop,
  drawBlurredSourceInRect,
  renderWorldInsideSphere,
  drawParallaxCrystalLayer,
  renderInsideDomeWorld,
  drawPlanetariumDomeOverlay,
  createRealisticBaseCanvas,
  drawEngravedPlate,
  drawPinchingFingers,
  renderTinyPlanet,
  createGrainCanvas,
  drawTransitionOverlay,
  drawDigicamHud,
  drawWatermark,
} from './utils/glassEngine';

type TweakSubTab = 'main' | 'effect' | 'filter';
type PointerPoint = { x: number; y: number };

type PhotoSettings = {
  activePresetId: string;
  lensMode: LensMode;
  particleMode: ParticleMode;
  filterMode: FilterMode;
  baseStyle: BaseStyle;
  marbleInvert: boolean;
  handHold: boolean;
  lensOffsetX: number;
  lensOffsetY: number;
  marbleCenterY: number;
  bgStyle: 'photo' | 'dark';
  bgBlur: number;
  lightIntensity: number;
  planetZoom: number;
  planetAngle: number;
  dateText: string;
  plateText: string;
  ledColor: LedColorMode;
  showStamp: boolean;
  showDigicamHud: boolean;
};

type PhotoItem = {
  source: HTMLImageElement | HTMLCanvasElement;
  isNight: boolean;
  colors: string[];
  sphereNormal: HTMLCanvasElement;
  sphereInvert: HTMLCanvasElement;
  insideDome: HTMLCanvasElement;
  planet: HTMLCanvasElement;
  settings: PhotoSettings;
};

const MAX_PHOTOS = 30;
const INTRO_DURATION_MS = 1600;
const WELCOME_SEEN_KEY = 'glass-cam-welcome-seen-v1';

const TWEAK_TABS: { id: TweakSubTab; label: string }[] = [
  { id: 'main', label: 'メイン' },
  { id: 'effect', label: 'エフェクト' },
  { id: 'filter', label: 'フィルター' },
];

const SETTINGS_STORAGE_KEY = 'glass-cam-settings-v7';

type SavedSettings = {
  activePresetId: string;
  lensMode: LensMode;
  particleMode: ParticleMode;
  filterMode: FilterMode;
  baseStyle: BaseStyle;
  marbleInvert: boolean;
  handHold: boolean;
  lensOffsetX: number;
  lensOffsetY: number;
  marbleCenterY: number;
  bgStyle: 'photo' | 'dark';
  bgBlur: number;
  lightIntensity: number;
  ledColor: LedColorMode;
  showStamp: boolean;
  showDigicamHud: boolean;
  plateText: string;
  slideSpeedId: SlideSpeedId;
  videoDurationId: VideoDurationId;
  transitionStyle: TransitionStyleId;
  introHook: boolean;
  beatSyncAudio: boolean;
  showWatermark: boolean;
};

function loadInitialSettings(): SavedSettings {
  const defaults: SavedSettings = {
    activePresetId: 'clear_marble',
    lensMode: 'marble',
    particleMode: 'none',
    filterMode: 'clear',
    baseStyle: 'wood',
    marbleInvert: false,
    handHold: false,
    lensOffsetX: 0,
    lensOffsetY: 0.14,
    marbleCenterY: 346,
    bgStyle: 'photo',
    bgBlur: 7,
    lightIntensity: 60,
    ledColor: 'cream',
    showStamp: true,
    showDigicamHud: false,
    plateText: 'TOKYO 2026',
    slideSpeedId: '0.3',
    videoDurationId: '5',
    transitionStyle: 'af_bounce',
    introHook: true,
    beatSyncAudio: false,
    showWatermark: true,
  };

  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

function getTodayFormatted(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

function formatFileDate(lastModified?: number): string {
  if (!lastModified) return getTodayFormatted();
  const d = new Date(lastModified);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

function createAutoSettingsForPhoto(isNight: boolean, dateStr: string, defaultPlateText: string): PhotoSettings {
  const presetId = isNight ? 'memory_dome' : 'clear_marble';
  const preset = STYLE_PRESETS.find((p) => p.id === presetId) || STYLE_PRESETS[0];
  return {
    activePresetId: preset.id,
    lensMode: preset.lensMode,
    particleMode: preset.particleMode,
    filterMode: preset.filterMode,
    baseStyle: preset.baseStyle,
    marbleInvert: preset.marbleInvert,
    handHold: preset.handHold,
    lensOffsetX: 0,
    lensOffsetY: 0.14,
    marbleCenterY: 346,
    bgStyle: preset.bgStyle,
    bgBlur: preset.bgBlur,
    lightIntensity: preset.lightIntensity,
    planetZoom: 1.0,
    planetAngle: 0,
    dateText: dateStr,
    plateText: defaultPlateText,
    ledColor: preset.ledColor,
    showStamp: true,
    showDigicamHud: Boolean(preset.showDigicamHud),
  };
}

function ThickTouchBar({
  label,
  valueText,
  ratio,
  onChangeRatio,
}: {
  label: string;
  valueText: string;
  ratio: number;
  onChangeRatio: (nextRatio: number) => void;
}) {
  const barRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<boolean>(false);

  const updateFromClientX = (clientX: number) => {
    const el = barRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const clamped = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onChangeRatio(clamped);
  };

  return (
    <div
      ref={barRef}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        draggingRef.current = true;
        triggerHaptic(false);
        updateFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        updateFromClientX(e.clientX);
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
      style={{
        position: 'relative',
        flex: 1,
        minWidth: 0,
        height: '26px',
        borderRadius: '8px',
        backgroundColor: '#121215',
        border: '1px solid #383840',
        overflow: 'hidden',
        cursor: 'ew-resize',
        touchAction: 'none',
        userSelect: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 8px',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          bottom: 0,
          width: `${Math.round(ratio * 100)}%`,
          background: 'linear-gradient(90deg, rgba(255,159,28,0.28) 0%, rgba(255,159,28,0.68) 100%)',
          borderRight: '2px solid #FFC34D',
          pointerEvents: 'none',
        }}
      />
      <span style={{ position: 'relative', zIndex: 1, fontSize: '10px', color: '#f5f5f7', whiteSpace: 'nowrap' }}>
        {label}
      </span>
      <span
        style={{
          position: 'relative',
          zIndex: 1,
          fontSize: '10px',
          color: '#FFC34D',
          fontFamily: '"Share Tech Mono", monospace',
        }}
      >
        {valueText}
      </span>
    </div>
  );
}

export function App() {
  const initial = useRef<SavedSettings>(loadInitialSettings()).current;

  // 初回訪問時は「説明＆はじめる」ページを表示
  const [showWelcome, setShowWelcome] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(WELCOME_SEEN_KEY);
    } catch {
      return true;
    }
  });

  const handleStartApp = () => {
    triggerHaptic(true);
    try {
      localStorage.setItem(WELCOME_SEEN_KEY, '1');
    } catch {
      // ignore
    }
    setShowWelcome(false);
    // 開始直後にピント送り演出を1回見せる
    introStartRef.current = performance.now();
  };

  const [activePresetId, setActivePresetId] = useState<string>(initial.activePresetId);
  const [lensMode, setLensMode] = useState<LensMode>(initial.lensMode);
  const [particleMode, setParticleMode] = useState<ParticleMode>(initial.particleMode);
  const [filterMode, setFilterMode] = useState<FilterMode>(initial.filterMode);
  const [baseStyle, setBaseStyle] = useState<BaseStyle>(initial.baseStyle);
  const [marbleInvert, setMarbleInvert] = useState<boolean>(initial.marbleInvert);
  const [handHold, setHandHold] = useState<boolean>(initial.handHold);
  const [lensOffsetX, setLensOffsetX] = useState<number>(initial.lensOffsetX);
  const [lensOffsetY, setLensOffsetY] = useState<number>(initial.lensOffsetY);
  const [marbleCenterY, setMarbleCenterY] = useState<number>(initial.marbleCenterY);

  const [bgStyle, setBgStyle] = useState<'photo' | 'dark'>(initial.bgStyle);
  const [hasCustomBg, setHasCustomBg] = useState<boolean>(false);
  const [bgBlur, setBgBlur] = useState<number>(initial.bgBlur);
  const [lightIntensity, setLightIntensity] = useState<number>(initial.lightIntensity);

  const [planetZoom, setPlanetZoom] = useState<number>(1.0);
  const [planetAngle, setPlanetAngle] = useState<number>(0);

  const [plateText, setPlateText] = useState<string>(initial.plateText);
  const [dateText, setDateText] = useState<string>(() => getTodayFormatted());
  const [ledColor, setLedColor] = useState<LedColorMode>(initial.ledColor);
  const [showStamp, setShowStamp] = useState<boolean>(initial.showStamp);
  const [showDigicamHud, setShowDigicamHud] = useState<boolean>(initial.showDigicamHud);

  const [slideSpeedId, setSlideSpeedId] = useState<SlideSpeedId>(initial.slideSpeedId);
  const [videoDurationId, setVideoDurationId] = useState<VideoDurationId>(initial.videoDurationId);
  const [transitionStyle, setTransitionStyle] = useState<TransitionStyleId>(initial.transitionStyle);
  const [introHook, setIntroHook] = useState<boolean>(initial.introHook);
  const [beatSyncAudio, setBeatSyncAudio] = useState<boolean>(initial.beatSyncAudio);
  const [showWatermark, setShowWatermark] = useState<boolean>(initial.showWatermark);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(false);

  const [barMode, setBarMode] = useState<'primary' | 'secondary'>('primary');

  const [openDrawer, setOpenDrawer] = useState<'none' | 'text' | 'video' | 'tweak'>('none');
  const [tweakTab, setTweakTab] = useState<TweakSubTab>('main');

  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordProgress, setRecordProgress] = useState<number>(0);
  const [savedPreviewUrl, setSavedPreviewUrl] = useState<string | null>(null);
  const [savedVideoUrl, setSavedVideoUrl] = useState<string | null>(null);
  const savedVideoFileRef = useRef<File | null>(null);

  const [photoCount, setPhotoCount] = useState<number>(1);
  const [currentPhotoIdx, setCurrentPhotoIdx] = useState<number>(0);

  const [soundOn, setSoundOn] = useState<boolean>(false);
  const [sensorActive, setSensorActive] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const albumInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);
  const plateInputRef = useRef<HTMLInputElement | null>(null);

  const photoItemsRef = useRef<PhotoItem[]>([]);
  const currentIdxRef = useRef<number>(0);
  const prevIdxRef = useRef<number | null>(null);
  const transitionStartRef = useRef<number>(0);
  const isLoadingItemSettingsRef = useRef<boolean>(false);

  const introStartRef = useRef<number | null>(null);
  const isRecordingRef = useRef<boolean>(false);
  const transitionStyleRef = useRef<TransitionStyleId>(initial.transitionStyle);
  const showWatermarkRef = useRef<boolean>(initial.showWatermark);
  const transitionDurRef = useRef<number>(150);

  const customBgImageRef = useRef<HTMLImageElement | HTMLCanvasElement | null>(null);
  const hasCustomBgRef = useRef<boolean>(false);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const grainRef = useRef<HTMLCanvasElement | null>(null);

  const particlesRef = useRef<Particle[]>([]);
  const particleModeRef = useRef<ParticleMode>(initial.particleMode);

  const targetTiltRef = useRef<PointerPoint>({ x: 0, y: 0 });
  const smoothTiltRef = useRef<PointerPoint>({ x: 0, y: 0 });
  const lastShakeTimeRef = useRef<number>(0);

  const activePointersRef = useRef<Record<number, PointerPoint>>({});
  const gestureRef = useRef<{
    mode: 'none' | 'inner' | 'outer' | 'pinch';
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
    startMarbleY: number;
    startPinchDist: number;
    startBlur: number;
    moved: boolean;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startOffsetX: 0,
    startOffsetY: 0.14,
    startMarbleY: 346,
    startPinchDist: 0,
    startBlur: 7,
    moved: false,
  });

  const currentSpeedSec = SLIDE_SPEED_OPTIONS.find((opt) => opt.id === slideSpeedId)?.sec ?? 0.3;

  useEffect(() => {
    transitionDurRef.current = Math.min(280, Math.max(110, currentSpeedSec * 1000 * 0.72));
  }, [currentSpeedSec]);

  useEffect(() => {
    transitionStyleRef.current = transitionStyle;
  }, [transitionStyle]);

  useEffect(() => {
    showWatermarkRef.current = showWatermark;
  }, [showWatermark]);

  useEffect(() => {
    isRecordingRef.current = isRecording;
  }, [isRecording]);

  const computedDurationSec =
    videoDurationId === 'auto'
      ? Math.max(2, Math.min(30, Math.round(Math.max(1, photoCount) * currentSpeedSec * 10) / 10))
      : Number(videoDurationId);

  const showBanner = useCallback((msg: string, duration = 2600) => {
    setStatusBanner(msg);
    setTimeout(() => {
      setStatusBanner((prev) => (prev === msg ? null : prev));
    }, duration);
  }, []);

  useEffect(() => {
    if (isLoadingItemSettingsRef.current) return;

    const currentSettings: PhotoSettings = {
      activePresetId,
      lensMode,
      particleMode,
      filterMode,
      baseStyle,
      marbleInvert,
      handHold,
      lensOffsetX,
      lensOffsetY,
      marbleCenterY,
      bgStyle,
      bgBlur,
      lightIntensity,
      planetZoom,
      planetAngle,
      dateText,
      plateText,
      ledColor,
      showStamp,
      showDigicamHud,
    };

    const currentItem = photoItemsRef.current[currentIdxRef.current];
    if (currentItem) {
      currentItem.settings = currentSettings;
    }

    try {
      const toSave: SavedSettings = {
        activePresetId,
        lensMode,
        particleMode,
        filterMode,
        baseStyle,
        marbleInvert,
        handHold,
        lensOffsetX,
        lensOffsetY,
        marbleCenterY,
        bgStyle,
        bgBlur,
        lightIntensity,
        ledColor,
        showStamp,
        showDigicamHud,
        plateText,
        slideSpeedId,
        videoDurationId,
        transitionStyle,
        introHook,
        beatSyncAudio,
        showWatermark,
      };
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(toSave));
    } catch {
      // ignore
    }
  }, [
    activePresetId,
    lensMode,
    particleMode,
    filterMode,
    baseStyle,
    marbleInvert,
    handHold,
    lensOffsetX,
    lensOffsetY,
    marbleCenterY,
    bgStyle,
    bgBlur,
    lightIntensity,
    planetZoom,
    planetAngle,
    dateText,
    plateText,
    ledColor,
    showStamp,
    showDigicamHud,
    slideSpeedId,
    videoDurationId,
    transitionStyle,
    introHook,
    beatSyncAudio,
    showWatermark,
  ]);

  useEffect(() => {
    particleModeRef.current = particleMode;
  }, [particleMode]);

  useEffect(() => {
    hasCustomBgRef.current = hasCustomBg;
  }, [hasCustomBg]);

  useEffect(() => {
    const activeItem = photoItemsRef.current[currentIdxRef.current];
    const accent = activeItem?.colors[0] || '#fff3b0';
    baseCanvasRef.current = createRealisticBaseCanvas(baseStyle, accent);
  }, [baseStyle]);

  const toggleSound = () => {
    const next = !soundOn;
    soundEngine.enabled = next;
    setSoundOn(next);
    if (next) {
      soundEngine.playBeep(1100);
    }
  };

  const syncStatesFromSettings = useCallback((s: PhotoSettings) => {
    isLoadingItemSettingsRef.current = true;
    setActivePresetId(s.activePresetId);
    setLensMode(s.lensMode);
    setParticleMode(s.particleMode);
    setFilterMode(s.filterMode);
    setBaseStyle(s.baseStyle);
    setMarbleInvert(s.marbleInvert);
    setHandHold(s.handHold);
    setLensOffsetX(s.lensOffsetX);
    setLensOffsetY(s.lensOffsetY);
    setMarbleCenterY(s.marbleCenterY);
    setBgStyle(s.bgStyle);
    setBgBlur(s.bgBlur);
    setLightIntensity(s.lightIntensity);
    setPlanetZoom(s.planetZoom);
    setPlanetAngle(s.planetAngle);
    setDateText(s.dateText);
    setPlateText(s.plateText);
    setLedColor(s.ledColor);
    setShowStamp(s.showStamp);
    setShowDigicamHud(s.showDigicamHud);
    requestAnimationFrame(() => {
      isLoadingItemSettingsRef.current = false;
    });
  }, []);

  const applyStylePreset = useCallback((presetId: string) => {
    const preset = STYLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setLensMode(preset.lensMode);
    setParticleMode(preset.particleMode);
    setFilterMode(preset.filterMode);
    setBaseStyle(preset.baseStyle);
    setBgStyle(preset.bgStyle);
    setBgBlur(preset.bgBlur);
    setMarbleInvert(preset.marbleInvert);
    setHandHold(preset.handHold);
    setLedColor(preset.ledColor);
    setLightIntensity(preset.lightIntensity);
    setShowDigicamHud(Boolean(preset.showDigicamHud));
  }, []);

  const handleRandomizeStyle = () => {
    triggerHaptic(true);
    const lenses: LensMode[] = ['marble', 'snowdome', 'inside', 'planet'];
    const particles: ParticleMode[] = ['photo', 'snow', 'gold', 'none'];
    const filters: FilterMode[] = ['utsurun', 'lightleak', 'flare', 'digicam', 'clear'];
    const bases: BaseStyle[] = ['wood', 'brass', 'clear'];
    const colors: LedColorMode[] = ['cream', 'orange', 'green'];

    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const nextLens = pick(lenses);
    const nextParticle = pick(particles);

    setActivePresetId('random');
    setLensMode(nextLens);
    setParticleMode(nextParticle);
    setFilterMode(pick(filters));
    setBaseStyle(pick(bases));
    setLedColor(pick(colors));
    setBgStyle(Math.random() > 0.35 ? 'photo' : 'dark');
    setBgBlur(Math.floor(Math.random() * 18) + 4);
    setMarbleInvert(nextLens === 'marble' && Math.random() > 0.65);
    setHandHold(nextLens === 'marble' && Math.random() > 0.65);
    setShowDigicamHud(Math.random() > 0.72);
    setLightIntensity(Math.floor(Math.random() * 40) + 45);
    soundEngine.playGlassShake(0.95);
  };

  const toggleDrawer = (target: 'text' | 'video' | 'tweak') => {
    triggerHaptic(true);
    setOpenDrawer((prev) => (prev === target ? 'none' : target));
  };

  const initParticles = useCallback((mode: ParticleMode, boost = false, customPalette?: string[]) => {
    if (mode === 'none') {
      particlesRef.current = [];
      return;
    }

    const activeItem = photoItemsRef.current[currentIdxRef.current];
    const extracted = customPalette || activeItem?.colors || ['#fff3b0', '#fb923c', '#38bdf8'];

    const palette =
      mode === 'photo'
        ? extracted
        : mode === 'snow'
          ? ['#ffffff', '#f0f9ff', '#e0f2fe']
          : ['#fde047', '#f59e0b', '#fef08a', '#ffffff'];

    const count = 65;
    const list: Particle[] = [];
    for (let i = 0; i < count; i++) {
      const depth = 0.5 + Math.random() * 1.1;
      list.push({
        x: Math.random() * 600,
        y: Math.random() * 750,
        vx: (Math.random() - 0.5) * (boost ? 4.5 : 0.7),
        vy: boost ? -(1.5 + Math.random() * 4.5) : 0.4 + Math.random() * 1.1 * depth,
        size: (mode === 'snow' ? 2.2 : 2.6) * depth + Math.random() * 2,
        alpha: 0.45 + Math.random() * 0.55,
        color: palette[i % palette.length],
        depth,
      });
    }
    particlesRef.current = list;
  }, []);

  const buildPhotoItem = useCallback(
    (
      img: HTMLImageElement | HTMLCanvasElement,
      dateStr: string,
      defaultPlate: string,
      customBg: HTMLImageElement | HTMLCanvasElement | null,
      overrideSettings?: PhotoSettings
    ): PhotoItem => {
      const isNight = detectImageIsNight(img);
      const settings = overrideSettings || createAutoSettingsForPhoto(isNight, dateStr, defaultPlate);
      const bg = customBg || img;
      return {
        source: img,
        isNight,
        colors: extractColorsFromSource(img),
        sphereNormal: renderWorldInsideSphere(img, bg, 480, false, settings.lensOffsetY, settings.lensOffsetX),
        sphereInvert: renderWorldInsideSphere(img, bg, 480, true, settings.lensOffsetY, settings.lensOffsetX),
        insideDome: renderInsideDomeWorld(img, 600, 750, settings.lensOffsetY, settings.lensOffsetX),
        planet: renderTinyPlanet(img, 500),
        settings,
      };
    },
    []
  );

  const applyPhotoList = useCallback(
    (items: PhotoItem[], showNotice = true) => {
      if (items.length === 0) return;
      photoItemsRef.current = items;
      currentIdxRef.current = 0;
      prevIdxRef.current = null;
      setIsPreviewPlaying(false);
      setPhotoCount(items.length);
      setCurrentPhotoIdx(0);

      const first = items[0];
      syncStatesFromSettings(first.settings);
      baseCanvasRef.current = createRealisticBaseCanvas(first.settings.baseStyle, first.colors[0]);
      initParticles(first.settings.particleMode, first.settings.particleMode !== 'none', first.colors);

      if (showNotice) {
        const styleName = first.isNight ? '思い出ドーム' : 'クリア玉';
        if (items.length > 1) {
          showBanner(`✨ ${items.length}枚を「${styleName}」で統一セット（左右タップで個別変更可）`, 3200);
        } else {
          showBanner(
            first.isNight ? '🌙 夜景を認識 → 思い出ドームに設定' : '☀️ 昼の景色を認識 → クリア玉に設定',
            2200
          );
        }
      }
    },
    [initParticles, showBanner, syncStatesFromSettings]
  );

  const switchToPhotoIndex = useCallback(
    (nextIdx: number, playShutterSound = true, stepCount = 0) => {
      const items = photoItemsRef.current;
      if (items.length <= 1) return;
      const safeIdx = ((nextIdx % items.length) + items.length) % items.length;
      if (safeIdx === currentIdxRef.current) return;

      if (playShutterSound) {
        triggerHaptic(false);
        soundEngine.playBeatShutter(stepCount);
      }

      prevIdxRef.current = currentIdxRef.current;
      currentIdxRef.current = safeIdx;
      transitionStartRef.current = performance.now();
      setCurrentPhotoIdx(safeIdx);

      const nextItem = items[safeIdx];
      syncStatesFromSettings(nextItem.settings);
      baseCanvasRef.current = createRealisticBaseCanvas(nextItem.settings.baseStyle, nextItem.colors[0]);

      if (nextItem.settings.particleMode !== 'none') {
        initParticles(nextItem.settings.particleMode, true, nextItem.colors);
      } else {
        particlesRef.current = [];
      }
    },
    [initParticles, syncStatesFromSettings]
  );

  const previewTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!isPreviewPlaying || photoCount <= 1 || isRecording) return;
    const intervalMs = Math.max(130, Math.round(currentSpeedSec * 1000));
    let step = 0;

    if (introHook) {
      introStartRef.current = performance.now();
    }

    const startTimeout = setTimeout(
      () => {
        const timer = setInterval(() => {
          step += 1;
          switchToPhotoIndex(currentIdxRef.current + 1, beatSyncAudio, step);
        }, intervalMs);
        previewTimerRef.current = timer;
      },
      introHook ? INTRO_DURATION_MS : 0
    );

    return () => {
      clearTimeout(startTimeout);
      if (previewTimerRef.current) {
        clearInterval(previewTimerRef.current);
        previewTimerRef.current = null;
      }
    };
  }, [isPreviewPlaying, photoCount, isRecording, currentSpeedSec, introHook, beatSyncAudio, switchToPhotoIndex]);

  useEffect(() => {
    const item = photoItemsRef.current[currentIdxRef.current];
    if (!item) return;
    const customBg = hasCustomBgRef.current ? customBgImageRef.current : null;
    const bg = customBg || item.source;
    item.sphereNormal = renderWorldInsideSphere(item.source, bg, 480, false, lensOffsetY, lensOffsetX);
    item.sphereInvert = renderWorldInsideSphere(item.source, bg, 480, true, lensOffsetY, lensOffsetX);
    item.insideDome = renderInsideDomeWorld(item.source, 600, 750, lensOffsetY, lensOffsetX);
  }, [lensOffsetX, lensOffsetY]);

  useEffect(() => {
    grainRef.current = createGrainCanvas(300);
    const sample = createDefaultSampleImage();
    const initialSettings: PhotoSettings = {
      ...initial,
      planetZoom: 1.0,
      planetAngle: 0,
      dateText: getTodayFormatted(),
    };
    const item = buildPhotoItem(sample, getTodayFormatted(), initial.plateText, null, initialSettings);
    applyPhotoList([item], false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    initParticles(particleMode, true);
  }, [particleMode, initParticles]);

  const triggerShakeEffect = useCallback((strength = 1.0) => {
    const now = Date.now();
    if (now - lastShakeTimeRef.current < 320) return;
    lastShakeTimeRef.current = now;

    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([12, 25, 12]);
    }
    soundEngine.playGlassShake(strength);

    if (particleModeRef.current !== 'none') {
      particlesRef.current.forEach((p) => {
        p.vx += (Math.random() - 0.5) * 7.5 * strength;
        p.vy = -(2.4 + Math.random() * 6.0 * strength);
      });
    }
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current[e.pointerId] = { x: e.clientX, y: e.clientY };

    const pts = Object.values(activePointersRef.current);
    if (pts.length === 2) {
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      gestureRef.current = {
        mode: 'pinch',
        startX: 0,
        startY: 0,
        startOffsetX: lensOffsetX,
        startOffsetY: lensOffsetY,
        startMarbleY: marbleCenterY,
        startPinchDist: Math.max(20, dist),
        startBlur: bgBlur,
        moved: true,
      };
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const canvasX = ((e.clientX - rect.left) / rect.width) * 600;
    const canvasY = ((e.clientY - rect.top) / rect.height) * 750;

    const sphereCy = lensMode === 'snowdome' ? Math.min(350, marbleCenterY) : marbleCenterY;
    const sphereR = lensMode === 'snowdome' ? 224 : 236;
    const distFromCenter = Math.hypot(canvasX - 300, canvasY - sphereCy);
    const isInsideSphere = (lensMode === 'marble' || lensMode === 'snowdome') && distFromCenter <= sphereR * 0.92;

    gestureRef.current = {
      mode: isInsideSphere || lensMode === 'inside' ? 'inner' : 'outer',
      startX: e.clientX,
      startY: e.clientY,
      startOffsetX: lensOffsetX,
      startOffsetY: lensOffsetY,
      startMarbleY: marbleCenterY,
      startPinchDist: 0,
      startBlur: bgBlur,
      moved: false,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointersRef.current[e.pointerId]) {
      activePointersRef.current[e.pointerId] = { x: e.clientX, y: e.clientY };
    }

    const pts = Object.values(activePointersRef.current);

    if (e.pointerType === 'mouse' && pts.length === 0) {
      const rect = e.currentTarget.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      targetTiltRef.current = { x: nx, y: ny };
      return;
    }

    if (pts.length === 2 && gestureRef.current.mode === 'pinch') {
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const deltaDist = dist - gestureRef.current.startPinchDist;
      const nextBlur = Math.round(Math.max(0, Math.min(36, gestureRef.current.startBlur + deltaDist * 0.14)));
      setBgStyle('photo');
      setBgBlur(nextBlur);
      return;
    }

    if (pts.length !== 1 || gestureRef.current.mode === 'none') return;

    const dx = e.clientX - gestureRef.current.startX;
    const dy = e.clientY - gestureRef.current.startY;
    if (Math.hypot(dx, dy) > 7) {
      gestureRef.current.moved = true;
    }

    if (!gestureRef.current.moved) return;

    const rect = e.currentTarget.getBoundingClientRect();
    if (gestureRef.current.mode === 'inner') {
      const nextX = Math.max(-0.35, Math.min(0.35, gestureRef.current.startOffsetX + (dx / rect.width) * 0.95));
      const nextY = Math.max(-0.35, Math.min(0.42, gestureRef.current.startOffsetY + (dy / rect.height) * 0.95));
      setLensOffsetX(Math.round(nextX * 100) / 100);
      setLensOffsetY(Math.round(nextY * 100) / 100);
    } else if (gestureRef.current.mode === 'outer' && (lensMode === 'marble' || lensMode === 'snowdome')) {
      const scaleY = 750 / rect.height;
      const rawY = gestureRef.current.startMarbleY + dy * scaleY;
      const minY = lensMode === 'marble' ? 235 : 230;
      const maxY = lensMode === 'marble' ? 455 : 350;
      setMarbleCenterY(Math.round(Math.max(minY, Math.min(maxY, rawY))));
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    delete activePointersRef.current[e.pointerId];
    if (Object.keys(activePointersRef.current).length > 0) return;

    const wasMoved = gestureRef.current.moved;
    gestureRef.current.mode = 'none';

    if (wasMoved) {
      triggerHaptic(false);
      return;
    }

    if (isPreviewPlaying) {
      setIsPreviewPlaying(false);
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const canvasX = ((e.clientX - rect.left) / rect.width) * 600;
    const canvasY = ((e.clientY - rect.top) / rect.height) * 750;

    if (lensMode === 'snowdome') {
      const domeCy = Math.min(350, marbleCenterY);
      const baseY = domeCy + 224 - 24;
      if (canvasY >= baseY + 15 && canvasY <= baseY + 95 && canvasX >= 140 && canvasX <= 460) {
        triggerHaptic(true);
        setOpenDrawer('text');
        setTimeout(() => {
          plateInputRef.current?.focus();
        }, 60);
        return;
      }
    }

    if (photoItemsRef.current.length > 1) {
      if (canvasX < 185) {
        switchToPhotoIndex(currentIdxRef.current - 1, beatSyncAudio, currentIdxRef.current);
        return;
      }
      if (canvasX > 415) {
        switchToPhotoIndex(currentIdxRef.current + 1, beatSyncAudio, currentIdxRef.current + 1);
        return;
      }
    }

    triggerShakeEffect(1.0);
  };

  const handlePointerLeaveCanvas = () => {
    targetTiltRef.current = { x: 0, y: 0 };
  };

  const attachMotionListeners = useCallback(() => {
    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.gamma === null || e.beta === null) return;
      const nx = Math.max(-1, Math.min(1, e.gamma / 40));
      const ny = Math.max(-1, Math.min(1, (e.beta - 45) / 35));
      targetTiltRef.current = { x: nx, y: ny };
    };

    let lastAcc = { x: 0, y: 0, z: 0 };
    let hasLast = false;

    const handleMotion = (e: DeviceMotionEvent) => {
      const acc = e.acceleration && e.acceleration.x !== null ? e.acceleration : e.accelerationIncludingGravity;
      if (!acc || acc.x === null || acc.y === null || acc.z === null) return;

      if (!hasLast) {
        lastAcc = { x: acc.x, y: acc.y, z: acc.z };
        hasLast = true;
        return;
      }

      const dx = acc.x - lastAcc.x;
      const dy = acc.y - lastAcc.y;
      const dz = acc.z - lastAcc.z;
      lastAcc = { x: acc.x, y: acc.y, z: acc.z };

      const delta = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (delta > 13.5) {
        const strength = Math.min(1.5, delta / 18);
        triggerShakeEffect(strength);
      }
    };

    window.addEventListener('deviceorientation', handleOrientation);
    window.addEventListener('devicemotion', handleMotion);
    setSensorActive(true);

    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
      window.removeEventListener('devicemotion', handleMotion);
    };
  }, [triggerShakeEffect]);

  const handleEnableSensors = async () => {
    try {
      const DME = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<'granted' | 'denied'> };
      const DOE = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<'granted' | 'denied'> };

      if (typeof DME?.requestPermission === 'function') {
        const res = await DME.requestPermission();
        if (res !== 'granted') {
          alert('設定からモーションと画面の向きのアクセスを許可すると、振ったり傾けたりして遊べます！');
          return;
        }
      }
      if (typeof DOE?.requestPermission === 'function') {
        await DOE.requestPermission();
      }
    } catch {
      // ignore
    }
    attachMotionListeners();
    triggerShakeEffect(1.0);
  };

  useEffect(() => {
    const DME = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> };
    if (typeof DME?.requestPermission !== 'function') {
      const cleanup = attachMotionListeners();
      return cleanup;
    }
  }, [attachMotionListeners]);

  const handleMainFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList).slice(0, MAX_PHOTOS);
    if (files.length > 5) {
      showBanner(`⏳ ${files.length}枚の写真を読み込み中...`, 3000);
    }

    const customBg = hasCustomBgRef.current ? customBgImageRef.current : null;

    const loadedImages = await Promise.all(
      files.map(
        (file) =>
          new Promise<{ img: HTMLImageElement; dateStr: string } | null>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              const img = new Image();
              img.onload = () => {
                resolve({ img, dateStr: formatFileDate(file.lastModified) });
              };
              img.onerror = () => resolve(null);
              img.src = reader.result as string;
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          })
      )
    );

    const validLoaded = loadedImages.filter(
      (it): it is { img: HTMLImageElement; dateStr: string } => it !== null
    );

    if (validLoaded.length > 0) {
      const firstIsNight = detectImageIsNight(validLoaded[0].img);
      const basePresetSettings = createAutoSettingsForPhoto(
        firstIsNight,
        validLoaded[0].dateStr,
        plateText
      );

      const unifiedItems = validLoaded.map(({ img, dateStr }) => {
        const itemSettings: PhotoSettings = {
          ...basePresetSettings,
          dateText: dateStr,
        };
        return buildPhotoItem(img, dateStr, plateText, customBg, itemSettings);
      });

      applyPhotoList(unifiedItems, true);
      soundEngine.playGlassShake(0.9);
    }
    e.target.value = '';
  };

  const handleBgFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        customBgImageRef.current = img;
        setHasCustomBg(true);
        setBgStyle('photo');
        photoItemsRef.current = photoItemsRef.current.map((item) =>
          buildPhotoItem(item.source, item.settings.dateText, item.settings.plateText, img, item.settings)
        );
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleResetBg = () => {
    customBgImageRef.current = null;
    setHasCustomBg(false);
    setBgStyle('photo');
    photoItemsRef.current = photoItemsRef.current.map((item) =>
      buildPhotoItem(item.source, item.settings.dateText, item.settings.plateText, null, item.settings)
    );
  };

  useEffect(() => {
    let animId: number;
    const W = 600;
    const H = 750;

    const drawConfiguredPhotoFrame = (
      ctx: CanvasRenderingContext2D,
      item: PhotoItem,
      alpha: number,
      tx: number,
      ty: number,
      includeParticles: boolean,
      introProgress = 1,
      afBounceScale = 1
    ) => {
      if (alpha <= 0) return;
      const s = item.settings;

      ctx.save();
      ctx.globalAlpha = alpha;

      const cx = W / 2;
      const focusY = s.lensMode === 'marble' ? s.marbleCenterY : 285;

      if (afBounceScale !== 1) {
        ctx.translate(cx, focusY);
        ctx.scale(afBounceScale, afBounceScale);
        ctx.translate(-cx, -focusY);
      }

      const activeBg = hasCustomBg && customBgImageRef.current ? customBgImageRef.current : item.source;

      const effectiveBgBlur = s.bgBlur * introProgress;
      const foregroundBokeh = (1 - introProgress) * 28;

      if (s.lensMode === 'snowdome') {
        const domeCy = Math.min(350, s.marbleCenterY);

        if (s.bgStyle === 'photo') {
          drawBlurredPhotoBackdrop(ctx, activeBg, W, H, effectiveBgBlur, 1 - 0.22 * introProgress, tx, ty);
        } else {
          drawAmbientGlassBackdrop(ctx, W, H, domeCy, item.colors, tx, ty);
        }

        const r = 224;
        const baseY = domeCy + r - 24;

        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
        ctx.beginPath();
        ctx.ellipse(cx, baseY + 114, 192, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const baseCanvas = createRealisticBaseCanvas(s.baseStyle, item.colors[0]);
        drawBlurredSourceInRect(ctx, baseCanvas, cx - 200, baseY - 12, 400, 138, foregroundBokeh * 0.8);

        if (introProgress > 0.35) {
          ctx.save();
          ctx.globalAlpha *= Math.min(1, (introProgress - 0.35) / 0.65);
          drawEngravedPlate(ctx, cx, baseY + 34, s.plateText);
          ctx.restore();
        }

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, domeCy, r, 0, Math.PI * 2);
        ctx.clip();
        const pScale = 1.07;
        const dw = r * 2 * pScale;
        drawBlurredSourceInRect(
          ctx,
          item.sphereNormal,
          cx - dw / 2 - tx * 14,
          domeCy - dw / 2 - ty * 14,
          dw,
          dw,
          foregroundBokeh
        );
        ctx.restore();

        if (includeParticles && s.particleMode !== 'none') {
          drawParticlesClipped(ctx, tx, ty, s.particleMode, { cx, cy: domeCy, r: r - 2 });
        }
        drawParallaxCrystalLayer(ctx, cx, domeCy, r, tx, ty, true, introProgress);
      } else if (s.lensMode === 'marble') {
        const mCy = s.marbleCenterY;
        const r = 236;

        if (s.bgStyle === 'photo') {
          drawBlurredPhotoBackdrop(ctx, activeBg, W, H, effectiveBgBlur, 1 - 0.04 * introProgress, tx, ty);
        } else {
          drawAmbientGlassBackdrop(ctx, W, H, mCy, item.colors, tx, ty);
        }

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const halo = ctx.createRadialGradient(cx, mCy, r * 0.82, cx, mCy, r * (1.18 + (1 - introProgress) * 0.14));
        halo.addColorStop(0, `rgba(255, 250, 235, ${0.22 + (1 - introProgress) * 0.16})`);
        halo.addColorStop(0.55, 'rgba(255, 240, 210, 0.09)');
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(cx, mCy, r * 1.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const sphere = s.marbleInvert ? item.sphereInvert : item.sphereNormal;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, mCy, r, 0, Math.PI * 2);
        ctx.clip();
        const pScale = 1.07 + (1 - introProgress) * 0.06;
        const dw = r * 2 * pScale;
        drawBlurredSourceInRect(
          ctx,
          sphere,
          cx - dw / 2 - tx * 15,
          mCy - dw / 2 - ty * 15,
          dw,
          dw,
          foregroundBokeh
        );
        ctx.restore();

        if (includeParticles && s.particleMode !== 'none') {
          drawParticlesClipped(ctx, tx, ty, s.particleMode, { cx, cy: mCy, r: r - 2 });
        }
        drawParallaxCrystalLayer(ctx, cx, mCy, r, tx, ty, false, introProgress);

        if (s.handHold) {
          drawPinchingFingers(ctx, cx, mCy, r);
        }

        const bottomFade = ctx.createLinearGradient(0, H - 150, 0, H);
        bottomFade.addColorStop(0, 'rgba(0, 0, 0, 0)');
        bottomFade.addColorStop(1, 'rgba(8, 10, 16, 0.48)');
        ctx.fillStyle = bottomFade;
        ctx.fillRect(0, H - 150, W, 150);
      } else if (s.lensMode === 'inside') {
        const pScale = 1.08;
        const dw = W * pScale;
        const dh = H * pScale;
        drawBlurredSourceInRect(
          ctx,
          item.insideDome,
          (W - dw) / 2 - tx * 18,
          (H - dh) / 2 - ty * 18,
          dw,
          dh,
          foregroundBokeh * 0.65
        );

        if (includeParticles && s.particleMode !== 'none') {
          drawParticlesClipped(ctx, tx, ty, s.particleMode);
        }
        drawPlanetariumDomeOverlay(ctx, W, H, tx, ty);
      } else if (s.lensMode === 'planet') {
        const pCy = 330;
        ctx.save();
        ctx.translate(cx, pCy);
        ctx.rotate(tx * 0.18 + (s.planetAngle * Math.PI) / 180);
        ctx.scale(s.planetZoom, s.planetZoom);
        drawBlurredSourceInRect(ctx, item.planet, -W / 2, -W / 2, W, W, foregroundBokeh * 0.7);
        ctx.restore();

        const topFill = ctx.createLinearGradient(0, 0, 0, 90);
        topFill.addColorStop(0, '#0b1021');
        topFill.addColorStop(1, 'rgba(11,16,33,0)');
        ctx.fillStyle = topFill;
        ctx.fillRect(0, 0, W, 90);

        const botFill = ctx.createLinearGradient(0, H - 180, 0, H);
        botFill.addColorStop(0, 'rgba(11,16,33,0)');
        botFill.addColorStop(0.45, '#0b1021');
        botFill.addColorStop(1, '#070a14');
        ctx.fillStyle = botFill;
        ctx.fillRect(0, H - 180, W, 180);

        if (includeParticles && s.particleMode !== 'none') {
          drawParticlesClipped(ctx, tx, ty, s.particleMode);
        }
        const vig = ctx.createRadialGradient(cx, pCy, 160, cx, pCy, 380);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(0,0,0,0.58)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);
      }

      const intensity = s.lightIntensity / 100;

      if (s.filterMode === 'utsurun') {
        ctx.save();
        ctx.fillStyle = `rgba(16, 52, 34, ${0.14 * intensity})`;
        ctx.fillRect(0, 0, W, H);

        ctx.globalCompositeOperation = 'screen';
        const flash = ctx.createRadialGradient(cx, focusY * 0.95, 20, cx, focusY * 0.95, W * 0.72);
        flash.addColorStop(0, `rgba(255, 244, 224, ${0.34 * intensity})`);
        flash.addColorStop(0.55, `rgba(255, 214, 170, ${0.12 * intensity})`);
        flash.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = flash;
        ctx.fillRect(0, 0, W, H);

        ctx.globalCompositeOperation = 'source-over';
        const vig = ctx.createRadialGradient(cx, H / 2, W * 0.36, cx, H / 2, H * 0.7);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, `rgba(0,0,0,${0.36 * intensity})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);

        if (grainRef.current) {
          ctx.globalCompositeOperation = 'overlay';
          ctx.globalAlpha = 0.85 * intensity * alpha;
          ctx.drawImage(grainRef.current, 0, 0, W, H);
        }
        ctx.restore();
      } else if (s.filterMode === 'lightleak') {
        ctx.save();
        ctx.fillStyle = `rgba(38, 22, 16, ${0.12 * intensity})`;
        ctx.fillRect(0, 0, W, H);

        ctx.globalCompositeOperation = 'screen';
        const leakLeft = ctx.createLinearGradient(0, H * 0.15, W * 0.65, H * 0.75);
        leakLeft.addColorStop(0, `rgba(255, 94, 26, ${0.65 * intensity})`);
        leakLeft.addColorStop(0.32, `rgba(255, 175, 64, ${0.35 * intensity})`);
        leakLeft.addColorStop(0.7, 'rgba(255, 120, 50, 0)');
        ctx.fillStyle = leakLeft;
        ctx.fillRect(0, 0, W, H);

        const leakRight = ctx.createRadialGradient(W * 0.95, H * 0.82, 10, W * 0.95, H * 0.82, W * 0.55);
        leakRight.addColorStop(0, `rgba(255, 224, 130, ${0.48 * intensity})`);
        leakRight.addColorStop(1, 'rgba(255, 160, 60, 0)');
        ctx.fillStyle = leakRight;
        ctx.fillRect(0, 0, W, H);

        if (grainRef.current) {
          ctx.globalCompositeOperation = 'overlay';
          ctx.globalAlpha = 0.8 * intensity * alpha;
          ctx.drawImage(grainRef.current, 0, 0, W, H);
        }
        ctx.restore();
      } else if (s.filterMode === 'flare') {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const sun = ctx.createRadialGradient(W * 0.18 + tx * 25, H * 0.12 + ty * 25, 10, W * 0.25, H * 0.18, W * 0.85);
        sun.addColorStop(0, `rgba(255, 250, 230, ${0.72 * intensity})`);
        sun.addColorStop(0.3, `rgba(255, 200, 120, ${0.36 * intensity})`);
        sun.addColorStop(0.7, `rgba(255, 140, 90, ${0.12 * intensity})`);
        sun.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = sun;
        ctx.fillRect(0, 0, W, H);

        ctx.fillStyle = `rgba(180, 230, 255, ${0.14 * intensity})`;
        ctx.beginPath();
        ctx.arc(W * 0.58 - tx * 18, H * 0.48 - ty * 18, 34, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 210, 150, ${0.18 * intensity})`;
        ctx.beginPath();
        ctx.arc(W * 0.72 - tx * 28, H * 0.62 - ty * 28, 52, 0, Math.PI * 2);
        ctx.fill();

        if (grainRef.current) {
          ctx.globalCompositeOperation = 'overlay';
          ctx.globalAlpha = 0.65 * intensity * alpha;
          ctx.drawImage(grainRef.current, 0, 0, W, H);
        }
        ctx.restore();
      } else if (s.filterMode === 'digicam') {
        ctx.save();
        ctx.fillStyle = `rgba(20, 60, 105, ${0.14 * intensity})`;
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'screen';
        const ccdGlow = ctx.createRadialGradient(cx, focusY, 40, cx, focusY, W * 0.65);
        ccdGlow.addColorStop(0, `rgba(210, 235, 255, ${0.22 * intensity})`);
        ccdGlow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = ccdGlow;
        ctx.fillRect(0, 0, W, H);

        if (grainRef.current) {
          ctx.globalCompositeOperation = 'soft-light';
          ctx.globalAlpha = 0.85 * intensity * alpha;
          ctx.drawImage(grainRef.current, 0, 0, W, H);
        }
        ctx.restore();
      } else if (s.filterMode === 'clear' && grainRef.current) {
        ctx.save();
        ctx.globalCompositeOperation = 'soft-light';
        ctx.globalAlpha = 0.28 * alpha;
        ctx.drawImage(grainRef.current, 0, 0, W, H);
        ctx.restore();
      }

      if (s.showDigicamHud) {
        drawDigicamHud(ctx, W, H, cx, focusY, isRecordingRef.current);
      }

      if (s.showStamp) {
        const ledPalette = LED_COLORS[s.ledColor];
        drawSevenSegmentText(ctx, s.dateText, cx, H - 78, 32, ledPalette);
      }

      if (showWatermarkRef.current) {
        drawWatermark(ctx, W, H);
      }

      ctx.restore();
    };

    const drawParticlesClipped = (
      ctx: CanvasRenderingContext2D,
      tiltX: number,
      tiltY: number,
      mode: ParticleMode,
      clipCircle?: { cx: number; cy: number; r: number }
    ) => {
      if (mode === 'none') return;

      ctx.save();
      if (clipCircle) {
        ctx.beginPath();
        ctx.arc(clipCircle.cx, clipCircle.cy, clipCircle.r, 0, Math.PI * 2);
        ctx.clip();
      }

      const minY = clipCircle ? clipCircle.cy - clipCircle.r : 0;
      const maxY = clipCircle ? clipCircle.cy + clipCircle.r : H;
      const minX = clipCircle ? clipCircle.cx - clipCircle.r : 0;
      const maxX = clipCircle ? clipCircle.cx + clipCircle.r : W;

      const gravityX = tiltX * 0.055;
      const gravityY = 0.035 + tiltY * 0.045;

      particlesRef.current.forEach((p, i) => {
        p.vx += gravityX * p.depth;
        p.vy += gravityY * p.depth;

        p.vx *= 0.975;
        p.vy *= 0.985;

        p.x += p.vx + Math.sin(Date.now() * 0.002 + i) * 0.32;
        p.y += p.vy;

        if (p.y > maxY + 10) {
          p.y = minY - 5;
          p.x = minX + Math.random() * (maxX - minX);
        } else if (p.y < minY - 10) {
          p.y = maxY + 5;
          p.x = minX + Math.random() * (maxX - minX);
        }

        if (p.x < minX - 10) p.x = maxX + 5;
        if (p.x > maxX + 10) p.x = minX - 5;

        const px = p.x + tiltX * 14 * (p.depth - 0.8);
        const py = p.y + tiltY * 14 * (p.depth - 0.8);

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = mode === 'snow' ? 4 : 10;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      ctx.restore();
    };

    const render = () => {
      const canvas = canvasRef.current;
      const items = photoItemsRef.current;
      const currentItem = items[currentIdxRef.current];
      if (!canvas || !currentItem) {
        animId = requestAnimationFrame(render);
        return;
      }
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, W, H);

      smoothTiltRef.current.x += (targetTiltRef.current.x - smoothTiltRef.current.x) * 0.12;
      smoothTiltRef.current.y += (targetTiltRef.current.y - smoothTiltRef.current.y) * 0.12;
      const tx = smoothTiltRef.current.x;
      const ty = smoothTiltRef.current.y;

      let introProgress = 1;
      if (introStartRef.current !== null) {
        const elapsedIntro = performance.now() - introStartRef.current;
        const focusMoveT = Math.min(1, elapsedIntro / 1150);
        introProgress = 1 - Math.pow(1 - focusMoveT, 2.2);
        if (elapsedIntro >= INTRO_DURATION_MS) {
          introStartRef.current = null;
        }
      }

      let transProgress = 1;
      const transStyle = transitionStyleRef.current;
      const transDur = transitionDurRef.current;

      if (prevIdxRef.current !== null && items[prevIdxRef.current]) {
        const elapsed = performance.now() - transitionStartRef.current;
        transProgress = Math.min(1, elapsed / transDur);

        if (transStyle === 'af_bounce') {
          const afScale = 1 + 0.045 * Math.pow(1 - transProgress, 2.4);
          drawConfiguredPhotoFrame(ctx, currentItem, 1, tx, ty, true, introProgress, afScale);
        } else if (transStyle === 'flip') {
          const scaleX = Math.abs(Math.cos(transProgress * Math.PI));
          const showNew = transProgress >= 0.5;
          ctx.save();
          ctx.translate(W / 2, 0);
          ctx.scale(Math.max(0.08, scaleX), 1);
          ctx.translate(-W / 2, 0);
          drawConfiguredPhotoFrame(
            ctx,
            showNew ? currentItem : items[prevIdxRef.current],
            1,
            tx,
            ty,
            showNew,
            introProgress,
            1
          );
          ctx.restore();
          drawTransitionOverlay(ctx, W, H, transProgress, 'flip');
        } else {
          drawConfiguredPhotoFrame(ctx, items[prevIdxRef.current], 1, tx, ty, false, introProgress, 1);
          drawConfiguredPhotoFrame(ctx, currentItem, transProgress, tx, ty, true, introProgress, 1);
        }

        if (transProgress >= 1) {
          prevIdxRef.current = null;
        }
      } else {
        drawConfiguredPhotoFrame(ctx, currentItem, 1, tx, ty, true, introProgress, 1);
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [hasCustomBg]);

  const handleDownloadImage = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    soundEngine.playShutter();
    const dataUrl = canvas.toDataURL('image/png');
    setSavedPreviewUrl(dataUrl);

    const link = document.createElement('a');
    link.download = `glass-cam-${Date.now()}.png`;
    link.href = dataUrl;
    link.click();
  };

  const handleShareSavedVideo = async () => {
    const file = savedVideoFileRef.current;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: 'Glass Cam Movie',
        });
        return;
      } catch {
        return;
      }
    }

    if (savedVideoUrl && file) {
      const a = document.createElement('a');
      a.href = savedVideoUrl;
      a.download = file.name;
      a.click();
    }
  };

  const closeVideoModal = () => {
    if (savedVideoUrl) {
      URL.revokeObjectURL(savedVideoUrl);
    }
    setSavedVideoUrl(null);
    savedVideoFileRef.current = null;
  };

  const handleRecordVideo = () => {
    const canvas = canvasRef.current;
    if (!canvas || isRecording) return;

    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      alert('お使いのブラウザは動画録画に対応していません。「写真に保存」をご利用ください。');
      return;
    }

    const totalItems = photoItemsRef.current.length;
    const isMulti = totalItems > 1;
    const durationMs = Math.round(computedDurationSec * 1000);
    const intervalMs = Math.max(100, Math.round(currentSpeedSec * 1000));

    setIsPreviewPlaying(false);
    setIsRecording(true);
    setRecordProgress(0);

    if (isMulti) {
      currentIdxRef.current = 0;
      prevIdxRef.current = null;
      setCurrentPhotoIdx(0);
      syncStatesFromSettings(photoItemsRef.current[0].settings);
    }

    if (introHook) {
      introStartRef.current = performance.now();
    } else {
      introStartRef.current = null;
    }

    const videoStream = canvas.captureStream(30);
    const audioTrack = soundEngine.startRecordingAudio(beatSyncAudio);
    const combinedStream = audioTrack
      ? new MediaStream([...videoStream.getVideoTracks(), audioTrack])
      : videoStream;

    if (beatSyncAudio) {
      soundEngine.playBeatShutter(0);
    } else {
      triggerShakeEffect(1.2);
    }

    const mimeCandidates = [
      'video/mp4;codecs=avc1',
      'video/mp4',
      'video/webm;codecs=vp9',
      'video/webm',
    ];
    const supportedType = mimeCandidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';

    const recorder = supportedType
      ? new MediaRecorder(combinedStream, { mimeType: supportedType })
      : new MediaRecorder(combinedStream);

    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const startTime = performance.now();
    const hookDelayMs = introHook && isMulti && durationMs >= 2600 ? INTRO_DURATION_MS : 0;
    let stepCount = 0;

    const progressTimer = setInterval(() => {
      const elapsed = performance.now() - startTime;
      setRecordProgress(Math.min(100, Math.round((elapsed / durationMs) * 100)));

      if (isMulti && elapsed >= hookDelayMs) {
        const activeElapsed = elapsed - hookDelayMs;
        const expectedStep = Math.floor(activeElapsed / intervalMs) + 1;
        if (expectedStep > stepCount) {
          stepCount = expectedStep;
          switchToPhotoIndex(stepCount % totalItems, beatSyncAudio, stepCount);
        }
      }
    }, 35);

    recorder.onstop = () => {
      clearInterval(progressTimer);
      soundEngine.stopRecordingAudio();
      introStartRef.current = null;

      const actualMime = recorder.mimeType || supportedType || 'video/mp4';
      const isMp4 = actualMime.includes('mp4');
      const ext = isMp4 ? 'mp4' : 'webm';
      const fileName = `glass-cam-${computedDurationSec}s-${Date.now()}.${ext}`;

      const blob = new Blob(chunks, { type: actualMime });
      const file = new File([blob], fileName, { type: actualMime });
      const url = URL.createObjectURL(blob);

      savedVideoFileRef.current = file;
      setSavedVideoUrl(url);
      setIsRecording(false);
      setRecordProgress(0);
    };

    recorder.start(200);
    setTimeout(() => {
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    }, durationMs);
  };

  return (
    <div
      style={{
        width: '100%',
        maxWidth: '410px',
        margin: '0 auto',
        height: '100dvh',
        maxHeight: '100dvh',
        overflow: 'hidden',
        backgroundColor: '#161618',
        color: '#f5f5f7',
        fontFamily: '"DotGothic16", sans-serif',
        padding: '6px 8px 8px',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: '5px',
      }}
    >
      {/* 1. 極薄ヘッダー（？ボタンでいつでも説明画面を再表示可能） */}
      <header
        style={{
          width: '100%',
          minWidth: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '4px',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
          <span
            style={{
              fontFamily: '"Orbitron", sans-serif',
              fontWeight: 800,
              fontSize: '12px',
              letterSpacing: '0.02em',
              color: '#FFFCE6',
              textShadow: '0 0 8px rgba(255, 240, 160, 0.5)',
              whiteSpace: 'nowrap',
            }}
          >
            GLASS CAM
          </span>

          <TsumButton
            variant="dark"
            onClick={() => setShowWelcome(true)}
            style={{ padding: '4px 6px', fontSize: '10px', borderRadius: '10px' }}
          >
            ？
          </TsumButton>

          <TsumButton
            variant={sensorActive ? 'dark' : 'orange'}
            onClick={handleEnableSensors}
            style={{ padding: '4px 6px', fontSize: '10px', borderRadius: '10px' }}
          >
            {sensorActive ? '📳' : '📳ON'}
          </TsumButton>

          <TsumButton
            variant="dark"
            selected={soundOn}
            onClick={toggleSound}
            style={{ padding: '4px 6px', fontSize: '10px', borderRadius: '10px' }}
          >
            {soundOn ? '🔊' : '🔇'}
          </TsumButton>
        </div>

        <div style={{ display: 'flex', gap: '4px', paddingBottom: '2px', alignItems: 'center', flexShrink: 0 }}>
          <TsumButton
            variant="orange"
            onClick={() => cameraInputRef.current?.click()}
            style={{ padding: '4px 8px', fontSize: '11px', borderRadius: '14px', whiteSpace: 'nowrap' }}
          >
            📸 撮影
          </TsumButton>

          <TsumButton
            variant="dark"
            onClick={() => albumInputRef.current?.click()}
            style={{ padding: '4px 8px', fontSize: '11px', borderRadius: '14px', whiteSpace: 'nowrap' }}
          >
            {photoCount > 1 ? `🖼️ ${currentPhotoIdx + 1}/${photoCount}枚` : '🖼️ 複数/選択'}
          </TsumButton>
        </div>

        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleMainFileChange}
          style={{ display: 'none' }}
        />
        <input
          ref={albumInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleMainFileChange}
          style={{ display: 'none' }}
        />
        <input
          ref={bgInputRef}
          type="file"
          accept="image/*"
          onChange={handleBgFileChange}
          style={{ display: 'none' }}
        />
      </header>

      {/* 複数枚選択中のみ表示されるストーリーズ風インジケーター */}
      {photoCount > 1 && (
        <div
          style={{
            width: '100%',
            display: 'flex',
            gap: photoCount > 15 ? '2px' : '4px',
            padding: '0 2px',
            flexShrink: 0,
          }}
        >
          {Array.from({ length: photoCount }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setIsPreviewPlaying(false);
                switchToPhotoIndex(idx, beatSyncAudio, idx);
              }}
              aria-label={`${idx + 1}枚目に切り替え`}
              style={{
                flex: 1,
                minWidth: 0,
                height: '4px',
                borderRadius: '2px',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                backgroundColor: idx === currentPhotoIdx ? '#FF9F1C' : '#3a3a3f',
                transition: 'background-color 0.15s ease',
              }}
            />
          ))}
        </div>
      )}

      {/* 2. 最大化されたメインプレビュー */}
      <div
        style={{
          flex: '1 1 0%',
          minHeight: 0,
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
        }}
      >
        <canvas
          ref={canvasRef}
          width={600}
          height={750}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
          onPointerLeave={handlePointerLeaveCanvas}
          style={{
            maxHeight: '100%',
            maxWidth: '100%',
            width: 'auto',
            height: '100%',
            objectFit: 'contain',
            aspectRatio: '4 / 5',
            borderRadius: '12px',
            border: '1.5px solid #323236',
            boxShadow: '0 6px 20px rgba(0,0,0,0.5)',
            display: 'block',
            touchAction: 'none',
            cursor: 'grab',
          }}
        />
      </div>

      {/* 3. 操作デッキ */}
      <div
        style={{
          width: '100%',
          minWidth: 0,
          backgroundColor: '#222225',
          borderRadius: '14px',
          padding: '5px 7px',
          border: '1px solid #38383d',
          boxShadow: '0 -2px 12px rgba(0,0,0,0.35)',
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
        }}
      >
        {(statusBanner || isRecording) && (
          <div
            style={{
              backgroundColor: '#18181b',
              borderRadius: '8px',
              padding: '3px 6px',
              fontSize: '10px',
              color: '#FF9F1C',
              textAlign: 'center',
              border: '1px solid #2e2e33',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {isRecording
              ? `🔴 ${computedDurationSec}秒動画を録画中... ${recordProgress}%`
              : statusBanner}
          </div>
        )}

        {/* サブドロワー①：文字入力 */}
        {openDrawer === 'text' && (
          <div
            style={{
              backgroundColor: '#18181b',
              borderRadius: '10px',
              padding: '6px 7px',
              border: '1px solid #2e2e33',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '10px', color: '#FF9F1C' }}>
                ✍️ {photoCount > 1 ? `${currentPhotoIdx + 1}枚目の文字設定` : '台座プレート＆日付の文字'}
              </span>
              <button
                type="button"
                onClick={() => setOpenDrawer('none')}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#8e8e93',
                  fontSize: '10px',
                  fontFamily: '"DotGothic16", sans-serif',
                  cursor: 'pointer',
                  padding: '0 4px',
                }}
              >
                ▼ 閉じる
              </button>
            </div>

            <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
              <span style={{ fontSize: '10px', color: '#aeaeb2', whiteSpace: 'nowrap' }}>🏛️ 台座</span>
              <input
                ref={plateInputRef}
                type="text"
                value={plateText}
                onChange={(e) => setPlateText(e.target.value)}
                placeholder="台座に刻む文字（例：TOKYO 2026 / 卒業旅行）"
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: '4px 8px',
                  borderRadius: '8px',
                  border: '1px solid #52525b',
                  backgroundColor: '#121214',
                  color: '#f2deb3',
                  fontSize: '16px',
                  fontFamily: '"DotGothic16", "Share Tech Mono", sans-serif',
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
              <span style={{ fontSize: '10px', color: '#aeaeb2', whiteSpace: 'nowrap' }}>📟 日付</span>
              <input
                type="text"
                value={dateText}
                onChange={(e) => setDateText(e.target.value)}
                placeholder="2026.12.05"
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: '4px 8px',
                  borderRadius: '8px',
                  border: '1px solid #3f3f46',
                  backgroundColor: '#121214',
                  color: LED_COLORS[ledColor].main,
                  fontSize: '16px',
                  fontFamily: '"Share Tech Mono", monospace',
                }}
              />
              <TsumButton
                selected={showStamp}
                onClick={() => setShowStamp(!showStamp)}
                style={{ padding: '4px 8px', fontSize: '10px', borderRadius: '8px', whiteSpace: 'nowrap' }}
              >
                {showStamp ? '日付ON' : 'OFF'}
              </TsumButton>
            </div>

            <SlideOptionGroup
              items={(Object.keys(LED_COLORS) as LedColorMode[]).map((key) => ({
                id: key,
                label: LED_COLORS[key].label,
                colorDot: LED_COLORS[key].main,
              }))}
              value={ledColor}
              onChange={setLedColor}
              columns={3}
              compact
            />
          </div>
        )}

        {/* サブドロワー②：動画＆演出設定 */}
        {openDrawer === 'video' && (
          <div
            style={{
              backgroundColor: '#18181b',
              borderRadius: '10px',
              padding: '6px 7px',
              border: '1px solid #2e2e33',
              display: 'flex',
              flexDirection: 'column',
              gap: '5px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '10px', color: '#FF9F1C' }}>
                ⚡ 動画・AFピント演出（最大{MAX_PHOTOS}枚）
              </span>
              <button
                type="button"
                onClick={() => setOpenDrawer('none')}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#8e8e93',
                  fontSize: '10px',
                  fontFamily: '"DotGothic16", sans-serif',
                  cursor: 'pointer',
                  padding: '0 4px',
                }}
              >
                ▼ 閉じる
              </button>
            </div>

            <SlideOptionGroup
              items={SLIDE_SPEED_OPTIONS.map((opt) => ({ id: opt.id, label: opt.label }))}
              value={slideSpeedId}
              onChange={setSlideSpeedId}
              columns={4}
              compact
            />

            <SlideOptionGroup
              items={VIDEO_DURATION_OPTIONS.map((opt) => ({ id: opt.id, label: opt.label }))}
              value={videoDurationId}
              onChange={setVideoDurationId}
              columns={5}
              compact
            />

            <SlideOptionGroup
              items={TRANSITION_OPTIONS}
              value={transitionStyle}
              onChange={(v) => {
                setTransitionStyle(v);
                if (photoItemsRef.current.length > 1) {
                  switchToPhotoIndex(currentIdxRef.current + 1, beatSyncAudio, 0);
                }
              }}
              columns={3}
              compact
            />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px', paddingBottom: '2px' }}>
              <TsumButton
                variant="dark"
                selected={introHook}
                onClick={() => {
                  const next = !introHook;
                  setIntroHook(next);
                  if (next) {
                    introStartRef.current = performance.now();
                  }
                }}
                style={{ padding: '4px 4px', fontSize: '10px', borderRadius: '8px' }}
              >
                🎥 冒頭ピント送り:{introHook ? 'ON' : 'OFF'}
              </TsumButton>

              <TsumButton
                variant="dark"
                selected={beatSyncAudio}
                onClick={() => setBeatSyncAudio(!beatSyncAudio)}
                style={{ padding: '4px 4px', fontSize: '10px', borderRadius: '8px' }}
              >
                🎵 音ハメ録画:{beatSyncAudio ? 'ON' : 'OFF'}
              </TsumButton>
            </div>

            {photoCount > 1 && (
              <TsumButton
                variant={isPreviewPlaying ? 'orange' : 'dark'}
                onClick={() => setIsPreviewPlaying(!isPreviewPlaying)}
                style={{ width: '100%', padding: '5px 4px', fontSize: '10px', borderRadius: '9px' }}
              >
                {isPreviewPlaying ? '⏸️ プレビュー停止' : `▶️ ${currentSpeedSec}秒テンポでテスト再生`}
              </TsumButton>
            )}
          </div>
        )}

        {/* サブドロワー③：こだわり調整 */}
        {openDrawer === 'tweak' ? (
          <div
            style={{
              backgroundColor: '#18181b',
              borderRadius: '10px',
              padding: '6px 7px',
              border: '1px solid #2e2e33',
              display: 'flex',
              flexDirection: 'column',
              gap: '5px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '10px', color: '#FF9F1C' }}>
                🎛️ {photoCount > 1 ? `${currentPhotoIdx + 1}枚目のこだわり調整` : 'こだわり調整'}
              </span>
              <button
                type="button"
                onClick={() => setOpenDrawer('none')}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#8e8e93',
                  fontSize: '10px',
                  fontFamily: '"DotGothic16", sans-serif',
                  cursor: 'pointer',
                  padding: '0 4px',
                }}
              >
                ▼ 完了して戻る
              </button>
            </div>

            <SlideOptionGroup items={TWEAK_TABS} value={tweakTab} onChange={setTweakTab} columns={3} compact />

            {tweakTab === 'main' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <SlideOptionGroup
                  items={LENS_OPTIONS}
                  value={lensMode}
                  onChange={(v) => {
                    setActivePresetId('custom');
                    setLensMode(v);
                  }}
                  columns={4}
                  compact
                />

                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                  {(lensMode === 'snowdome' || lensMode === 'marble') && (
                    <>
                      <TsumButton
                        variant="dark"
                        selected={bgStyle === 'dark'}
                        onClick={() => {
                          setActivePresetId('custom');
                          setBgStyle(bgStyle === 'photo' ? 'dark' : 'photo');
                        }}
                        style={{ flex: 1, padding: '4px 5px', fontSize: '10px', borderRadius: '8px' }}
                      >
                        {bgStyle === 'photo' ? '🌑 ダークモードへ' : '☀️ 写真ボケへ'}
                      </TsumButton>

                      <TsumButton
                        variant="orange"
                        onClick={() => bgInputRef.current?.click()}
                        style={{ padding: '4px 8px', fontSize: '10px', borderRadius: '8px' }}
                      >
                        🏞️ 背景写真
                      </TsumButton>

                      {hasCustomBg && (
                        <TsumButton
                          variant="dark"
                          onClick={handleResetBg}
                          style={{ padding: '4px 6px', fontSize: '10px', borderRadius: '8px' }}
                        >
                          戻す
                        </TsumButton>
                      )}
                    </>
                  )}
                </div>

                {lensMode === 'marble' && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px', paddingBottom: '2px' }}>
                    <TsumButton
                      variant="dark"
                      selected={marbleInvert}
                      onClick={() => {
                        setActivePresetId('custom');
                        setMarbleInvert(!marbleInvert);
                      }}
                      style={{ padding: '4px 4px', fontSize: '10px', borderRadius: '8px' }}
                    >
                      🔄 上下反転：{marbleInvert ? 'ON' : 'OFF'}
                    </TsumButton>
                    <TsumButton
                      variant="dark"
                      selected={handHold}
                      onClick={() => {
                        setActivePresetId('custom');
                        setHandHold(!handHold);
                      }}
                      style={{ padding: '4px 4px', fontSize: '10px', borderRadius: '8px' }}
                    >
                      🤏 指でかざす：{handHold ? 'ON' : 'OFF'}
                    </TsumButton>
                  </div>
                )}

                {lensMode === 'snowdome' && (
                  <SlideOptionGroup
                    items={BASE_OPTIONS}
                    value={baseStyle}
                    onChange={(v) => {
                      setActivePresetId('custom');
                      setBaseStyle(v);
                    }}
                    columns={3}
                    compact
                  />
                )}
              </div>
            )}

            {tweakTab === 'effect' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <SlideOptionGroup
                  items={PARTICLE_OPTIONS}
                  value={particleMode}
                  onChange={(v) => {
                    setActivePresetId('custom');
                    setParticleMode(v);
                  }}
                  columns={4}
                  compact
                />

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px', paddingBottom: '2px' }}>
                  <TsumButton
                    variant="dark"
                    selected={showDigicamHud}
                    onClick={() => setShowDigicamHud(!showDigicamHud)}
                    style={{ padding: '4px 4px', fontSize: '10px', borderRadius: '8px' }}
                  >
                    📟 AF枠HUD:{showDigicamHud ? 'ON' : 'OFF'}
                  </TsumButton>

                  <TsumButton
                    variant="dark"
                    selected={showWatermark}
                    onClick={() => setShowWatermark(!showWatermark)}
                    style={{ padding: '4px 4px', fontSize: '10px', borderRadius: '8px' }}
                  >
                    💎 ロゴ透かし:{showWatermark ? 'ON' : 'OFF'}
                  </TsumButton>
                </div>
              </div>
            )}

            {tweakTab === 'filter' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <SlideOptionGroup
                  items={FILTER_OPTIONS}
                  value={filterMode}
                  onChange={(v) => {
                    setActivePresetId('custom');
                    setFilterMode(v);
                  }}
                  columns={5}
                  compact
                />

                {filterMode !== 'clear' && (
                  <ThickTouchBar
                    label="✨ 光の加減"
                    valueText={`${lightIntensity}%`}
                    ratio={(lightIntensity - 15) / 85}
                    onChangeRatio={(r) => setLightIntensity(Math.round(15 + r * 85))}
                  />
                )}
              </div>
            )}
          </div>
        ) : (
          <SlideOptionGroup
            items={STYLE_PRESETS.map((p) => ({ id: p.id, label: p.label, icon: p.icon }))}
            value={activePresetId}
            onChange={applyStylePreset}
            columns={3}
            compact
          />
        )}

        {/* 横幅いっぱいの太いタッチゲージバー */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            width: '100%',
            minWidth: 0,
          }}
        >
          <TsumButton
            variant="dark"
            selected={barMode === 'secondary'}
            onClick={() => setBarMode(barMode === 'primary' ? 'secondary' : 'primary')}
            style={{ padding: '5px 8px', fontSize: '10px', borderRadius: '8px', whiteSpace: 'nowrap', flexShrink: 0 }}
          >
            {lensMode === 'planet'
              ? barMode === 'primary'
                ? '🌍 広さ ⇄'
                : '↻ 回転 ⇄'
              : barMode === 'primary'
                ? '🔍 ピント ⇄'
                : '↕ 中身 ⇄'}
          </TsumButton>

          {lensMode === 'planet' ? (
            barMode === 'primary' ? (
              <ThickTouchBar
                label="地球の広さ"
                valueText={`${Math.round(planetZoom * 100)}%`}
                ratio={(planetZoom - 0.7) / 0.75}
                onChangeRatio={(r) => setPlanetZoom(Math.round((0.7 + r * 0.75) * 100) / 100)}
              />
            ) : (
              <ThickTouchBar
                label="回転角度"
                valueText={`${planetAngle}°`}
                ratio={(planetAngle + 180) / 360}
                onChangeRatio={(r) => setPlanetAngle(Math.round(-180 + r * 360))}
              />
            )
          ) : barMode === 'primary' ? (
            <ThickTouchBar
              label={lensMode === 'inside' ? 'ドーム発光' : '背景ピント（ボケ）'}
              valueText={
                lensMode === 'inside'
                  ? `${lightIntensity}%`
                  : bgStyle === 'dark'
                    ? 'ダーク'
                    : `${bgBlur}px`
              }
              ratio={lensMode === 'inside' ? (lightIntensity - 15) / 85 : bgBlur / 36}
              onChangeRatio={(r) => {
                if (lensMode === 'inside') {
                  setLightIntensity(Math.round(15 + r * 85));
                } else {
                  setBgStyle('photo');
                  setBgBlur(Math.round(r * 36));
                }
              }}
            />
          ) : (
            <ThickTouchBar
              label="レンズ内の上下位置"
              valueText={`${Math.round(lensOffsetY * 100)}%`}
              ratio={(lensOffsetY + 0.35) / 0.77}
              onChangeRatio={(r) => setLensOffsetY(Math.round((-0.35 + r * 0.77) * 100) / 100)}
            />
          )}
        </div>

        {/* サブ機能バー */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: '4px',
            paddingBottom: '2px',
          }}
        >
          <TsumButton
            variant="dark"
            selected={activePresetId === 'random'}
            onClick={handleRandomizeStyle}
            style={{ padding: '5px 2px', borderRadius: '10px', fontSize: '10px' }}
          >
            🎲 おまかせ
          </TsumButton>

          <TsumButton
            variant="dark"
            selected={openDrawer === 'text'}
            onClick={() => toggleDrawer('text')}
            style={{ padding: '5px 2px', borderRadius: '10px', fontSize: '10px' }}
          >
            ✍️ 文字{openDrawer === 'text' ? '▼' : ''}
          </TsumButton>

          <TsumButton
            variant="dark"
            selected={openDrawer === 'video'}
            onClick={() => toggleDrawer('video')}
            style={{ padding: '5px 2px', borderRadius: '10px', fontSize: '10px' }}
          >
            ⚡ 速さ・演出{openDrawer === 'video' ? '▼' : ''}
          </TsumButton>

          <TsumButton
            variant="dark"
            selected={openDrawer === 'tweak'}
            onClick={() => toggleDrawer('tweak')}
            style={{ padding: '5px 2px', borderRadius: '10px', fontSize: '10px' }}
          >
            🎛️ こだわり{openDrawer === 'tweak' ? '▼' : ''}
          </TsumButton>
        </div>

        {/* シャッター・保存バー */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1.25fr)',
            gap: '5px',
            paddingBottom: '2px',
          }}
        >
          <TsumButton
            variant="orange"
            onClick={handleDownloadImage}
            style={{ padding: '7px 4px', borderRadius: '15px', fontSize: '12px' }}
          >
            📸 写真に保存
          </TsumButton>

          <TsumButton
            variant="blue"
            disabled={isRecording}
            onClick={handleRecordVideo}
            style={{ padding: '7px 4px', borderRadius: '15px', fontSize: '11px' }}
          >
            {isRecording
              ? `🔴 録画中 ${recordProgress}%`
              : photoCount > 1
                ? `🎬 ${computedDurationSec}秒録画(${currentSpeedSec}s)`
                : `🎬 ${computedDurationSec}秒録画`}
          </TsumButton>
        </div>
      </div>

      {/* アプリ説明 ＆「はじめる」スタートページ（インスタ経由の初見ユーザー向けガイド） */}
      {showWelcome && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(12, 13, 18, 0.94)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 60,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '360px',
              backgroundColor: '#1f2024',
              borderRadius: '20px',
              border: '1.5px solid #48484f',
              boxShadow: '0 14px 36px rgba(0, 0, 0, 0.65)',
              padding: '20px 18px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              color: '#f5f5f7',
            }}
          >
            {/* タイトル＆アイコンバッジ */}
            <div style={{ textAlign: 'center' }}>
              <div
                style={{
                  width: '54px',
                  height: '54px',
                  margin: '0 auto 8px',
                  borderRadius: '50%',
                  background: 'radial-gradient(circle at 32% 30%, #ffffff 0%, #93c5fd 35%, #1d4ed8 85%, #0f172a 100%)',
                  boxShadow: '0 0 18px rgba(147, 197, 253, 0.45), inset 0 -4px 8px rgba(0,0,0,0.5)',
                  border: '1.5px solid rgba(255,255,255,0.5)',
                }}
              />
              <h1
                style={{
                  margin: '0 0 4px',
                  fontFamily: '"Orbitron", sans-serif',
                  fontSize: '20px',
                  fontWeight: 800,
                  letterSpacing: '0.05em',
                  color: '#FFFCE6',
                  textShadow: '0 0 10px rgba(255, 240, 160, 0.55)',
                }}
              >
                GLASS CAM
              </h1>
              <p style={{ margin: 0, fontSize: '12px', color: '#FF9F1C' }}>
                写真をビー玉・スノードームに閉じ込めるWebカメラ
              </p>
            </div>

            {/* 3ステップの使い方ガイド */}
            <div
              style={{
                backgroundColor: '#141518',
                borderRadius: '14px',
                padding: '12px',
                border: '1px solid #2e3038',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                <span style={{ fontSize: '16px', lineHeight: 1.2 }}>📸</span>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 'bold', color: '#FFFCE6' }}>
                    1. 写真を選ぶ・撮る（最大30枚OK）
                  </div>
                  <div style={{ fontSize: '11px', color: '#aeaeb2', lineHeight: 1.4 }}>
                    昼や夜の明るさを自動判定して、ぴったりのガラス玉・ドームに変換します。
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                <span style={{ fontSize: '16px', lineHeight: 1.2 }}>🫧</span>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 'bold', color: '#FFFCE6' }}>
                    2. 指で動かして・スマホを振って遊ぶ
                  </div>
                  <div style={{ fontSize: '11px', color: '#aeaeb2', lineHeight: 1.4 }}>
                    玉の中を指でなぞって位置調整、スマホを傾けると光の反射や雪・ラメが舞います。
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                <span style={{ fontSize: '16px', lineHeight: 1.2 }}>🎬</span>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 'bold', color: '#FFFCE6' }}>
                    3. 写真やリール用ショート動画で保存
                  </div>
                  <div style={{ fontSize: '11px', color: '#aeaeb2', lineHeight: 1.4 }}>
                    複数枚選ぶとピント送り＆高速切替のショート動画もワンタップで作れます。
                  </div>
                </div>
              </div>
            </div>

            <div style={{ fontSize: '10px', color: '#8e8e93', textAlign: 'center', lineHeight: 1.4 }}>
              ※ アプリのインストールや登録は不要です。選択した写真は端末内だけで処理されます。
            </div>

            {/* はじめるボタン */}
            <div style={{ paddingBottom: '4px' }}>
              <TsumButton
                variant="orange"
                onClick={handleStartApp}
                style={{
                  width: '100%',
                  padding: '12px 10px',
                  borderRadius: '16px',
                  fontSize: '15px',
                  letterSpacing: '0.06em',
                }}
              >
                ✨ はじめる
              </TsumButton>
            </div>
          </div>
        </div>
      )}

      {/* 写真保存完了モーダル */}
      {savedPreviewUrl && (
        <div
          onClick={() => setSavedPreviewUrl(null)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.82)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            zIndex: 50,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#2c2c2e',
              padding: '14px',
              borderRadius: '16px',
              maxWidth: '330px',
              width: '100%',
              textAlign: 'center',
              border: '1px solid #48484a',
            }}
          >
            <p style={{ margin: '0 0 8px', fontSize: '13px', color: '#FFFCE6' }}>
              写真を作成しました！
              <br />
              <span style={{ fontSize: '11px', color: '#aeaeb2' }}>
                （スマホの場合は画像を長押し →「写真に保存」でカメラロールに入ります）
              </span>
            </p>
            <img
              src={savedPreviewUrl}
              alt="保存画像"
              style={{ width: '100%', borderRadius: '10px', display: 'block', marginBottom: '12px' }}
            />
            <TsumButton
              variant="orange"
              onClick={() => setSavedPreviewUrl(null)}
              style={{ width: '100%', padding: '10px', borderRadius: '14px', fontSize: '14px' }}
            >
              閉じる
            </TsumButton>
          </div>
        </div>
      )}

      {/* 動画録画完了モーダル */}
      {savedVideoUrl && (
        <div
          onClick={closeVideoModal}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.84)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '18px',
            zIndex: 50,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#2c2c2e',
              padding: '14px',
              borderRadius: '16px',
              maxWidth: '330px',
              width: '100%',
              textAlign: 'center',
              border: '1px solid #48484a',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <p style={{ margin: 0, fontSize: '13px', color: '#FFFCE6' }}>
              動画が完成しました！
              <br />
              <span style={{ fontSize: '11px', color: '#aeaeb2' }}>
                下のボタンを押して「ビデオを保存」を選ぶと写真フォルダに入ります
              </span>
            </p>

            <video
              src={savedVideoUrl}
              controls
              autoPlay
              loop
              muted={!beatSyncAudio}
              playsInline
              style={{
                width: '100%',
                maxHeight: '52dvh',
                borderRadius: '10px',
                backgroundColor: '#000',
                display: 'block',
              }}
            />

            <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '8px', paddingBottom: '2px' }}>
              <TsumButton
                variant="orange"
                onClick={handleShareSavedVideo}
                style={{ width: '100%', padding: '10px 6px', borderRadius: '14px', fontSize: '13px' }}
              >
                📲 写真フォルダに保存
              </TsumButton>

              <TsumButton
                variant="dark"
                onClick={closeVideoModal}
                style={{ width: '100%', padding: '10px 6px', borderRadius: '14px', fontSize: '13px' }}
              >
                閉じる
              </TsumButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;