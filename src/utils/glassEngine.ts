import type { BaseStyle, TransitionStyleId } from '../types';

// ==========================================
// 1. 7セグメントLEDデジタル時計描画
// ==========================================

const SEVEN_SEG_MAP: Record<string, number[]> = {
  '0': [1, 1, 1, 1, 1, 1, 0],
  '1': [0, 1, 1, 0, 0, 0, 0],
  '2': [1, 1, 0, 1, 1, 0, 1],
  '3': [1, 1, 1, 1, 0, 0, 1],
  '4': [0, 1, 1, 0, 0, 1, 1],
  '5': [1, 0, 1, 1, 0, 1, 1],
  '6': [1, 0, 1, 1, 1, 1, 1],
  '7': [1, 1, 1, 0, 0, 0, 0],
  '8': [1, 1, 1, 1, 1, 1, 1],
  '9': [1, 1, 1, 1, 0, 1, 1],
  '-': [0, 0, 0, 0, 0, 0, 1],
};

function drawHorizontalSegment(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, thick: number) {
  const half = thick / 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + half, y - half);
  ctx.lineTo(x + len - half, y - half);
  ctx.lineTo(x + len, y);
  ctx.lineTo(x + len - half, y + half);
  ctx.lineTo(x + half, y + half);
  ctx.closePath();
  ctx.fill();
}

function drawVerticalSegment(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, thick: number) {
  const half = thick / 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + half, y + half);
  ctx.lineTo(x + half, y + len - half);
  ctx.lineTo(x, y + len);
  ctx.lineTo(x - half, y + len - half);
  ctx.lineTo(x - half, y + half);
  ctx.closePath();
  ctx.fill();
}

export function drawSevenSegmentText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  topY: number,
  digitHeight: number,
  palette: { main: string; glow: string; dim: string }
) {
  const digitW = digitHeight * 0.54;
  const thick = Math.max(2.5, digitHeight * 0.125);
  const gap = thick * 0.45;
  const halfH = digitHeight / 2;
  const spacing = digitW + thick * 1.35;
  const narrowSpacing = digitW * 0.48;

  const widths = Array.from(text).map((ch) => (ch === '.' || ch === ':' || ch === ' ' ? narrowSpacing : spacing));
  const totalW = widths.reduce((acc, w) => acc + w, 0);

  ctx.save();
  ctx.translate(centerX, topY);
  ctx.transform(1, 0, -0.14, 1, 0, 0);

  let cursorX = -totalW / 2;

  Array.from(text).forEach((ch, idx) => {
    const w = widths[idx];

    if (ch === ' ') {
      cursorX += w;
      return;
    }

    if (ch === '.') {
      ctx.fillStyle = palette.main;
      ctx.shadowColor = palette.glow;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(cursorX + w * 0.4, digitHeight - thick * 0.6, thick * 0.65, 0, Math.PI * 2);
      ctx.fill();
      cursorX += w;
      return;
    }

    if (ch === ':') {
      ctx.fillStyle = palette.main;
      ctx.shadowColor = palette.glow;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(cursorX + w * 0.45, digitHeight * 0.32, thick * 0.65, 0, Math.PI * 2);
      ctx.arc(cursorX + w * 0.45, digitHeight * 0.68, thick * 0.65, 0, Math.PI * 2);
      ctx.fill();
      cursorX += w;
      return;
    }

    if (ch === '/') {
      ctx.strokeStyle = palette.main;
      ctx.shadowColor = palette.glow;
      ctx.shadowBlur = 12;
      ctx.lineWidth = thick * 0.9;
      ctx.beginPath();
      ctx.moveTo(cursorX + digitW * 0.15, digitHeight - thick * 0.4);
      ctx.lineTo(cursorX + digitW * 0.85, thick * 0.4);
      ctx.stroke();
      cursorX += w;
      return;
    }

    const mask = SEVEN_SEG_MAP[ch];
    if (mask) {
      const segs: { active: boolean; draw: () => void }[] = [
        { active: mask[0] === 1, draw: () => drawHorizontalSegment(ctx, cursorX + gap, 0, digitW - gap * 2, thick) },
        { active: mask[1] === 1, draw: () => drawVerticalSegment(ctx, cursorX + digitW, gap, halfH - gap * 1.5, thick) },
        {
          active: mask[2] === 1,
          draw: () => drawVerticalSegment(ctx, cursorX + digitW, halfH + gap * 0.5, halfH - gap * 1.5, thick),
        },
        {
          active: mask[3] === 1,
          draw: () => drawHorizontalSegment(ctx, cursorX + gap, digitHeight, digitW - gap * 2, thick),
        },
        { active: mask[4] === 1, draw: () => drawVerticalSegment(ctx, cursorX, halfH + gap * 0.5, halfH - gap * 1.5, thick) },
        { active: mask[5] === 1, draw: () => drawVerticalSegment(ctx, cursorX, gap, halfH - gap * 1.5, thick) },
        { active: mask[6] === 1, draw: () => drawHorizontalSegment(ctx, cursorX + gap, halfH, digitW - gap * 2, thick) },
      ];

      ctx.shadowBlur = 0;
      ctx.fillStyle = palette.dim;
      segs.forEach((s) => {
        if (!s.active) s.draw();
      });

      ctx.fillStyle = palette.main;
      ctx.shadowColor = palette.glow;
      ctx.shadowBlur = 14;
      segs.forEach((s) => {
        if (s.active) s.draw();
      });
    }

    cursorX += w;
  });

  ctx.restore();
}

