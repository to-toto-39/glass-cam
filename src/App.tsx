import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  type LensMode,
  type ParticleMode,
  type FilterMode,
  type BaseStyle,
  type LedColorMode,
  type Particle,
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

type PhotoItem = {
  source: HTMLImageElement | HTMLCanvasElement;
  dateStr: string;
  isNight: boolean;
  colors: string[];
  sphereNormal: HTMLCanvasElement;
  sphereInvert: HTMLCanvasElement;
  insideDome: HTMLCanvasElement;
  planet: HTMLCanvasElement;
};

const TWEAK_TABS: { id: TweakSubTab; label: string }[] = [
  { id: 'main', label: 'メイン' },
  { id: 'effect', label: 'エフェクト' },
  { id: 'filter', label: 'フィルター' },
];

const SETTINGS_STORAGE_KEY = 'glass-cam-settings-v3';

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

  // ビー玉の画面上のY座標（指で上下ドラッグして自由に動かせる）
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

  const [openDrawer, setOpenDrawer] = useState<'none' | 'text' | 'tweak'>('none');
  const [tweakTab, setTweakTab] = useState<TweakSubTab>('main');

  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordProgress, setRecordProgress] = useState<number>(0);
  const [savedPreviewUrl, setSavedPreviewUrl] = useState<string | null>(null);

  // 複数枚写真スライドショー管理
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

  const customBgImageRef = useRef<HTMLImageElement | HTMLCanvasElement | null>(null);
  const hasCustomBgRef = useRef<boolean>(false);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const grainRef = useRef<HTMLCanvasElement | null>(null);

  const particlesRef = useRef<Particle[]>([]);
  const particleModeRef = useRef<ParticleMode>(initial.particleMode);

  const targetTiltRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const smoothTiltRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastShakeTimeRef = useRef<number>(0);

  // 指でビー玉を上下にドラッグするための状態Ref
  const dragStateRef = useRef<{
    active: boolean;
    startClientY: number;
    startMarbleY: number;
    moved: boolean;
  }>({ active: false, startClientY: 0, startMarbleY: initial.marbleCenterY, moved: false });

  const showBanner = useCallback((msg: string, duration = 2200) => {
    setStatusBanner(msg);
    setTimeout(() => {
      setStatusBanner((prev) => (prev === msg ? null : prev));
    }, duration);
  }, []);

  useEffect(() => {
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
    ledColor,
    showStamp,
    plateText,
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

  const toggleDrawer = (target: 'text' | 'tweak') => {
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

  // 1枚の画像からレンズキャッシュ・昼夜判定・抽出色を構築
  const buildPhotoItem = useCallback(
    (
      img: HTMLImageElement | HTMLCanvasElement,
      dateStr: string,
      offsetY: number,
      customBg: HTMLImageElement | HTMLCanvasElement | null
    ): PhotoItem => {
      const bg = customBg || img;
      return {
        source: img,
        dateStr,
        isNight: detectImageIsNight(img),
        colors: extractColorsFromSource(img),
        sphereNormal: renderWorldInsideSphere(img, bg, 500, false, offsetY),
        sphereInvert: renderWorldInsideSphere(img, bg, 500, true, offsetY),
        insideDome: renderInsideDomeWorld(img, 600, 750, offsetY),
        planet: renderTinyPlanet(img, 520),
      };
    },
    []
  );

  // 写真リスト（1枚または複数枚）をセットし、昼夜を自動認識して初期スタイルを切り替える
  const applyPhotoList = useCallback(
    (items: PhotoItem[], autoDetectDayNight = true) => {
      if (items.length === 0) return;
      photoItemsRef.current = items;
      currentIdxRef.current = 0;
      prevIdxRef.current = null;
      setPhotoCount(items.length);
      setCurrentPhotoIdx(0);

      const first = items[0];
      setDateText(first.dateStr);
      baseCanvasRef.current = createRealisticBaseCanvas(baseStyle, first.colors[0]);

      if (autoDetectDayNight) {
        if (first.isNight) {
          applyStylePreset('memory_dome');
          initParticles('photo', true, first.colors);
          showBanner(
            items.length > 1
              ? `🌙 夜景を認識 → 思い出ドーム（${items.length}枚選択中）`
              : '🌙 夜景を認識 → 思い出ドームに設定'
          );
        } else {
          applyStylePreset('clear_marble');
          initParticles('none', false, first.colors);
          showBanner(
            items.length > 1
              ? `☀️ 昼の景色を認識 → クリア玉（${items.length}枚選択中）`
              : '☀️ 昼の景色を認識 → クリア玉に設定'
          );
        }
      } else {
        initParticles(particleModeRef.current, true, first.colors);
      }
    },
    [applyStylePreset, baseStyle, initParticles, showBanner]
  );

  // スライドショーで次の写真へ滑らかにクロスフェード切り替え
  const switchToPhotoIndex = useCallback(
    (nextIdx: number) => {
      const items = photoItemsRef.current;
      if (items.length <= 1) return;
      const safeIdx = ((nextIdx % items.length) + items.length) % items.length;
      if (safeIdx === currentIdxRef.current) return;

      prevIdxRef.current = currentIdxRef.current;
      currentIdxRef.current = safeIdx;
      fadeStartTimeRef.current = performance.now();
      setCurrentPhotoIdx(safeIdx);

      const nextItem = items[safeIdx];
      setDateText(nextItem.dateStr);
      baseCanvasRef.current = createRealisticBaseCanvas(baseStyle, nextItem.colors[0]);

      // 切り替え時に新しい写真の色で粒子をふわっと舞い上げる
      if (particleModeRef.current !== 'none') {
        const palette =
          particleModeRef.current === 'photo'
            ? nextItem.colors
            : particleModeRef.current === 'snow'
              ? ['#ffffff', '#f0f9ff', '#e0f2fe']
              : ['#fde047', '#f59e0b', '#fef08a', '#ffffff'];
        particlesRef.current.forEach((p, idx) => {
          p.color = palette[idx % palette.length];
          p.vx += (Math.random() - 0.5) * 4.5;
          p.vy = -(1.5 + Math.random() * 4.0);
        });
      }
    },
    [baseStyle]
  );

  // lensOffsetY 変更時に全写真の球体・ドームキャッシュを再構築
  useEffect(() => {
    if (photoItemsRef.current.length === 0) return;
    const customBg = hasCustomBgRef.current ? customBgImageRef.current : null;
    photoItemsRef.current = photoItemsRef.current.map((item) =>
      buildPhotoItem(item.source, item.dateStr, lensOffsetY, customBg)
    );
  }, [lensOffsetY, buildPhotoItem]);

  // 初回マウント時にサンプル画像を読み込み
  useEffect(() => {
    grainRef.current = createGrainCanvas(300);
    const sample = createDefaultSampleImage();
    const item = buildPhotoItem(sample, getTodayFormatted(), lensOffsetY, null);
    applyPhotoList([item], false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    initParticles(particleMode, true);
  }, [particleMode, initParticles]);

  // 複数枚選択中のプレビュー自動スライド（録画中以外も2.6秒ごとに切り替え確認できる）
  useEffect(() => {
    if (photoCount <= 1 || isRecording) return;
    const timer = setInterval(() => {
      switchToPhotoIndex(currentIdxRef.current + 1);
    }, 2600);
    return () => clearInterval(timer);
  }, [photoCount, isRecording, switchToPhotoIndex]);

  const triggerShakeEffect = useCallback(
    (strength = 1.0) => {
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

      showBanner('✨ シャラシャラ…！', 950);
    },
    [showBanner]
  );

  // ==========================================
  // プレビュー上の指操作（上下ドラッグでビー玉移動 ＆ 短タップで粒子・台座入力）
  // ==========================================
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
    // PCマウスの傾き視差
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

    // ドラッグではなく短いタップだった場合
    if (lensMode === 'snowdome') {
      const rect = e.currentTarget.getBoundingClientRect();
      const canvasY = ((e.clientY - rect.top) / rect.height) * 750;
      const canvasX = ((e.clientX - rect.left) / rect.width) * 600;
      const domeCy = Math.min(350, marbleCenterY);
      const baseY = domeCy + 224 - 24;
      if (canvasY >= baseY + 15 && canvasY <= baseY + 95 && canvasX >= 110 && canvasX <= 490) {
        triggerHaptic(true);
        setOpenDrawer('text');
        setTimeout(() => {
          plateInputRef.current?.focus();
        }, 60);
        return;
      }
    }

    // 複数枚選択中ならタップで次の写真へ送る＋粒子も舞わせる
    if (photoItemsRef.current.length > 1) {
      switchToPhotoIndex(currentIdxRef.current + 1);
    }
    triggerShakeEffect(1.0);
  };

  const handlePointerLeaveCanvas = () => {
    targetTiltRef.current = { x: 0, y: 0 };
  };

  // ==========================================
  // 加速度・ジャイロセンサー
  // ==========================================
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

  // 1枚または複数枚の写真ファイル読み込み（最大10枚）
  const handleMainFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList).slice(0, 10);
    const customBg = hasCustomBgRef.current ? customBgImageRef.current : null;

    const loadedItems = await Promise.all(
      files.map(
        (file) =>
          new Promise<PhotoItem | null>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              const img = new Image();
              img.onload = () => {
                resolve(buildPhotoItem(img, formatFileDate(file.lastModified), lensOffsetY, customBg));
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
          buildPhotoItem(item.source, item.dateStr, lensOffsetY, img)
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
      buildPhotoItem(item.source, item.dateStr, lensOffsetY, null)
    );
  };

  // ==========================================
  // メインCanvasアニメーション＆クロスフェード描画ループ
  // ==========================================
  useEffect(() => {
    let animId: number;
    const W = 600;
    const H = 750;

    const drawPhotoLayer = (
      ctx: CanvasRenderingContext2D,
      item: PhotoItem,
      alpha: number,
      tx: number,
      ty: number
    ) => {
      if (alpha <= 0) return;
      ctx.save();
      ctx.globalAlpha = alpha;

      const cx = W / 2;
      const activeBg = hasCustomBg && customBgImageRef.current ? customBgImageRef.current : item.source;

      if (lensMode === 'snowdome') {
        const domeCy = Math.min(350, marbleCenterY);
        if (bgStyle === 'photo') {
          drawBlurredPhotoBackdrop(ctx, activeBg, W, H, bgBlur, 0.78, tx, ty);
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

        if (baseCanvasRef.current) {
          ctx.drawImage(baseCanvasRef.current, cx - 200, baseY - 12);
        }

        drawEngravedPlate(ctx, cx, baseY + 34, plateText);

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, domeCy, r, 0, Math.PI * 2);
        ctx.clip();
        const pScale = 1.07;
        const dw = r * 2 * pScale;
        ctx.drawImage(item.sphereNormal, cx - dw / 2 - tx * 14, domeCy - dw / 2 - ty * 14, dw, dw);
        ctx.restore();
      } else if (lensMode === 'marble') {
        const mCy = marbleCenterY;
        const r = 236;

        if (bgStyle === 'photo') {
          drawBlurredPhotoBackdrop(ctx, activeBg, W, H, bgBlur, 0.96, tx, ty);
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

        const sphere = marbleInvert ? item.sphereInvert : item.sphereNormal;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, mCy, r, 0, Math.PI * 2);
        ctx.clip();
        const pScale = 1.07;
        const dw = r * 2 * pScale;
        ctx.drawImage(sphere, cx - dw / 2 - tx * 15, mCy - dw / 2 - ty * 15, dw, dw);
        ctx.restore();
      } else if (lensMode === 'inside') {
        const pScale = 1.08;
        const dw = W * pScale;
        const dh = H * pScale;
        ctx.drawImage(item.insideDome, (W - dw) / 2 - tx * 18, (H - dh) / 2 - ty * 18, dw, dh);
      } else if (lensMode === 'planet') {
        const pCy = 330;
        ctx.save();
        ctx.translate(cx, pCy);
        ctx.rotate(tx * 0.18 + (planetAngle * Math.PI) / 180);
        ctx.scale(planetZoom, planetZoom);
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
      }

      ctx.restore();
    };

    const drawParticles = (
      ctx: CanvasRenderingContext2D,
      tiltX: number,
      tiltY: number,
      clipCircle?: { cx: number; cy: number; r: number }
    ) => {
      if (particleMode === 'none') return;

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
        ctx.shadowBlur = particleMode === 'snow' ? 4 : 10;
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

      const cx = W / 2;

      // クロスフェード進行度計算（0.65秒かけて滑らかに切り替わる）
      let fadeAlpha = 1;
      if (prevIdxRef.current !== null && items[prevIdxRef.current]) {
        const elapsed = performance.now() - fadeStartTimeRef.current;
        fadeAlpha = Math.min(1, elapsed / 650);
        drawPhotoLayer(ctx, items[prevIdxRef.current], 1, tx, ty);
        if (fadeAlpha >= 1) {
          prevIdxRef.current = null;
        }
      }

      drawPhotoLayer(ctx, currentItem, fadeAlpha, tx, ty);

      // ガラス表面反射・手持ち指・粒子レイヤー
      if (lensMode === 'snowdome') {
        const domeCy = Math.min(350, marbleCenterY);
        const r = 224;
        drawParticles(ctx, tx, ty, { cx, cy: domeCy, r: r - 2 });
        drawParallaxCrystalLayer(ctx, cx, domeCy, r, tx, ty, true);
      } else if (lensMode === 'marble') {
        const mCy = marbleCenterY;
        const r = 236;
        drawParticles(ctx, tx, ty, { cx, cy: mCy, r: r - 2 });
        drawParallaxCrystalLayer(ctx, cx, mCy, r, tx, ty, false);

        if (handHold) {
          drawPinchingFingers(ctx, cx, mCy, r);
        }

        const bottomFade = ctx.createLinearGradient(0, H - 150, 0, H);
        bottomFade.addColorStop(0, 'rgba(0, 0, 0, 0)');
        bottomFade.addColorStop(1, 'rgba(8, 10, 16, 0.48)');
        ctx.fillStyle = bottomFade;
        ctx.fillRect(0, H - 150, W, 150);
      } else if (lensMode === 'inside') {
        drawParticles(ctx, tx, ty);
        drawPlanetariumDomeOverlay(ctx, W, H, tx, ty);
      } else if (lensMode === 'planet') {
        drawParticles(ctx, tx, ty);
        const vig = ctx.createRadialGradient(cx, 330, 160, cx, 330, 380);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(0,0,0,0.58)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);
      }

      // 光・質感フィルター
      const intensity = lightIntensity / 100;
      const focusY = lensMode === 'marble' ? marbleCenterY : 285;

      if (filterMode === 'utsurun') {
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
          ctx.globalAlpha = 0.85 * intensity;
          ctx.drawImage(grainRef.current, 0, 0, W, H);
        }
        ctx.restore();
      } else if (filterMode === 'lightleak') {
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
          ctx.globalAlpha = 0.8 * intensity;
          ctx.drawImage(grainRef.current, 0, 0, W, H);
        }
        ctx.restore();
      } else if (filterMode === 'flare') {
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
          ctx.globalAlpha = 0.65 * intensity;
          ctx.drawImage(grainRef.current, 0, 0, W, H);
        }
        ctx.restore();
      } else if (filterMode === 'digicam') {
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
          ctx.globalAlpha = 0.85 * intensity;
          ctx.drawImage(grainRef.current, 0, 0, W, H);
        }
        ctx.restore();
      } else if (filterMode === 'clear' && grainRef.current) {
        ctx.save();
        ctx.globalCompositeOperation = 'soft-light';
        ctx.globalAlpha = 0.28;
        ctx.drawImage(grainRef.current, 0, 0, W, H);
        ctx.restore();
      }

      if (showStamp) {
        const ledPalette = LED_COLORS[ledColor];
        drawSevenSegmentText(ctx, dateText, cx, H - 78, 32, ledPalette);
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [
    lensMode,
    particleMode,
    filterMode,
    marbleInvert,
    handHold,
    marbleCenterY,
    bgStyle,
    hasCustomBg,
    bgBlur,
    planetZoom,
    planetAngle,
    lightIntensity,
    dateText,
    plateText,
    ledColor,
    showStamp,
  ]);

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

  // 複数枚なら10秒スライドショー動画、1枚なら5秒動画を録画して保存
  const handleRecordVideo = () => {
    const canvas = canvasRef.current;
    if (!canvas || isRecording) return;

    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      alert('お使いのブラウザは動画録画に対応していません。「写真に保存」をご利用ください。');
      return;
    }

    const totalItems = photoItemsRef.current.length;
    const isMulti = totalItems > 1;
    const durationMs = isMulti ? 10000 : 5000;

    setIsRecording(true);
    setRecordProgress(0);

    // 複数枚の場合は1枚目から順番に均等間隔で切り替える
    if (isMulti) {
      currentIdxRef.current = 0;
      prevIdxRef.current = null;
      setCurrentPhotoIdx(0);
      setDateText(photoItemsRef.current[0].dateStr);
    }

    triggerShakeEffect(1.2);

    const stream = canvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported('video/mp4')
      ? 'video/mp4'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';

    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    const startTime = performance.now();
    let stepIndex = 0;
    const intervalPerPhoto = isMulti ? durationMs / totalItems : durationMs;

    const progressTimer = setInterval(() => {
      const elapsed = performance.now() - startTime;
      setRecordProgress(Math.min(100, Math.round((elapsed / durationMs) * 100)));

      if (isMulti) {
        const expectedStep = Math.min(totalItems - 1, Math.floor(elapsed / intervalPerPhoto));
        if (expectedStep > stepIndex) {
          stepIndex = expectedStep;
          switchToPhotoIndex(stepIndex);
        }
      }
    }, 100);

    recorder.onstop = () => {
      clearInterval(progressTimer);
      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const a = document.createElement('a');
      a.href = url;
      a.download = `glass-cam-${isMulti ? '10s-' : ''}${Date.now()}.${ext}`;
      a.click();
      setIsRecording(false);
      setRecordProgress(0);
      showBanner(isMulti ? '🎬 10秒スライドショー動画を保存しました！' : '🎬 動画を保存しました！');
    };

    recorder.start();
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
        maxWidth: '410px',
        margin: '0 auto',
        height: '100dvh',
        maxHeight: '100dvh',
        overflow: 'hidden',
        backgroundColor: '#161618',
        color: '#f5f5f7',
        fontFamily: '"DotGothic16", sans-serif',
        padding: '6px 10px 10px',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: '6px',
      }}
    >
      {/* 1. 極薄ヘッダー */}
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <span
            style={{
              fontFamily: '"Orbitron", sans-serif',
              fontWeight: 800,
              fontSize: '13px',
              letterSpacing: '0.03em',
              color: '#FFFCE6',
              textShadow: '0 0 8px rgba(255, 240, 160, 0.5)',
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

        <div style={{ display: 'flex', gap: '5px', paddingBottom: '2px' }}>
          <TsumButton
            variant="orange"
            onClick={() => cameraInputRef.current?.click()}
            style={{ padding: '4px 9px', fontSize: '11px', borderRadius: '14px' }}
          >
            📸 撮影
          </TsumButton>

          {/* 1枚でも複数枚（最大10枚）でも選択可能 */}
          <TsumButton
            variant="dark"
            onClick={() => albumInputRef.current?.click()}
            style={{ padding: '4px 9px', fontSize: '11px', borderRadius: '14px' }}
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

      {/* 2. 最大化されたメインプレビュー（指で上下ドラッグしてビー玉移動可能） */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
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
            height: 'auto',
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
          backgroundColor: '#222225',
          borderRadius: '14px',
          padding: '6px 8px',
          border: '1px solid #38383d',
          boxShadow: '0 -2px 12px rgba(0,0,0,0.35)',
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: '5px',
        }}
      >
        {/* 昼・夜自動認識や録画進行状況などのスリム通知バー */}
        {(statusBanner || isRecording) && (
          <div
            style={{
              backgroundColor: '#18181b',
              borderRadius: '8px',
              padding: '3px 8px',
              fontSize: '10px',
              color: '#FF9F1C',
              textAlign: 'center',
              border: '1px solid #2e2e33',
            }}
          >
            {isRecording
              ? `🔴 ${photoCount > 1 ? '10秒スライド動画' : '5秒動画'}を録画中... ${recordProgress}%`
              : statusBanner}
          </div>
        )}

        {/* サブドロワー①：文字入力（台座プレート文字 ＆ デジタル日付） */}
        {openDrawer === 'text' && (
          <div
            style={{
              backgroundColor: '#18181b',
              borderRadius: '10px',
              padding: '7px 8px',
              border: '1px solid #2e2e33',
              display: 'flex',
              flexDirection: 'column',
              gap: '5px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '10px', color: '#FF9F1C' }}>
                ✍️ {lensMode === 'snowdome' ? '台座プレート＆日付の文字' : '日付スタンプ設定'}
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
                  padding: '5px 8px',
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
                  padding: '5px 8px',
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
                style={{ padding: '5px 9px', fontSize: '10px', borderRadius: '8px' }}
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

        {/* サブドロワー②：こだわり調整 */}
        {openDrawer === 'tweak' ? (
          <div
            style={{
              backgroundColor: '#18181b',
              borderRadius: '10px',
              padding: '7px 8px',
              border: '1px solid #2e2e33',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '10px', color: '#FF9F1C' }}>🎛️ こだわり調整</span>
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
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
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
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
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
                      style={{ flex: 1, accentColor: '#FF9F1C', cursor: 'pointer', height: '14px' }}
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

        {/* 高さ固定の「ピント／広さ」＆「↕ 中身位置／↻ 回転」スライダーバー */}
        <div
          style={{
            backgroundColor: '#18181b',
            borderRadius: '9px',
            padding: '4px 8px',
            border: '1px solid #2e2e33',
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '8px',
          }}
        >
          {lensMode === 'planet' ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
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

              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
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
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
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

              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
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

        {/* サブ機能バー */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.15fr', gap: '5px', paddingBottom: '2px' }}>
          <TsumButton
            variant="dark"
            selected={activePresetId === 'random'}
            onClick={handleRandomizeStyle}
            style={{ padding: '5px 4px', borderRadius: '10px', fontSize: '11px' }}
          >
            🎲 おまかせ
          </TsumButton>

          <TsumButton
            variant="dark"
            selected={openDrawer === 'text'}
            onClick={() => toggleDrawer('text')}
            style={{ padding: '5px 4px', borderRadius: '10px', fontSize: '11px' }}
          >
            ✍️ 文字 {openDrawer === 'text' ? '▼' : ''}
          </TsumButton>

          <TsumButton
            variant="dark"
            selected={openDrawer === 'tweak'}
            onClick={() => toggleDrawer('tweak')}
            style={{ padding: '5px 4px', borderRadius: '10px', fontSize: '11px' }}
          >
            🎛️ こだわり調整 {openDrawer === 'tweak' ? '▼' : ''}
          </TsumButton>
        </div>

        {/* シャッター・保存バー（複数枚選択時は自動で10秒スライド動画ボタンに変化） */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.15fr', gap: '6px', paddingBottom: '2px' }}>
          <TsumButton
            variant="orange"
            onClick={handleDownloadImage}
            style={{ padding: '8px 6px', borderRadius: '16px', fontSize: '12px' }}
          >
            📸 写真に保存
          </TsumButton>

          <TsumButton
            variant="blue"
            disabled={isRecording}
            onClick={handleRecordVideo}
            style={{ padding: '8px 6px', borderRadius: '16px', fontSize: '11px' }}
          >
            {isRecording
              ? `🔴 録画中 ${recordProgress}%`
              : photoCount > 1
                ? `🎬 10秒動画(${photoCount}枚)`
                : '🎬 5秒動画'}
          </TsumButton>
        </div>
      </div>

      {/* 保存完了モーダル */}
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
              ダウンロード完了！
              <br />
              <span style={{ fontSize: '11px', color: '#aeaeb2' }}>
                （iPhoneの場合は画像を長押し →「写真に保存」でも保存できます）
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
    </div>
  );
}

export default App;