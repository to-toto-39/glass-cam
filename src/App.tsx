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
  SLIDE_SPEED_OPTIONS,
  VIDEO_DURATION_OPTIONS,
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
  renderWorldInsideSphere,
  drawParallaxCrystalLayer,
  renderInsideDomeWorld,
  drawPlanetariumDomeOverlay,
  createRealisticBaseCanvas,
  drawEngravedPlate,
  drawPinchingFingers,
  renderTinyPlanet,
  createGrainCanvas,
} from './utils/glassEngine';

type TweakSubTab = 'main' | 'effect' | 'filter';

type PhotoSettings = {
  activePresetId: string;
  lensMode: LensMode;
  particleMode: ParticleMode;
  filterMode: FilterMode;
  baseStyle: BaseStyle;
  marbleInvert: boolean;
  handHold: boolean;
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

const TWEAK_TABS: { id: TweakSubTab; label: string }[] = [
  { id: 'main', label: 'メイン' },
  { id: 'effect', label: 'エフェクト' },
  { id: 'filter', label: 'フィルター' },
];

const SETTINGS_STORAGE_KEY = 'glass-cam-settings-v4';

type SavedSettings = {
  activePresetId: string;
  lensMode: LensMode;
  particleMode: ParticleMode;
  filterMode: FilterMode;
  baseStyle: BaseStyle;
  marbleInvert: boolean;
  handHold: boolean;
  lensOffsetY: number;
  marbleCenterY: number;
  bgStyle: 'photo' | 'dark';
  bgBlur: number;
  lightIntensity: number;
  ledColor: LedColorMode;
  showStamp: boolean;
  plateText: string;
  slideSpeedId: SlideSpeedId;
  videoDurationId: VideoDurationId;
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
    lensOffsetY: 0.14,
    marbleCenterY: 346,
    bgStyle: 'photo',
    bgBlur: 7,
    lightIntensity: 60,
    ledColor: 'cream',
    showStamp: true,
    plateText: 'TOKYO 2026',
    slideSpeedId: '0.3', // 初期からテンポよく切り替わる0.3秒に設定
    videoDurationId: '5',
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
  };
}