// ==========================================
// 2. サンプル画像・昼夜判定・色抽出・背景空間
// ==========================================

export function createDefaultSampleImage(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 800;
  c.height = 800;
  const ctx = c.getContext('2d')!;

  const sky = ctx.createLinearGradient(0, 0, 0, 480);
  sky.addColorStop(0, '#2563eb');
  sky.addColorStop(0.55, '#60a5fa');
  sky.addColorStop(1, '#bae6fd');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 800, 800);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.beginPath();
  ctx.arc(210, 220, 68, 0, Math.PI * 2);
  ctx.arc(275, 210, 84, 0, Math.PI * 2);
  ctx.arc(345, 225, 62, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#3b7a57';
  ctx.beginPath();
  ctx.moveTo(0, 470);
  ctx.quadraticCurveTo(240, 380, 460, 455);
  ctx.quadraticCurveTo(640, 405, 800, 450);
  ctx.lineTo(800, 530);
  ctx.lineTo(0, 530);
  ctx.closePath();
  ctx.fill();

  const sea = ctx.createLinearGradient(0, 470, 0, 800);
  sea.addColorStop(0, '#0284c7');
  sea.addColorStop(1, '#0369a1');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 470, 800, 330);

  for (let i = 0; i < 65; i++) {
    const lx = (i * 97) % 800;
    const ly = 480 + ((i * 53) % 260);
    const r = (i % 3) + 2;
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return c;
}

export function detectImageIsNight(source: HTMLImageElement | HTMLCanvasElement): boolean {
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = 48;
  sampleCanvas.height = 48;
  const ctx = sampleCanvas.getContext('2d');
  if (!ctx) return false;

  ctx.drawImage(source, 0, 0, 48, 48);
  const data = ctx.getImageData(0, 0, 48, 48).data;

  let totalLum = 0;
  let darkPixels = 0;
  const pixelCount = data.length / 4;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    totalLum += lum;
    if (lum < 75) {
      darkPixels++;
    }
  }

  const avgLum = totalLum / pixelCount;
  const darkRatio = darkPixels / pixelCount;

  return avgLum < 105 || (avgLum < 122 && darkRatio > 0.65);
}

