import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  type LensMode,
  type ParticleMode,
  type FilterMode,
  type BaseStyle,
  type LedColorMode,
  type ActiveTab,
  type Particle,
  TABS,
  LENS_OPTIONS,
  PARTICLE_OPTIONS,
  FILTER_OPTIONS,
  BASE_OPTIONS,
  LED_COLORS,
} from './types';
import { TsumButton, SlideOptionGroup } from './components/TsumUI';
import { soundEngine } from './utils/soundEngine';
import {
  drawSevenSegmentText,
  createDefaultSampleImage,
  extractColorsFromSource,
  drawAmbientGlassBackdrop,
  renderWorldInsideSphere,
  drawParallaxCrystalLayer,
  createRealisticBaseCanvas,
  drawPinchingFingers,
  renderTinyPlanet,
  createGrainCanvas,
} from './utils/glassEngine';

function getTodayFormatted(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

export function App() {
  // 初期設定：ビー玉 / 粒子なし / クリア質感
  const [lensMode, setLensMode] = useState<LensMode>('marble');
  const [particleMode, setParticleMode] = useState<ParticleMode>('none');
  const [filterMode, setFilterMode] = useState<FilterMode>('clear');
  const [baseStyle, setBaseStyle] = useState<BaseStyle>('wood');
  const [marbleInvert, setMarbleInvert] = useState<boolean>(false);
  const [handHold, setHandHold] = useState<boolean>(false);

  // 背景設定：背景写真 / ピント 7px
  const [bgStyle, setBgStyle] = useState<'photo' | 'dark'>('photo');
  const [hasCustomBg, setHasCustomBg] = useState<boolean>(false);
  const [bgBlur, setBgBlur] = useState<number>(7);
  const [lightIntensity, setLightIntensity] = useState<number>(65);

  // 文字設定：その日の日付のみ表示 / LED時計
  const [dateText, setDateText] = useState<string>(() => getTodayFormatted());
  const [eventText, setEventText] = useState<string>('');
  const [ledColor, setLedColor] = useState<LedColorMode>('cream');
  const [showStamp, setShowStamp] = useState<boolean>(true);

  const [activeTab, setActiveTab] = useState<ActiveTab>('lens');
  const [shakeNotice, setShakeNotice] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [savedPreviewUrl, setSavedPreviewUrl] = useState<string | null>(null);

  // 初期設定は音なし
  const [soundOn, setSoundOn] = useState<boolean>(false);
  const [sensorActive, setSensorActive] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const albumInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);

  const sourceImageRef = useRef<HTMLImageElement | HTMLCanvasElement | null>(null);
  const customBgImageRef = useRef<HTMLImageElement | HTMLCanvasElement | null>(null);
  const hasCustomBgRef = useRef<boolean>(false);

  const sphereNormalRef = useRef<HTMLCanvasElement | null>(null);
  const sphereInvertRef = useRef<HTMLCanvasElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const planetRef = useRef<HTMLCanvasElement | null>(null);
  const grainRef = useRef<HTMLCanvasElement | null>(null);

  const extractedColorsRef = useRef<string[]>(['#fff3b0', '#fb923c', '#38bdf8']);
  const particlesRef = useRef<Particle[]>([]);
  const particleModeRef = useRef<ParticleMode>('none');

  const targetTiltRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const smoothTiltRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastShakeTimeRef = useRef<number>(0);

  useEffect(() => {
    particleModeRef.current = particleMode;
  }, [particleMode]);

  useEffect(() => {
    hasCustomBgRef.current = hasCustomBg;
  }, [hasCustomBg]);

  useEffect(() => {
    baseCanvasRef.current = createRealisticBaseCanvas(baseStyle);
  }, [baseStyle]);

  const toggleSound = () => {
    const next = !soundOn;
    soundEngine.enabled = next;
    setSoundOn(next);
    if (next) {
      soundEngine.playBeep(1100);
    }
  };

  const initParticles = useCallback((mode: ParticleMode, boost = false) => {
    if (mode === 'none') {
      particlesRef.current = [];
      return;
    }

    const palette =
      mode === 'photo'
        ? extractedColorsRef.current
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

  const rebuildSpheres = useCallback(
    (mainImg: HTMLImageElement | HTMLCanvasElement, bgImg: HTMLImageElement | HTMLCanvasElement) => {
      sphereNormalRef.current = renderWorldInsideSphere(mainImg, bgImg, 520, false);
      sphereInvertRef.current = renderWorldInsideSphere(mainImg, bgImg, 520, true);
    },
    []
  );

  const prepareImageCaches = useCallback(
    (img: HTMLImageElement | HTMLCanvasElement) => {
      sourceImageRef.current = img;
      const activeBg = hasCustomBgRef.current && customBgImageRef.current ? customBgImageRef.current : img;
      extractedColorsRef.current = extractColorsFromSource(img);
      rebuildSpheres(img, activeBg);
      planetRef.current = renderTinyPlanet(img, 520);
      initParticles(particleModeRef.current, true);
    },
    [initParticles, rebuildSpheres]
  );

  useEffect(() => {
    grainRef.current = createGrainCanvas(300);
    baseCanvasRef.current = createRealisticBaseCanvas('wood');

    const sample = createDefaultSampleImage();
    prepareImageCaches(sample);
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

    setShakeNotice(true);
    setTimeout(() => setShakeNotice(false), 1100);
  }, []);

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

  const handlePointerMoveOnCanvas = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    targetTiltRef.current = { x: nx, y: ny };
  };

  const handlePointerLeaveCanvas = () => {
    targetTiltRef.current = { x: 0, y: 0 };
  };

  const handleMainFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.lastModified) {
      const d = new Date(file.lastModified);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      setDateText(`${y}.${m}.${day}`);
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        prepareImageCaches(img);
        soundEngine.playGlassShake(0.9);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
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
        if (sourceImageRef.current) {
          rebuildSpheres(sourceImageRef.current, img);
        }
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
    if (sourceImageRef.current) {
      rebuildSpheres(sourceImageRef.current, sourceImageRef.current);
    }
  };

  // ==========================================
  // メインCanvasアニメーション＆3D視差描画ループ
  // ==========================================
  useEffect(() => {
    let animId: number;
    const W = 600;
    const H = 750;

    const drawBlurredPhotoBackdrop = (
      ctx: CanvasRenderingContext2D,
      bgSource: HTMLImageElement | HTMLCanvasElement,
      brightness: number,
      tiltX: number,
      tiltY: number
    ) => {
      ctx.save();
      const pad = bgBlur * 2.2 + 24;
      ctx.filter = `blur(${bgBlur}px) brightness(${brightness}) saturate(1.08)`;
      const scale = Math.max((W + pad * 2) / bgSource.width, (H + pad * 2) / bgSource.height);
      const dw = bgSource.width * scale;
      const dh = bgSource.height * scale;
      ctx.drawImage(bgSource, (W - dw) / 2 - tiltX * 16, (H - dh) / 2 - tiltY * 16, dw, dh);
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
      const src = sourceImageRef.current;
      if (!canvas || !src) {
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
      const cy = 275;
      const activeBg = hasCustomBg && customBgImageRef.current ? customBgImageRef.current : src;

      // --------------------------------------
      // A. モード別描画
      // --------------------------------------
      if (lensMode === 'snowdome') {
        if (bgStyle === 'photo') {
          drawBlurredPhotoBackdrop(ctx, activeBg, 0.78, tx, ty);
        } else {
          drawAmbientGlassBackdrop(ctx, W, H, cy, extractedColorsRef.current, tx, ty);
        }

        const r = 228;
        const baseY = cy + r - 30;

        ctx.save();
        ctx.filter = 'blur(12px)';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.beginPath();
        ctx.ellipse(cx, baseY + 98, 182, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (baseCanvasRef.current) {
          ctx.drawImage(baseCanvasRef.current, cx - 190, baseY - 6);
        }

        ctx.save();
        ctx.fillStyle = 'rgba(10, 10, 14, 0.75)';
        ctx.beginPath();
        ctx.roundRect(cx - 98, baseY + 26, 196, 38, 5);
        ctx.fill();

        ctx.fillStyle = '#f5dfb0';
        ctx.font = '600 13px "Share Tech Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(eventText || 'MEMORY', cx, baseY + 50);
        ctx.restore();

        const sphere = sphereNormalRef.current;
        if (sphere) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.clip();
          const pScale = 1.07;
          const dw = r * 2 * pScale;
          ctx.drawImage(sphere, cx - dw / 2 - tx * 14, cy - dw / 2 - ty * 14, dw, dw);
          ctx.restore();
        }

        drawParticles(ctx, tx, ty, { cx, cy, r: r - 2 });
        drawParallaxCrystalLayer(ctx, cx, cy, r, tx, ty, true);
      } else if (lensMode === 'marble') {
        const mCy = 308;
        const r = 236;

        if (bgStyle === 'photo') {
          drawBlurredPhotoBackdrop(ctx, activeBg, 0.96, tx, ty);
        } else {
          drawAmbientGlassBackdrop(ctx, W, H, mCy, extractedColorsRef.current, tx, ty);
        }

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const halo = ctx.createRadialGradient(cx, mCy, r * 0.88, cx, mCy, r * 1.18);
        halo.addColorStop(0, 'rgba(255, 250, 235, 0.24)');
        halo.addColorStop(0.55, 'rgba(255, 240, 210, 0.08)');
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(cx, mCy, r * 1.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (!handHold) {
          ctx.save();
          ctx.filter = 'blur(14px)';
          ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
          ctx.beginPath();
          ctx.ellipse(cx, mCy + r + 12, r * 0.7, 16, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalCompositeOperation = 'screen';
          const groundCaustic = ctx.createRadialGradient(
            cx + 12 - tx * 24,
            mCy + r + 12,
            2,
            cx + 12 - tx * 24,
            mCy + r + 12,
            r * 0.36
          );
          groundCaustic.addColorStop(0, 'rgba(255, 252, 235, 0.85)');
          groundCaustic.addColorStop(0.5, 'rgba(210, 240, 255, 0.32)');
          groundCaustic.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = groundCaustic;
          ctx.beginPath();
          ctx.ellipse(cx + 12 - tx * 24, mCy + r + 12, r * 0.34, 10, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        const sphere = marbleInvert ? sphereInvertRef.current : sphereNormalRef.current;
        if (sphere) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, mCy, r, 0, Math.PI * 2);
          ctx.clip();
          const pScale = 1.07;
          const dw = r * 2 * pScale;
          ctx.drawImage(sphere, cx - dw / 2 - tx * 15, mCy - dw / 2 - ty * 15, dw, dw);
          ctx.restore();
        }

        drawParticles(ctx, tx, ty, { cx, cy: mCy, r: r - 2 });
        drawParallaxCrystalLayer(ctx, cx, mCy, r, tx, ty, false);

        if (handHold) {
          drawPinchingFingers(ctx, cx, mCy, r);
        }

        const bottomFade = ctx.createLinearGradient(0, H - 180, 0, H);
        bottomFade.addColorStop(0, 'rgba(0, 0, 0, 0)');
        bottomFade.addColorStop(1, 'rgba(8, 10, 16, 0.52)');
        ctx.fillStyle = bottomFade;
        ctx.fillRect(0, H - 180, W, 180);
      } else if (lensMode === 'inside') {
        ctx.save();
        const scale = Math.max((W + 90) / src.width, (H + 90) / src.height);
        const dw = src.width * scale;
        const dh = src.height * scale;
        ctx.drawImage(src, (W - dw) / 2 - tx * 18, (H - dh) / 2 - ty * 18, dw, dh);

        const innerGlass = ctx.createRadialGradient(
          cx + tx * 30,
          H * 0.45 + ty * 30,
          W * 0.32,
          cx,
          H * 0.45,
          H * 0.65
        );
        innerGlass.addColorStop(0, 'rgba(255,255,255,0)');
        innerGlass.addColorStop(0.72, 'rgba(180,220,255,0.08)');
        innerGlass.addColorStop(0.92, 'rgba(255,255,255,0.28)');
        innerGlass.addColorStop(1, 'rgba(10,20,40,0.65)');
        ctx.fillStyle = innerGlass;
        ctx.fillRect(0, 0, W, H);

        ctx.filter = 'blur(5px)';
        ctx.strokeStyle = 'rgba(255,255,255,0.32)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(cx + tx * 24, H * 0.62 + ty * 24, W * 0.68, Math.PI * 1.18, Math.PI * 1.82);
        ctx.stroke();
        ctx.restore();

        drawParticles(ctx, tx, ty);
      } else if (lensMode === 'planet') {
        const planet = planetRef.current;
        if (planet) {
          ctx.save();
          ctx.translate(W / 2, 20 + W / 2);
          ctx.rotate(tx * 0.18);
          ctx.drawImage(planet, -W / 2, -W / 2, W, W);
          ctx.restore();

          const topFill = ctx.createLinearGradient(0, 0, 0, 90);
          topFill.addColorStop(0, '#0b1021');
          topFill.addColorStop(1, 'rgba(11,16,33,0)');
          ctx.fillStyle = topFill;
          ctx.fillRect(0, 0, W, 90);

          const botFill = ctx.createLinearGradient(0, W - 40, 0, H);
          botFill.addColorStop(0, 'rgba(11,16,33,0)');
          botFill.addColorStop(0.35, '#0b1021');
          botFill.addColorStop(1, '#070a14');
          ctx.fillStyle = botFill;
          ctx.fillRect(0, W - 40, W, H - (W - 40));
        }

        drawParticles(ctx, tx, ty);
        const vig = ctx.createRadialGradient(cx, 320, 160, cx, 320, 380);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(0,0,0,0.58)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);
      }

      // --------------------------------------
      // B. 光・質感フィルター
      // --------------------------------------
      const intensity = lightIntensity / 100;

      if (filterMode === 'utsurun') {
        ctx.save();
        ctx.fillStyle = `rgba(16, 52, 34, ${0.14 * intensity})`;
        ctx.fillRect(0, 0, W, H);

        ctx.globalCompositeOperation = 'screen';
        const flash = ctx.createRadialGradient(cx, cy * 0.95, 20, cx, cy * 0.95, W * 0.72);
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
        const ccdGlow = ctx.createRadialGradient(cx, cy, 40, cx, cy, W * 0.65);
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
      }

      // --------------------------------------
      // C. 7セグメントLED数字 ＆ イベント名刻印
      // --------------------------------------
      if (showStamp) {
        const ledPalette = LED_COLORS[ledColor];
        const hasEvent = eventText.trim().length > 0;
        drawSevenSegmentText(ctx, dateText, cx, hasEvent ? H - 108 : H - 82, 32, ledPalette);

        if (hasEvent) {
          ctx.save();
          ctx.textAlign = 'center';
          ctx.fillStyle = ledPalette.main;
          ctx.shadowColor = ledPalette.glow;
          ctx.shadowBlur = 12;
          ctx.font = '400 23px "DotGothic16", "Share Tech Mono", sans-serif';
          ctx.fillText(eventText, cx, H - 36);
          ctx.restore();
        }
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [
    lensMode,
    particleMode,
    filterMode,
    baseStyle,
    marbleInvert,
    handHold,
    bgStyle,
    hasCustomBg,
    bgBlur,
    lightIntensity,
    dateText,
    eventText,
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

  const handleRecordVideo = () => {
    const canvas = canvasRef.current;
    if (!canvas || isRecording) return;

    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      alert('お使いのブラウザは動画録画に対応していません。「写真に保存」をご利用ください。');
      return;
    }

    setIsRecording(true);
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

    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const a = document.createElement('a');
      a.href = url;
      a.download = `glass-cam-movie-${Date.now()}.${ext}`;
      a.click();
      setIsRecording(false);
    };

    recorder.start();
    setTimeout(() => {
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    }, 5000);
  };

  return (
    <div
      style={{
        maxWidth: '410px',
        margin: '0 auto',
        minHeight: '100vh',
        backgroundColor: '#1c1c1e',
        color: '#f5f5f7',
        fontFamily: '"DotGothic16", sans-serif',
        padding: '12px 16px 28px',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      {/* 1. 上部ヘッダー（ロゴ ＋ 撮影・写真選択） */}
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
        <span
          style={{
            fontFamily: '"Orbitron", sans-serif',
            fontWeight: 800,
            fontSize: '16px',
            letterSpacing: '0.04em',
            color: '#FFFCE6',
            textShadow: '0 0 8px rgba(255, 240, 160, 0.6)',
          }}
        >
          GLASS CAM
        </span>

        <div style={{ display: 'flex', gap: '8px', paddingBottom: '3px' }}>
          <TsumButton
            variant="orange"
            onClick={() => cameraInputRef.current?.click()}
            style={{ padding: '6px 12px', fontSize: '12px', borderRadius: '18px' }}
          >
            📸 撮影
          </TsumButton>

          <TsumButton
            variant="dark"
            onClick={() => albumInputRef.current?.click()}
            style={{ padding: '6px 12px', fontSize: '12px', borderRadius: '18px' }}
          >
            🖼️ 写真選択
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

      {/* 2. 中央メインプレビュー（枠内の被せUIをすべて撤去し、完成写真そのままを表示） */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          borderRadius: '14px',
          overflow: 'hidden',
          border: '2px solid #3a3a3c',
          boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
        }}
      >
        <canvas
          ref={canvasRef}
          width={600}
          height={750}
          onClick={() => triggerShakeEffect(1.0)}
          onPointerMove={handlePointerMoveOnCanvas}
          onPointerLeave={handlePointerLeaveCanvas}
          style={{ width: '100%', height: 'auto', display: 'block', cursor: 'pointer' }}
        />
      </div>

      {/* 2.5 プレビュー枠の外のモーション・音・ガイドバー */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '6px',
          padding: '0 2px',
        }}
      >
        <div style={{ display: 'flex', gap: '6px', paddingBottom: '2px' }}>
          <TsumButton
            variant={sensorActive ? 'dark' : 'orange'}
            onClick={handleEnableSensors}
            style={{ padding: '5px 10px', fontSize: '11px', borderRadius: '12px' }}
          >
            {sensorActive ? '📳 傾き・振動連動中' : '📳 振って動かすON'}
          </TsumButton>

          <TsumButton
            variant="dark"
            selected={soundOn}
            onClick={toggleSound}
            style={{ padding: '5px 9px', fontSize: '11px', borderRadius: '12px' }}
          >
            {soundOn ? '🔊 音ON' : '🔇 消音'}
          </TsumButton>
        </div>

        <span style={{ fontSize: '11px', color: shakeNotice ? '#FF9F1C' : '#8e8e93' }}>
          {isRecording
            ? '🔴 5秒録画中...'
            : shakeNotice
              ? '✨ シャラシャラ…！'
              : '👋 振る / タップで舞う'}
        </span>
      </div>

      {/* 3. 下部コントロール */}
      <div
        style={{
          backgroundColor: '#262629',
          borderRadius: '16px',
          padding: '10px',
          border: '1.5px solid #3f3f46',
          boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.35)',
        }}
      >
        <div style={{ marginBottom: '10px' }}>
          <SlideOptionGroup items={TABS} value={activeTab} onChange={setActiveTab} columns={4} compact />
        </div>

        {/* タブ①：レンズ4モード */}
        {activeTab === 'lens' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <SlideOptionGroup items={LENS_OPTIONS} value={lensMode} onChange={setLensMode} columns={4} />

            {(lensMode === 'snowdome' || lensMode === 'marble') && (
              <div
                style={{
                  backgroundColor: '#1c1c1e',
                  padding: '8px 10px',
                  borderRadius: '10px',
                  border: '1px solid #3a3a3c',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                  <span style={{ fontSize: '11px', color: '#aeaeb2' }}>
                    周り背景：{bgStyle === 'dark' ? 'ダークモード' : hasCustomBg ? '別写真ボケ' : '写真ボケ'}
                  </span>
                  <div style={{ display: 'flex', gap: '5px', paddingBottom: '2px' }}>
                    <TsumButton
                      variant="dark"
                      selected={bgStyle === 'dark'}
                      onClick={() => setBgStyle(bgStyle === 'photo' ? 'dark' : 'photo')}
                      style={{ padding: '4px 7px', fontSize: '10px', borderRadius: '9px' }}
                    >
                      {bgStyle === 'photo' ? '🌑 ダークモードへ' : '☀️ 写真ボケへ'}
                    </TsumButton>

                    {hasCustomBg && (
                      <TsumButton
                        variant="dark"
                        onClick={handleResetBg}
                        style={{ padding: '4px 7px', fontSize: '10px', borderRadius: '9px' }}
                      >
                        元に戻す
                      </TsumButton>
                    )}

                    <TsumButton
                      variant="orange"
                      onClick={() => bgInputRef.current?.click()}
                      style={{ padding: '4px 8px', fontSize: '10px', borderRadius: '9px' }}
                    >
                      🏞️ 背景写真
                    </TsumButton>
                  </div>
                </div>

                {bgStyle === 'photo' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '11px', color: '#aeaeb2', whiteSpace: 'nowrap' }}>
                      ピント: {bgBlur}px
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={36}
                      value={bgBlur}
                      onChange={(e) => setBgBlur(Number(e.target.value))}
                      style={{ flex: 1, accentColor: '#FF9F1C', cursor: 'pointer' }}
                    />
                  </div>
                )}
              </div>
            )}

            {lensMode === 'marble' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', paddingBottom: '3px' }}>
                <TsumButton
                  variant="dark"
                  selected={marbleInvert}
                  onClick={() => setMarbleInvert(!marbleInvert)}
                  style={{ padding: '7px 4px', fontSize: '11px', borderRadius: '10px' }}
                >
                  🔄 上下反転：{marbleInvert ? 'ON' : 'OFF'}
                </TsumButton>

                <TsumButton
                  variant="dark"
                  selected={handHold}
                  onClick={() => setHandHold(!handHold)}
                  style={{ padding: '7px 4px', fontSize: '11px', borderRadius: '10px' }}
                >
                  🤏 指でかざす：{handHold ? 'ON' : 'OFF'}
                </TsumButton>
              </div>
            )}
          </div>
        )}

        {/* タブ②：粒子4モード */}
        {activeTab === 'particle' && (
          <SlideOptionGroup items={PARTICLE_OPTIONS} value={particleMode} onChange={setParticleMode} columns={4} />
        )}

        {/* タブ③：光・質感 */}
        {activeTab === 'filter' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <SlideOptionGroup items={FILTER_OPTIONS} value={filterMode} onChange={setFilterMode} columns={5} />

            {filterMode !== 'clear' && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  backgroundColor: '#1c1c1e',
                  padding: '6px 10px',
                  borderRadius: '10px',
                }}
              >
                <span style={{ fontSize: '11px', color: '#aeaeb2', whiteSpace: 'nowrap' }}>
                  光の加減: {lightIntensity}%
                </span>
                <input
                  type="range"
                  min={15}
                  max={100}
                  value={lightIntensity}
                  onChange={(e) => setLightIntensity(Number(e.target.value))}
                  style={{ flex: 1, accentColor: '#FF9F1C', cursor: 'pointer' }}
                />
              </div>
            )}

            {lensMode === 'snowdome' && (
              <SlideOptionGroup items={BASE_OPTIONS} value={baseStyle} onChange={setBaseStyle} columns={3} compact />
            )}
          </div>
        )}

        {/* タブ④：文字 */}
        {activeTab === 'text' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <input
                type="text"
                value={dateText}
                onChange={(e) => setDateText(e.target.value)}
                placeholder="2026.12.05 または 05:03"
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: '8px 10px',
                  borderRadius: '10px',
                  border: '1px solid #48484a',
                  backgroundColor: '#1c1c1e',
                  color: LED_COLORS[ledColor].main,
                  fontSize: '16px',
                  fontFamily: '"Share Tech Mono", monospace',
                }}
              />
              <TsumButton
                selected={showStamp}
                onClick={() => setShowStamp(!showStamp)}
                style={{ padding: '8px 12px', fontSize: '12px', borderRadius: '10px' }}
              >
                {showStamp ? '表示中' : '非表示'}
              </TsumButton>
            </div>

            <input
              type="text"
              value={eventText}
              onChange={(e) => setEventText(e.target.value)}
              placeholder="イベント名・場所（空欄なら日付のみ表示）"
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: '10px',
                border: '1px solid #48484a',
                backgroundColor: '#1c1c1e',
                color: LED_COLORS[ledColor].main,
                fontSize: '16px',
                fontFamily: '"DotGothic16", sans-serif',
                boxSizing: 'border-box',
              }}
            />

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
      </div>

      {/* 4. 保存ボタン */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '10px', paddingBottom: '4px' }}>
        <TsumButton
          variant="orange"
          onClick={handleDownloadImage}
          style={{ padding: '13px 10px', borderRadius: '24px', fontSize: '14px' }}
        >
          📸 写真に保存
        </TsumButton>

        <TsumButton
          variant="blue"
          disabled={isRecording}
          onClick={handleRecordVideo}
          style={{ padding: '13px 10px', borderRadius: '24px', fontSize: '13px' }}
        >
          {isRecording ? '🔴 録画中...' : '🎬 5秒動画保存'}
        </TsumButton>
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