export function App() {
  const initial = useRef<SavedSettings>(loadInitialSettings()).current;

  const [activePresetId, setActivePresetId] = useState<string>(initial.activePresetId);
  const [lensMode, setLensMode] = useState<LensMode>(initial.lensMode);
  const [particleMode, setParticleMode] = useState<ParticleMode>(initial.particleMode);
  const [filterMode, setFilterMode] = useState<FilterMode>(initial.filterMode);
  const [baseStyle, setBaseStyle] = useState<BaseStyle>(initial.baseStyle);
  const [marbleInvert, setMarbleInvert] = useState<boolean>(initial.marbleInvert);
  const [handHold, setHandHold] = useState<boolean>(initial.handHold);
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

  // 動画の切り替え速度＆録画秒数設定
  const [slideSpeedId, setSlideSpeedId] = useState<SlideSpeedId>(initial.slideSpeedId);
  const [videoDurationId, setVideoDurationId] = useState<VideoDurationId>(initial.videoDurationId);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(false);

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
  const fadeStartTimeRef = useRef<number>(0);
  const isLoadingItemSettingsRef = useRef<boolean>(false);

  // 切り替え速度に応じたフェード時間（ms）をRefで共有
  const fadeDurationMsRef = useRef<number>(135);

  const customBgImageRef = useRef<HTMLImageElement | HTMLCanvasElement | null>(null);
  const hasCustomBgRef = useRef<boolean>(false);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const grainRef = useRef<HTMLCanvasElement | null>(null);

  const particlesRef = useRef<Particle[]>([]);
  const particleModeRef = useRef<ParticleMode>(initial.particleMode);

  const targetTiltRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const smoothTiltRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastShakeTimeRef = useRef<number>(0);

  const dragStateRef = useRef<{
    active: boolean;
    startClientY: number;
    startMarbleY: number;
    moved: boolean;
  }>({ active: false, startClientY: 0, startMarbleY: initial.marbleCenterY, moved: false });

  const currentSpeedSec =
    SLIDE_SPEED_OPTIONS.find((opt) => opt.id === slideSpeedId)?.sec ?? 0.3;

  // 速度に応じてフェード時間を自動調整（0.15秒の爆速時は約65msでパシッと切り替わる）
  useEffect(() => {
    fadeDurationMsRef.current = Math.min(450, Math.max(40, currentSpeedSec * 1000 * 0.45));
  }, [currentSpeedSec]);

  // 実際の録画秒数を算出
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
        lensOffsetY,
        marbleCenterY,
        bgStyle,
        bgBlur,
        lightIntensity,
        ledColor,
        showStamp,
        plateText,
        slideSpeedId,
        videoDurationId,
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
    slideSpeedId,
    videoDurationId,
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
        sphereNormal: renderWorldInsideSphere(img, bg, 480, false, settings.lensOffsetY),
        sphereInvert: renderWorldInsideSphere(img, bg, 480, true, settings.lensOffsetY),
        insideDome: renderInsideDomeWorld(img, 600, 750, settings.lensOffsetY),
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
        if (items.length > 1) {
          showBanner(`👈 左右タップで1枚ずつ編集 / 🎬動画で速さ設定（${items.length}枚） 👉`, 3400);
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
    (nextIdx: number, playBeep = false) => {
      const items = photoItemsRef.current;
      if (items.length <= 1) return;
      const safeIdx = ((nextIdx % items.length) + items.length) % items.length;
      if (safeIdx === currentIdxRef.current) return;

      if (playBeep) {
        triggerHaptic(true);
      }

      prevIdxRef.current = currentIdxRef.current;
      currentIdxRef.current = safeIdx;
      fadeStartTimeRef.current = performance.now();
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

  // テストプレビュー再生ループ（ユーザーが選んだ速さで連続切替を確認）
  useEffect(() => {
    if (!isPreviewPlaying || photoCount <= 1 || isRecording) return;
    const intervalMs = Math.max(120, Math.round(currentSpeedSec * 1000));
    const timer = setInterval(() => {
      switchToPhotoIndex(currentIdxRef.current + 1, false);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [isPreviewPlaying, photoCount, isRecording, currentSpeedSec, switchToPhotoIndex]);

  useEffect(() => {
    const item = photoItemsRef.current[currentIdxRef.current];
    if (!item) return;
    const customBg = hasCustomBgRef.current ? customBgImageRef.current : null;
    const bg = customBg || item.source;
    item.sphereNormal = renderWorldInsideSphere(item.source, bg, 480, false, lensOffsetY);
    item.sphereInvert = renderWorldInsideSphere(item.source, bg, 480, true, lensOffsetY);
    item.insideDome = renderInsideDomeWorld(item.source, 600, 750, lensOffsetY);
  }, [lensOffsetY]);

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
    dragStateRef.current = {
      active: true,
      startClientY: e.clientY,
      startMarbleY: marbleCenterY,
      moved: false,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse' && !dragStateRef.current.active) {
      const rect = e.currentTarget.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      targetTiltRef.current = { x: nx, y: ny };
      return;
    }

    if (!dragStateRef.current.active) return;

    const deltaScreenY = e.clientY - dragStateRef.current.startClientY;
    if (Math.abs(deltaScreenY) > 7) {
      dragStateRef.current.moved = true;
    }

    if (dragStateRef.current.moved && (lensMode === 'marble' || lensMode === 'snowdome')) {
      const rect = e.currentTarget.getBoundingClientRect();
      const scaleY = 750 / rect.height;
      const rawY = dragStateRef.current.startMarbleY + deltaScreenY * scaleY;
      const minY = lensMode === 'marble' ? 235 : 230;
      const maxY = lensMode === 'marble' ? 455 : 350;
      const clampedY = Math.round(Math.max(minY, Math.min(maxY, rawY)));
      setMarbleCenterY(clampedY);
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.active) return;
    const wasMoved = dragStateRef.current.moved;
    dragStateRef.current.active = false;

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
        switchToPhotoIndex(currentIdxRef.current - 1, true);
        return;
      }
      if (canvasX > 415) {
        switchToPhotoIndex(currentIdxRef.current + 1, true);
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

  // 最大30枚まで一括読み込み対応
  const handleMainFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList).slice(0, MAX_PHOTOS);
    if (files.length > 5) {
      showBanner(`⏳ ${files.length}枚の写真を読み込み中...`, 3000);
    }

    const customBg = hasCustomBgRef.current ? customBgImageRef.current : null;

    const loadedItems = await Promise.all(
      files.map(
        (file) =>
          new Promise<PhotoItem | null>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              const img = new Image();
              img.onload = () => {
                resolve(buildPhotoItem(img, formatFileDate(file.lastModified), plateText, customBg));
              };
              img.onerror = () => resolve(null);
              img.src = reader.result as string;
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          })
      )
    );

    const validItems = loadedItems.filter((it): it is PhotoItem => it !== null);
    if (validItems.length > 0) {
      applyPhotoList(validItems, true);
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
      includeParticles: boolean
    ) => {
      if (alpha <= 0) return;
      const s = item.settings;

      ctx.save();
      ctx.globalAlpha = alpha;

      const cx = W / 2;
      const activeBg = hasCustomBg && customBgImageRef.current ? customBgImageRef.current : item.source;

      if (s.lensMode === 'snowdome') {
        const domeCy = Math.min(350, s.marbleCenterY);
        if (s.bgStyle === 'photo') {
          drawBlurredPhotoBackdrop(ctx, activeBg, W, H, s.bgBlur, 0.78, tx, ty);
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
        ctx.drawImage(baseCanvas, cx - 200, baseY - 12);

        drawEngravedPlate(ctx, cx, baseY + 34, s.plateText);

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, domeCy, r, 0, Math.PI * 2);
        ctx.clip();
        const pScale = 1.07;
        const dw = r * 2 * pScale;
        ctx.drawImage(item.sphereNormal, cx - dw / 2 - tx * 14, domeCy - dw / 2 - ty * 14, dw, dw);
        ctx.restore();

        if (includeParticles && s.particleMode !== 'none') {
          drawParticlesClipped(ctx, tx, ty, s.particleMode, { cx, cy: domeCy, r: r - 2 });
        }
        drawParallaxCrystalLayer(ctx, cx, domeCy, r, tx, ty, true);
      } else if (s.lensMode === 'marble') {
        const mCy = s.marbleCenterY;
        const r = 236;

        if (s.bgStyle === 'photo') {
          drawBlurredPhotoBackdrop(ctx, activeBg, W, H, s.bgBlur, 0.96, tx, ty);
        } else {
          drawAmbientGlassBackdrop(ctx, W, H, mCy, item.colors, tx, ty);
        }

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const halo = ctx.createRadialGradient(cx, mCy, r * 0.88, cx, mCy, r * 1.18);
        halo.addColorStop(0, 'rgba(255, 250, 235, 0.22)');
        halo.addColorStop(0.55, 'rgba(255, 240, 210, 0.08)');
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(cx, mCy, r * 1.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const sphere = s.marbleInvert ? item.sphereInvert : item.sphereNormal;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, mCy, r, 0, Math.PI * 2);
        ctx.clip();
        const pScale = 1.07;
        const dw = r * 2 * pScale;
        ctx.drawImage(sphere, cx - dw / 2 - tx * 15, mCy - dw / 2 - ty * 15, dw, dw);
        ctx.restore();

        if (includeParticles && s.particleMode !== 'none') {
          drawParticlesClipped(ctx, tx, ty, s.particleMode, { cx, cy: mCy, r: r - 2 });
        }
        drawParallaxCrystalLayer(ctx, cx, mCy, r, tx, ty, false);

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
        ctx.drawImage(item.insideDome, (W - dw) / 2 - tx * 18, (H - dh) / 2 - ty * 18, dw, dh);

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
        ctx.drawImage(item.planet, -W / 2, -W / 2, W, W);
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
      const focusY = s.lensMode === 'marble' ? s.marbleCenterY : 285;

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

      if (s.showStamp) {
        const ledPalette = LED_COLORS[s.ledColor];
        drawSevenSegmentText(ctx, s.dateText, cx, H - 78, 32, ledPalette);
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

      let fadeAlpha = 1;
      const fadeDur = fadeDurationMsRef.current;
      if (prevIdxRef.current !== null && items[prevIdxRef.current]) {
        const elapsed = performance.now() - fadeStartTimeRef.current;
        fadeAlpha = Math.min(1, elapsed / fadeDur);
        drawConfiguredPhotoFrame(ctx, items[prevIdxRef.current], 1, tx, ty, false);
        if (fadeAlpha >= 1) {
          prevIdxRef.current = null;
        }
      }

      drawConfiguredPhotoFrame(ctx, currentItem, fadeAlpha, tx, ty, true);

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

  // ユーザーが指定した「速さ（0.15s〜1.2s）」と「秒数（3s〜15s / 1周分）」で録画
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

    triggerShakeEffect(1.2);

    const stream = canvas.captureStream(30);
    const mimeCandidates = [
      'video/mp4;codecs=avc1',
      'video/mp4',
      'video/webm;codecs=vp9',
      'video/webm',
    ];
    const supportedType = mimeCandidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';

    const recorder = supportedType
      ? new MediaRecorder(stream, { mimeType: supportedType })
      : new MediaRecorder(stream);

    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const startTime = performance.now();
    let stepCount = 0;

    const progressTimer = setInterval(() => {
      const elapsed = performance.now() - startTime;
      setRecordProgress(Math.min(100, Math.round((elapsed / durationMs) * 100)));

      if (isMulti) {
        const expectedStep = Math.floor(elapsed / intervalMs);
        if (expectedStep > stepCount) {
          stepCount = expectedStep;
          switchToPhotoIndex(stepCount % totalItems, false);
        }
      }
    }, 40);

    recorder.onstop = () => {
      clearInterval(progressTimer);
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

  const isSphereMode = lensMode === 'snowdome' || lensMode === 'marble';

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
      {/* 1. 極薄ヘッダー */}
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

      {/* 複数枚選択中のみ表示されるストーリーズ風インジケーター（最大30枚対応） */}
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
                switchToPhotoIndex(idx, true);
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
            cursor: 'pointer',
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

        {/* サブドロワー②：動画設定（速さ ＆ 秒数 ＆ テスト再生） */}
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
                🎬 動画の速さ・秒数（最大{MAX_PHOTOS}枚対応）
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

            {/* 1. 切り替えの速さ（0.15秒爆速〜1.2秒） */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '9px', color: '#aeaeb2' }}>⚡ 写真が切り替わる速さ</span>
              <SlideOptionGroup
                items={SLIDE_SPEED_OPTIONS.map((opt) => ({ id: opt.id, label: opt.label }))}
                value={slideSpeedId}
                onChange={setSlideSpeedId}
                columns={4}
                compact
              />
            </div>

            {/* 2. 録画する秒数 */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '9px', color: '#aeaeb2' }}>
                ⏱️ 動画の長さ（現在：{computedDurationSec}秒）
              </span>
              <SlideOptionGroup
                items={VIDEO_DURATION_OPTIONS.map((opt) => ({ id: opt.id, label: opt.label }))}
                value={videoDurationId}
                onChange={setVideoDurationId}
                columns={5}
                compact
              />
            </div>

            {/* 3. 複数枚選択時はその場で速さをテスト再生できるボタン */}
            {photoCount > 1 && (
              <TsumButton
                variant={isPreviewPlaying ? 'orange' : 'dark'}
                onClick={() => setIsPreviewPlaying(!isPreviewPlaying)}
                style={{ width: '100%', padding: '5px 4px', fontSize: '10px', borderRadius: '9px' }}
              >
                {isPreviewPlaying ? '⏸️ プレビュー再生を止める' : `▶️ この速さ（${currentSpeedSec}秒）でプレビュー再生`}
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

                {isSphereMode && (
                  <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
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
                  </div>
                )}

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
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '10px', color: '#aeaeb2', whiteSpace: 'nowrap' }}>
                      光の加減: {lightIntensity}%
                    </span>
                    <input
                      type="range"
                      min={15}
                      max={100}
                      value={lightIntensity}
                      onChange={(e) => setLightIntensity(Number(e.target.value))}
                      style={{ flex: 1, minWidth: 0, accentColor: '#FF9F1C', cursor: 'pointer', height: '14px' }}
                    />
                  </div>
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

        {/* 高さ固定のスライダーバー */}
        <div
          style={{
            backgroundColor: '#18181b',
            borderRadius: '9px',
            padding: '4px 7px',
            border: '1px solid #2e2e33',
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
            gap: '6px',
          }}
        >
          {lensMode === 'planet' ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                <span style={{ fontSize: '10px', color: '#aeaeb2', whiteSpace: 'nowrap' }}>
                  🌍 広さ:{Math.round(planetZoom * 100)}%
                </span>
                <input
                  type="range"
                  min={70}
                  max={145}
                  value={Math.round(planetZoom * 100)}
                  onChange={(e) => setPlanetZoom(Number(e.target.value) / 100)}
                  style={{ flex: 1, minWidth: 0, accentColor: '#FF9F1C', cursor: 'pointer', height: '14px' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                <span style={{ fontSize: '10px', color: '#aeaeb2', whiteSpace: 'nowrap' }}>
                  ↻ 回転
                </span>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={planetAngle}
                  onChange={(e) => setPlanetAngle(Number(e.target.value))}
                  style={{ flex: 1, minWidth: 0, accentColor: '#FF9F1C', cursor: 'pointer', height: '14px' }}
                />
              </div>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                <span style={{ fontSize: '10px', color: '#aeaeb2', whiteSpace: 'nowrap' }}>
                  {lensMode === 'inside' ? '🌌 発光' : `ピント:${bgStyle === 'dark' ? '暗' : bgBlur}`}
                </span>
                <input
                  type="range"
                  min={0}
                  max={36}
                  value={lensMode === 'inside' ? Math.round((lightIntensity / 100) * 36) : bgBlur}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (lensMode === 'inside') {
                      setLightIntensity(Math.max(15, Math.round((val / 36) * 100)));
                    } else {
                      setBgStyle('photo');
                      setBgBlur(val);
                    }
                  }}
                  style={{ flex: 1, minWidth: 0, accentColor: '#FF9F1C', cursor: 'pointer', height: '14px' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                <span style={{ fontSize: '10px', color: '#aeaeb2', whiteSpace: 'nowrap' }}>
                  ↕ 中身
                </span>
                <input
                  type="range"
                  min={-25}
                  max={35}
                  value={Math.round(lensOffsetY * 100)}
                  onChange={(e) => setLensOffsetY(Number(e.target.value) / 100)}
                  style={{ flex: 1, minWidth: 0, accentColor: '#FF9F1C', cursor: 'pointer', height: '14px' }}
                />
              </div>
            </>
          )}
        </div>

        {/* サブ機能バー（4等分で横幅ぴったり収まり） */}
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
            ⚡ 速さ・秒{openDrawer === 'video' ? '▼' : ''}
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
                ? `🎬 ${computedDurationSec}秒録画(${currentSpeedSec}s切替)`
                : `🎬 ${computedDurationSec}秒録画`}
          </TsumButton>
        </div>
      </div>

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
              muted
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