export function extractColorsFromSource(source: HTMLImageElement | HTMLCanvasElement): string[] {
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = 48;
  sampleCanvas.height = 48;
  const ctx = sampleCanvas.getContext('2d');
  if (!ctx) return ['#ffffff', '#ffd166', '#a8dadc'];

  ctx.drawImage(source, 0, 0, 48, 48);
  const data = ctx.getImageData(0, 0, 48, 48).data;
  const candidates: { r: number; g: number; b: number; score: number }[] = [];

  for (let i = 0; i < data.length; i += 16) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max - min;
    const lum = (r + g + b) / 3;
    if (lum > 70) {
      candidates.push({ r, g, b, score: lum + sat * 1.4 });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const picked: string[] = [];
  for (const c of candidates) {
    const lr = Math.min(255, Math.round(c.r * 0.75 + 255 * 0.25));
    const lg = Math.min(255, Math.round(c.g * 0.75 + 255 * 0.25));
    const lb = Math.min(255, Math.round(c.b * 0.75 + 255 * 0.25));
    const hex = `rgb(${lr}, ${lg}, ${lb})`;
    if (!picked.includes(hex)) {
      picked.push(hex);
    }
    if (picked.length >= 6) break;
  }

  return picked.length > 0 ? picked : ['#fff3b0', '#ffffff', '#bde0fe'];
}

export function drawAmbientGlassBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  centerY: number,
  accentColors: string[],
  tiltX = 0,
  tiltY = 0
) {
  const bg = ctx.createRadialGradient(
    w / 2 - tiltX * 20,
    centerY - tiltY * 20,
    40,
    w / 2,
    centerY + 60,
    h * 0.85
  );
  bg.addColorStop(0, '#252a38');
  bg.addColorStop(0.55, '#151822');
  bg.addColorStop(1, '#0b0d13');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalAlpha = 0.24;
  const spots = [
    { x: w * 0.16 - tiltX * 14, y: h * 0.18 - tiltY * 14, r: 95 },
    { x: w * 0.84 - tiltX * 14, y: h * 0.22 - tiltY * 14, r: 105 },
    { x: w * 0.14 - tiltX * 14, y: h * 0.72 - tiltY * 14, r: 90 },
    { x: w * 0.86 - tiltX * 14, y: h * 0.76 - tiltY * 14, r: 100 },
  ];
  spots.forEach((sp, i) => {
    const col = accentColors[i % accentColors.length] || '#ffd166';
    const g = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, sp.r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

const blurBuffers: HTMLCanvasElement[] = [];
function getBlurBuffer(index: number, w: number, h: number): HTMLCanvasElement {
  if (!blurBuffers[index]) {
    blurBuffers[index] = document.createElement('canvas');
  }
  const c = blurBuffers[index];
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}

export function drawBlurredPhotoBackdrop(
  ctx: CanvasRenderingContext2D,
  bgSource: HTMLImageElement | HTMLCanvasElement,
  w: number,
  h: number,
  blurAmount: number,
  brightness: number,
  tiltX: number,
  tiltY: number
) {
  ctx.save();
  const margin = 36;
  const scale = Math.max((w + margin) / bgSource.width, (h + margin) / bgSource.height);
  const dw = bgSource.width * scale;
  const dh = bgSource.height * scale;
  const dx = (w - dw) / 2 - tiltX * 14;
  const dy = (h - dh) / 2 - tiltY * 14;

  if (blurAmount <= 0.5) {
    ctx.drawImage(bgSource, dx, dy, dw, dh);
  } else {
    const factor = Math.max(1, 1 + blurAmount * 0.72);
    const targetW = Math.max(18, Math.round(w / factor));
    const targetH = Math.max(22, Math.round(h / factor));

    let currentSource: HTMLImageElement | HTMLCanvasElement = bgSource;
    let curW = w;
    let curH = h;
    let bufIdx = 0;

    const baseBuf = getBlurBuffer(bufIdx++, w, h);
    const bCtx = baseBuf.getContext('2d')!;
    bCtx.imageSmoothingEnabled = true;
    bCtx.imageSmoothingQuality = 'high';
    bCtx.clearRect(0, 0, w, h);
    bCtx.drawImage(bgSource, dx, dy, dw, dh);
    currentSource = baseBuf;

    while (curW * 0.5 > targetW && bufIdx < 6) {
      curW = Math.max(targetW, Math.round(curW * 0.5));
      curH = Math.max(targetH, Math.round(curH * 0.5));
      const stepBuf = getBlurBuffer(bufIdx++, curW, curH);
      const sCtx = stepBuf.getContext('2d')!;
      sCtx.imageSmoothingEnabled = true;
      sCtx.imageSmoothingQuality = 'high';
      sCtx.clearRect(0, 0, curW, curH);
      sCtx.drawImage(currentSource, 0, 0, curW, curH);
      currentSource = stepBuf;
    }

    const finalBuf = getBlurBuffer(bufIdx, targetW, targetH);
    const fCtx = finalBuf.getContext('2d')!;
    fCtx.imageSmoothingEnabled = true;
    fCtx.imageSmoothingQuality = 'high';
    fCtx.clearRect(0, 0, targetW, targetH);
    fCtx.drawImage(currentSource, 0, 0, targetW, targetH);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(finalBuf, 0, 0, w, h);
  }

  if (brightness < 1) {
    ctx.fillStyle = `rgba(0, 0, 0, ${1 - brightness})`;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.restore();
}

// ピント送り（ラックフォーカス）用：手前のビー玉・ドーム自体を滑らかにボカして描画する
const foreBlurBuffers: HTMLCanvasElement[] = [];
function getForeBlurBuffer(index: number, w: number, h: number): HTMLCanvasElement {
  if (!foreBlurBuffers[index]) {
    foreBlurBuffers[index] = document.createElement('canvas');
  }
  const c = foreBlurBuffers[index];
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}

export function drawBlurredSourceInRect(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLCanvasElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  blurAmount: number
) {
  if (blurAmount <= 0.5) {
    ctx.drawImage(source, dx, dy, dw, dh);
    return;
  }

  const factor = Math.max(1, 1 + blurAmount * 0.78);
  const targetW = Math.max(12, Math.round(dw / factor));
  const targetH = Math.max(12, Math.round(dh / factor));

  let currentSource: HTMLImageElement | HTMLCanvasElement = source;
  let curW = Math.max(targetW, Math.round(dw * 0.5));
  let curH = Math.max(targetH, Math.round(dh * 0.5));
  let bufIdx = 0;

  const firstBuf = getForeBlurBuffer(bufIdx++, curW, curH);
  const fCtx0 = firstBuf.getContext('2d')!;
  fCtx0.imageSmoothingEnabled = true;
  fCtx0.imageSmoothingQuality = 'high';
  fCtx0.clearRect(0, 0, curW, curH);
  fCtx0.drawImage(source, 0, 0, curW, curH);
  currentSource = firstBuf;

  while (curW * 0.5 > targetW && bufIdx < 5) {
    curW = Math.max(targetW, Math.round(curW * 0.5));
    curH = Math.max(targetH, Math.round(curH * 0.5));
    const stepBuf = getForeBlurBuffer(bufIdx++, curW, curH);
    const sCtx = stepBuf.getContext('2d')!;
    sCtx.imageSmoothingEnabled = true;
    sCtx.imageSmoothingQuality = 'high';
    sCtx.clearRect(0, 0, curW, curH);
    sCtx.drawImage(currentSource, 0, 0, curW, curH);
    currentSource = stepBuf;
  }

  const finalBuf = getForeBlurBuffer(bufIdx, targetW, targetH);
  const finalCtx = finalBuf.getContext('2d')!;
  finalCtx.imageSmoothingEnabled = true;
  finalCtx.imageSmoothingQuality = 'high';
  finalCtx.clearRect(0, 0, targetW, targetH);
  finalCtx.drawImage(currentSource, 0, 0, targetW, targetH);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(finalBuf, dx, dy, dw, dh);
  ctx.restore();
}

// ==========================================
// 3. 実写光学ガラス球レンダリング（上下左右中身位置対応）
// ==========================================

export function renderWorldInsideSphere(
  mainSource: HTMLImageElement | HTMLCanvasElement,
  bgSource: HTMLImageElement | HTMLCanvasElement,
  size: number,
  invert: boolean,
  offsetY = 0.14,
  offsetX = 0
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = size;
  out.height = size;
  const ctx = out.getContext('2d')!;

  const extractPixels = (src: HTMLImageElement | HTMLCanvasElement) => {
    const sCanvas = document.createElement('canvas');
    sCanvas.width = size;
    sCanvas.height = size;
    const sCtx = sCanvas.getContext('2d')!;
    const minSide = Math.min(src.width, src.height);
    const sx = (src.width - minSide) / 2;
    const sy = (src.height - minSide) / 2;
    sCtx.drawImage(src, sx, sy, minSide, minSide, 0, 0, size, size);
    return sCtx.getImageData(0, 0, size, size).data;
  };

  const mainPixels = extractPixels(mainSource);
  const bgPixels = extractPixels(bgSource);
  const dstData = ctx.createImageData(size, size);
  const dPixels = dstData.data;

  const half = size / 2;
  for (let y = 0; y < size; y++) {
    const ny = (y - half) / half;
    for (let x = 0; x < size; x++) {
      const nx = (x - half) / half;
      const r2 = nx * nx + ny * ny;
      const idx = (y * size + x) * 4;

      if (r2 <= 1.0) {
        const r = Math.sqrt(r2);

        const distortedR = 0.38 * r + 0.62 * Math.pow(r, 2.75);
        const scale = r === 0 ? 0 : (distortedR / r) * 0.94;
        const dir = invert ? -1 : 1;

        const shiftedNx = nx - offsetX * dir;
        const shiftedNy = ny - offsetY * dir;

        const u = Math.min(size - 1, Math.max(0, Math.round((shiftedNx * scale * dir * 0.5 + 0.5) * (size - 1))));
        const v = Math.min(size - 1, Math.max(0, Math.round((shiftedNy * scale * dir * 0.5 + 0.5) * (size - 1))));
        const sIdx = (v * size + u) * 4;

        const edgeShift = Math.round(Math.pow(r, 2.5) * 4.5);
        const uRed = Math.min(size - 1, u + edgeShift);
        const uBlue = Math.max(0, u - edgeShift);
        const rIdx = (v * size + uRed) * 4;
        const bIdx = (v * size + uBlue) * 4;

        const naturalTone = (val: number) => Math.min(255, Math.max(0, (val - 125) * 1.05 + 127));
        let mr = naturalTone(mainPixels[rIdx]);
        let mg = naturalTone(mainPixels[sIdx + 1]);
        let mb = naturalTone(mainPixels[bIdx + 2]);

        if (r > 0.8) {
          const rimT = Math.min(1, (r - 0.8) / 0.2);
          const glassShadow = Math.sin(rimT * Math.PI) * 0.1;
          const bgRefractBlend = Math.pow(rimT, 1.55) * 0.82;

          const bgScale = (1.12 - rimT * 0.62) * -0.9;
          const bu = Math.min(size - 1, Math.max(0, Math.round((nx * bgScale * 0.5 + 0.5) * (size - 1))));
          const bv = Math.min(size - 1, Math.max(0, Math.round((ny * bgScale * 0.5 + 0.5) * (size - 1))));
          const bgIdx = (bv * size + bu) * 4;

          const tintR = Math.min(255, bgPixels[bgIdx] * 0.99 + 6);
          const tintG = Math.min(255, bgPixels[bgIdx + 1] * 1.02 + 8);
          const tintB = Math.min(255, bgPixels[bgIdx + 2] * 1.04 + 10);

          mr = (mr * (1 - bgRefractBlend) + tintR * bgRefractBlend) * (1 - glassShadow);
          mg = (mg * (1 - bgRefractBlend) + tintG * bgRefractBlend) * (1 - glassShadow);
          mb = (mb * (1 - bgRefractBlend) + tintB * bgRefractBlend) * (1 - glassShadow);
        }

        const edgeAlpha = r > 0.975 ? Math.max(0, 1 - (r - 0.975) / 0.025) : 1;

        dPixels[idx] = Math.round(mr);
        dPixels[idx + 1] = Math.round(mg);
        dPixels[idx + 2] = Math.round(mb);
        dPixels[idx + 3] = Math.round(255 * edgeAlpha);
      } else {
        dPixels[idx + 3] = 0;
      }
    }
  }

  ctx.putImageData(dstData, 0, 0);
  return out;
}

export function drawParallaxCrystalLayer(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  tiltX: number,
  tiltY: number,
  isSnowdome: boolean,
  focusSharpness = 1
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.99, 0, Math.PI * 2);
  ctx.clip();

  const lightX = cx - r * 0.16 + tiltX * 26;
  const lightY = cy - r * 0.2 + tiltY * 26;
  const innerShade = ctx.createRadialGradient(lightX, lightY, r * 0.45, cx, cy, r);
  innerShade.addColorStop(0, 'rgba(255, 255, 255, 0)');
  innerShade.addColorStop(0.82, 'rgba(12, 20, 32, 0.03)');
  innerShade.addColorStop(0.95, 'rgba(10, 18, 30, 0.12)');
  innerShade.addColorStop(1, 'rgba(255, 255, 255, 0.15)');
  ctx.fillStyle = innerShade;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  if (isSnowdome) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const thickBottom = ctx.createRadialGradient(cx, cy + r * 0.92, r * 0.08, cx, cy + r * 0.86, r * 0.62);
    thickBottom.addColorStop(0, 'rgba(235, 248, 255, 0.36)');
    thickBottom.addColorStop(0.6, 'rgba(190, 225, 245, 0.12)');
    thickBottom.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = thickBottom;
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.86, r * 0.65, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const specOx = tiltX * 26;
  const specOy = tiltY * 26;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.4 + 0.6 * focusSharpness;

  const skyReflect = ctx.createRadialGradient(
    cx - r * 0.38 + specOx,
    cy - r * 0.42 + specOy,
    4,
    cx - r * 0.32 + specOx,
    cy - r * 0.36 + specOy,
    r * 0.44
  );
  skyReflect.addColorStop(0, 'rgba(255, 253, 245, 0.48)');
  skyReflect.addColorStop(0.35, 'rgba(255, 250, 240, 0.18)');
  skyReflect.addColorStop(0.75, 'rgba(230, 245, 255, 0.05)');
  skyReflect.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = skyReflect;
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.34 + specOx, cy - r * 0.38 + specOy, r * 0.42, r * 0.24, -0.68, 0, Math.PI * 2);
  ctx.fill();

  const sunSpot = ctx.createRadialGradient(
    cx - r * 0.44 + specOx * 1.1,
    cy - r * 0.46 + specOy * 1.1,
    1,
    cx - r * 0.44 + specOx * 1.1,
    cy - r * 0.46 + specOy * 1.1,
    r * 0.12
  );
  sunSpot.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
  sunSpot.addColorStop(0.45, 'rgba(255, 252, 240, 0.22)');
  sunSpot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = sunSpot;
  ctx.beginPath();
  ctx.arc(cx - r * 0.44 + specOx * 1.1, cy - r * 0.46 + specOy * 1.1, r * 0.12, 0, Math.PI * 2);
  ctx.fill();

  const cX = cx + r * 0.05 - tiltX * 26;
  const cY = cy + r * 0.78 - tiltY * 14;
  const innerCaustic = ctx.createRadialGradient(cX, cY, 4, cX, cY, r * 0.48);
  innerCaustic.addColorStop(0, 'rgba(255, 252, 232, 0.42)');
  innerCaustic.addColorStop(0.55, 'rgba(215, 240, 255, 0.14)');
  innerCaustic.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = innerCaustic;
  ctx.beginPath();
  ctx.ellipse(cX, cY, r * 0.45, r * 0.17, -0.05 + tiltX * 0.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

// ==========================================
// 4. プラネタリウム・スノードームの中から見上げる空間レンダリング
// ==========================================

export function renderInsideDomeWorld(
  source: HTMLImageElement | HTMLCanvasElement,
  w: number,
  h: number,
  offsetY = 0.14,
  offsetX = 0
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;

  const sCanvas = document.createElement('canvas');
  sCanvas.width = w;
  sCanvas.height = h;
  const sCtx = sCanvas.getContext('2d')!;
  const scale = Math.max(w / source.width, h / source.height);
  const dw = source.width * scale;
  const dh = source.height * scale;
  sCtx.drawImage(source, (w - dw) / 2, (h - dh) / 2, dw, dh);

  const srcPixels = sCtx.getImageData(0, 0, w, h).data;
  const dstData = ctx.createImageData(w, h);
  const dPixels = dstData.data;

  const cx = w * 0.5;
  const cy = h * 0.42;
  const maxR = Math.sqrt(cx * cx + (h - cy) * (h - cy));

  for (let y = 0; y < h; y++) {
    const dy = (y - cy) / maxR;
    for (let x = 0; x < w; x++) {
      const dx = (x - cx) / maxR;
      const r = Math.sqrt(dx * dx + dy * dy);
      const idx = (y * w + x) * 4;

      const domeCurve = 1.0 - 0.34 * r * r;
      const uNorm = 0.5 + (dx * domeCurve - offsetX * 0.45) * 0.88;
      const vNorm = 0.5 + (dy * domeCurve - offsetY * 0.45) * 0.88;

      const u = Math.min(w - 1, Math.max(0, Math.round(uNorm * (w - 1))));
      const v = Math.min(h - 1, Math.max(0, Math.round(vNorm * (h - 1))));
      const sIdx = (v * w + u) * 4;

      const shift = Math.round(Math.pow(r, 2.2) * 5.5);
      const rIdx = (v * w + Math.min(w - 1, u + shift)) * 4;
      const bIdx = (v * w + Math.max(0, u - shift)) * 4;

      let cr = srcPixels[rIdx];
      let cg = srcPixels[sIdx + 1];
      let cb = srcPixels[bIdx + 2];

      if (r > 0.52) {
        const edgeT = Math.min(1, (r - 0.52) / 0.48);
        const domeWallTint = Math.pow(edgeT, 1.8) * 0.52;
        cr = cr * (1 - domeWallTint) + 18 * domeWallTint;
        cg = cg * (1 - domeWallTint) + 32 * domeWallTint;
        cb = cb * (1 - domeWallTint) + 64 * domeWallTint;
      }

      dPixels[idx] = Math.round(cr);
      dPixels[idx + 1] = Math.round(cg);
      dPixels[idx + 2] = Math.round(cb);
      dPixels[idx + 3] = 255;
    }
  }

  ctx.putImageData(dstData, 0, 0);
  return out;
}

export function drawPlanetariumDomeOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tiltX: number,
  tiltY: number
) {
  const cx = w * 0.5 + tiltX * 26;
  const cy = h * 0.36 + tiltY * 26;

  ctx.save();

  ctx.globalCompositeOperation = 'screen';
  const zenithGlow = ctx.createRadialGradient(cx, cy * 0.65, 10, cx, cy * 0.85, w * 0.78);
  zenithGlow.addColorStop(0, 'rgba(215, 238, 255, 0.28)');
  zenithGlow.addColorStop(0.45, 'rgba(150, 200, 255, 0.10)');
  zenithGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = zenithGlow;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(200, 232, 255, 0.13)';
  ctx.lineWidth = 1.2;

  [w * 0.32, w * 0.54, w * 0.76, w * 0.98].forEach((radius) => {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  });

  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6 + tiltX * 0.08;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * 28, cy + Math.sin(angle) * 28);
    ctx.lineTo(cx + Math.cos(angle) * w * 1.1, cy + Math.sin(angle) * w * 1.1);
    ctx.stroke();
  }

  const prismArc = ctx.createLinearGradient(0, h * 0.08, w, h * 0.42);
  prismArc.addColorStop(0, 'rgba(120, 210, 255, 0)');
  prismArc.addColorStop(0.35, 'rgba(140, 220, 255, 0.16)');
  prismArc.addColorStop(0.65, 'rgba(255, 195, 235, 0.14)');
  prismArc.addColorStop(1, 'rgba(120, 210, 255, 0)');
  ctx.fillStyle = prismArc;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 20, w * 0.62, h * 0.24, -0.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalCompositeOperation = 'source-over';
  const domeRim = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.38, w * 0.5, h * 0.45, h * 0.68);
  domeRim.addColorStop(0, 'rgba(0, 0, 0, 0)');
  domeRim.addColorStop(0.76, 'rgba(10, 18, 35, 0.18)');
  domeRim.addColorStop(0.94, 'rgba(140, 195, 255, 0.22)');
  domeRim.addColorStop(1, 'rgba(6, 10, 20, 0.72)');
  ctx.fillStyle = domeRim;
  ctx.fillRect(0, 0, w, h);

  ctx.restore();
}

// ==========================================
// 5. 実写質感スノードーム台座
// ==========================================

export function createRealisticBaseCanvas(
  style: BaseStyle,
  ambientColor = 'rgb(255, 235, 195)'
): HTMLCanvasElement {
  const w = 400;
  const h = 138;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const cx = w / 2;

  const makeMaterialGrad = (leftX: number, rightX: number) => {
    const g = ctx.createLinearGradient(leftX, 0, rightX, 0);
    if (style === 'wood') {
      g.addColorStop(0, '#140904');
      g.addColorStop(0.18, '#452211');
      g.addColorStop(0.35, '#733e22');
      g.addColorStop(0.43, '#8c4f2d');
      g.addColorStop(0.58, '#522b16');
      g.addColorStop(0.82, '#291308');
      g.addColorStop(1, '#100703');
    } else if (style === 'brass') {
      g.addColorStop(0, '#261b07');
      g.addColorStop(0.16, '#8f6b2c');
      g.addColorStop(0.32, '#dfc177');
      g.addColorStop(0.41, '#f2dfa3');
      g.addColorStop(0.54, '#a67d35');
      g.addColorStop(0.78, '#634719');
      g.addColorStop(0.9, '#b89246');
      g.addColorStop(1, '#1f1405');
    } else {
      g.addColorStop(0, 'rgba(110, 135, 160, 0.45)');
      g.addColorStop(0.28, 'rgba(215, 232, 248, 0.68)');
      g.addColorStop(0.42, 'rgba(245, 250, 255, 0.8)');
      g.addColorStop(0.7, 'rgba(155, 185, 210, 0.5)');
      g.addColorStop(1, 'rgba(95, 120, 145, 0.38)');
    }
    return g;
  };

  ctx.save();
  ctx.fillStyle = makeMaterialGrad(cx - 188, cx + 188);
  ctx.beginPath();
  ctx.moveTo(cx - 172, 92);
  ctx.lineTo(cx + 172, 92);
  ctx.lineTo(cx + 188, 112);
  ctx.quadraticCurveTo(cx, 132, cx - 188, 112);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - 144, 18);
  ctx.lineTo(cx + 144, 18);
  ctx.bezierCurveTo(cx + 148, 52, cx + 166, 74, cx + 174, 93);
  ctx.quadraticCurveTo(cx, 110, cx - 174, 93);
  ctx.bezierCurveTo(cx - 166, 74, cx - 148, 52, cx - 144, 18);
  ctx.closePath();
  ctx.clip();

  ctx.fillStyle = makeMaterialGrad(cx - 174, cx + 174);
  ctx.fillRect(0, 18, w, 95);

  if (style === 'wood') {
    for (let i = 0; i < 42; i++) {
      const y = 19 + i * 2.2;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(12, 4, 0, 0.26)' : 'rgba(245, 175, 110, 0.08)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(
        w * 0.33,
        y + Math.sin(i * 0.65) * 5.5,
        w * 0.66,
        y - Math.cos(i * 0.55) * 4.5,
        w,
        y + Math.sin(i * 0.3) * 2
      );
      ctx.stroke();
    }
  } else if (style === 'brass') {
    for (let y = 18; y < 110; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, y, w, 1);
    }
  }

  const neckShadow = ctx.createLinearGradient(0, 18, 0, 44);
  neckShadow.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  neckShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = neckShadow;
  ctx.fillRect(0, 18, w, 26);

  const footCrease = ctx.createLinearGradient(0, 82, 0, 102);
  footCrease.addColorStop(0, 'rgba(0, 0, 0, 0)');
  footCrease.addColorStop(1, 'rgba(0, 0, 0, 0.62)');
  ctx.fillStyle = footCrease;
  ctx.fillRect(0, 82, w, 20);

  ctx.restore();

  ctx.save();
  ctx.fillStyle = makeMaterialGrad(cx - 152, cx + 152);
  ctx.beginPath();
  ctx.ellipse(cx, 18, 150, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  const topSurface = ctx.createRadialGradient(cx, 15, 25, cx, 15, 146);
  topSurface.addColorStop(0, 'rgba(0, 0, 0, 0.94)');
  topSurface.addColorStop(0.75, 'rgba(8, 6, 4, 0.78)');
  topSurface.addColorStop(1, 'rgba(255, 255, 255, 0.22)');
  ctx.fillStyle = topSurface;
  ctx.beginPath();
  ctx.ellipse(cx, 15, 144, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalCompositeOperation = 'screen';
  const envBounce = ctx.createRadialGradient(cx, 23, 4, cx, 24, 92);
  envBounce.addColorStop(0, ambientColor);
  envBounce.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.globalAlpha = 0.42;
  ctx.fillStyle = envBounce;
  ctx.beginPath();
  ctx.ellipse(cx, 23, 88, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const imgData = ctx.getImageData(0, 0, w, h);
  const px = imgData.data;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] > 0) {
      const grain = (Math.random() - 0.5) * 16;
      px[i] = Math.min(255, Math.max(0, px[i] + grain));
      px[i + 1] = Math.min(255, Math.max(0, px[i + 1] + grain));
      px[i + 2] = Math.min(255, Math.max(0, px[i + 2] + grain));
    }
  }
  ctx.putImageData(imgData, 0, 0);

  return c;
}

export function drawEngravedPlate(ctx: CanvasRenderingContext2D, cx: number, topY: number, text: string) {
  const trimmed = text.trim();
  const pw = 212;
  const ph = 36;
  const px = cx - pw / 2;

  ctx.save();

  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.beginPath();
  ctx.roundRect(px, topY + 2, pw, ph, 4);
  ctx.fill();

  const metal = ctx.createLinearGradient(px, topY, px + pw, topY);
  metal.addColorStop(0, 'rgba(65, 50, 26, 0.88)');
  metal.addColorStop(0.35, 'rgba(185, 152, 92, 0.92)');
  metal.addColorStop(0.5, 'rgba(218, 188, 126, 0.95)');
  metal.addColorStop(0.75, 'rgba(155, 124, 70, 0.9)');
  metal.addColorStop(1, 'rgba(55, 42, 20, 0.88)');
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.roundRect(px, topY, pw, ph, 4);
  ctx.fill();

  ctx.fillStyle = 'rgba(16, 13, 10, 0.82)';
  ctx.beginPath();
  ctx.roundRect(px + 2, topY + 2, pw - 4, ph - 4, 2.5);
  ctx.fill();

  ctx.textAlign = 'center';
  if (trimmed.length > 0) {
    ctx.fillStyle = '#f2deb3';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 3;
    ctx.font = '600 15px "DotGothic16", "Share Tech Mono", sans-serif';
    ctx.fillText(trimmed, cx, topY + 23, pw - 16);
  } else {
    ctx.fillStyle = 'rgba(242, 222, 179, 0.38)';
    ctx.font = '400 11px "DotGothic16", sans-serif';
    ctx.fillText('タップして文字を入力', cx, topY + 22);
  }

  ctx.restore();
}

export function drawPinchingFingers(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();

  const leftGrad = ctx.createLinearGradient(cx - r * 1.15, cy + r * 1.25, cx - r * 0.45, cy + r * 0.65);
  leftGrad.addColorStop(0, '#140e0c');
  leftGrad.addColorStop(0.65, '#33241f');
  leftGrad.addColorStop(1, '#5c4239');

  ctx.fillStyle = leftGrad;
  ctx.beginPath();
  ctx.moveTo(cx - r * 1.25, cy + r * 1.45);
  ctx.quadraticCurveTo(cx - r * 0.92, cy + r * 0.82, cx - r * 0.54, cy + r * 0.72);
  ctx.quadraticCurveTo(cx - r * 0.44, cy + r * 0.74, cx - r * 0.48, cy + r * 0.88);
  ctx.quadraticCurveTo(cx - r * 0.68, cy + r * 1.18, cx - r * 0.85, cy + r * 1.45);
  ctx.closePath();
  ctx.fill();

  const rightGrad = ctx.createLinearGradient(cx + r * 1.15, cy + r * 1.25, cx + r * 0.45, cy + r * 0.65);
  rightGrad.addColorStop(0, '#140e0c');
  rightGrad.addColorStop(0.65, '#33241f');
  rightGrad.addColorStop(1, '#5c4239');

  ctx.fillStyle = rightGrad;
  ctx.beginPath();
  ctx.moveTo(cx + r * 1.25, cy + r * 1.45);
  ctx.quadraticCurveTo(cx + r * 0.92, cy + r * 0.82, cx + r * 0.54, cy + r * 0.72);
  ctx.quadraticCurveTo(cx + r * 0.44, cy + r * 0.74, cx + r * 0.48, cy + r * 0.88);
  ctx.quadraticCurveTo(cx + r * 0.68, cy + r * 1.18, cx + r * 0.85, cy + r * 1.45);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

export function renderTinyPlanet(source: HTMLImageElement | HTMLCanvasElement, size: number): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = size;
  out.height = size;
  const ctx = out.getContext('2d')!;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = size;
  srcCanvas.height = size;
  const sCtx = srcCanvas.getContext('2d')!;
  sCtx.drawImage(source, 0, 0, size, size);

  const srcData = sCtx.getImageData(0, 0, size, size);
  const dstData = ctx.createImageData(size, size);
  const sPixels = srcData.data;
  const dPixels = dstData.data;

  const half = size / 2;
  for (let y = 0; y < size; y++) {
    const ny = (y - half) / half;
    for (let x = 0; x < size; x++) {
      const nx = (x - half) / half;
      const dist = Math.sqrt(nx * nx + ny * ny);
      const angle = Math.atan2(ny, nx);

      const uNorm = (angle + Math.PI) / (Math.PI * 2);
      const vNorm = Math.min(1, Math.pow(dist / 1.15, 0.85));

      const u = Math.min(size - 1, Math.max(0, Math.round(uNorm * (size - 1))));
      const v = Math.min(size - 1, Math.max(0, Math.round((1 - vNorm) * (size - 1))));

      const idx = (y * size + x) * 4;
      const sIdx = (v * size + u) * 4;

      dPixels[idx] = sPixels[sIdx];
      dPixels[idx + 1] = sPixels[sIdx + 1];
      dPixels[idx + 2] = sPixels[sIdx + 2];
      dPixels[idx + 3] = 255;
    }
  }

  ctx.putImageData(dstData, 0, 0);
  return out;
}

export function createGrainCanvas(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * 90;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 42;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// ==========================================
// 6. 目に優しいトランジション・平成デジカメHUD・ロゴ透かし
// ==========================================

export function drawTransitionOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  progress: number,
  style: TransitionStyleId
) {
  if (progress <= 0 || progress >= 1) return;

  ctx.save();

  if (style === 'flip') {
    // 2枚変化時の柔らかいガラス光彩（暗転・白飛びなし）
    const pulse = Math.sin(progress * Math.PI);
    ctx.globalCompositeOperation = 'screen';
    const prism = ctx.createRadialGradient(w / 2, h * 0.46, 10, w / 2, h * 0.46, w * 0.6);
    prism.addColorStop(0, `rgba(255, 255, 255, ${pulse * 0.42})`);
    prism.addColorStop(0.55, `rgba(160, 225, 255, ${pulse * 0.2})`);
    prism.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = prism;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.restore();
}

export function drawDigicamHud(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  focusX: number,
  focusY: number,
  isRecording: boolean
) {
  ctx.save();
  const hudGreen = 'rgba(110, 255, 160, 0.85)';
  const hudShadow = 'rgba(0, 255, 120, 0.5)';

  const bw = 112;
  const bh = 84;
  const corner = 18;
  const left = focusX - bw / 2;
  const right = focusX + bw / 2;
  const top = focusY - bh / 2;
  const bot = focusY + bh / 2;

  ctx.strokeStyle = hudGreen;
  ctx.shadowColor = hudShadow;
  ctx.shadowBlur = 6;
  ctx.lineWidth = 2.2;

  ctx.beginPath();
  ctx.moveTo(left, top + corner);
  ctx.lineTo(left, top);
  ctx.lineTo(left + corner, top);

  ctx.moveTo(right - corner, top);
  ctx.lineTo(right, top);
  ctx.lineTo(right, top + corner);

  ctx.moveTo(right, bot - corner);
  ctx.lineTo(right, bot);
  ctx.lineTo(right - corner, bot);

  ctx.moveTo(left + corner, bot);
  ctx.lineTo(left, bot);
  ctx.lineTo(left, bot - corner);
  ctx.stroke();

  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(focusX - 8, focusY);
  ctx.lineTo(focusX + 8, focusY);
  ctx.moveTo(focusX, focusY - 8);
  ctx.lineTo(focusX, focusY + 8);
  ctx.stroke();

  const blink = Math.floor(Date.now() / 450) % 2 === 0;
  ctx.fillStyle = isRecording ? 'rgba(255, 65, 65, 0.92)' : hudGreen;
  ctx.shadowColor = isRecording ? 'rgba(255, 50, 50, 0.7)' : hudShadow;
  if (!isRecording || blink) {
    ctx.beginPath();
    ctx.arc(36, 36, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.font = '700 15px "Share Tech Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
  ctx.shadowBlur = 4;
  ctx.fillText(isRecording ? 'REC  SP' : 'AF-S  FINE', 50, 41);

  const bx = w - 68;
  const by = 27;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(bx, by, 34, 16);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.fillRect(bx + 34, by + 4, 3, 8);
  ctx.fillStyle = hudGreen;
  ctx.fillRect(bx + 3, by + 3, 9, 10);
  ctx.fillRect(bx + 14, by + 3, 9, 10);

  ctx.font = '600 13px "Share Tech Mono", monospace';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillText('F2.8  1/125  ISO200', 26, h - 22);

  ctx.restore();
}

export function drawWatermark(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  const rightX = w - 22;
  const baseY = h - 22;

  ctx.textAlign = 'right';
  ctx.font = '700 12px "Orbitron", sans-serif';
  ctx.fillStyle = 'rgba(255, 252, 235, 0.62)';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = 4;
  ctx.fillText('GLASS CAM', rightX, baseY);

  const iconX = rightX - 96;
  const iconY = baseY - 4;
  ctx.strokeStyle = 'rgba(255, 252, 235, 0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(iconX, iconY, 5.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.beginPath();
  ctx.arc(iconX - 1.8, iconY - 1.8, 1.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}