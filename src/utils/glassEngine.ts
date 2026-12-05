import type { BaseStyle } from '../types';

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
// 2. サンプル画像・色抽出・背景空間
// ==========================================

export function createDefaultSampleImage(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 800;
  c.height = 800;
  const ctx = c.getContext('2d')!;

  const sky = ctx.createLinearGradient(0, 0, 0, 520);
  sky.addColorStop(0, '#1e3a8a');
  sky.addColorStop(0.45, '#6d4c7d');
  sky.addColorStop(0.78, '#e07a5f');
  sky.addColorStop(1, '#fbbf24');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 800, 800);

  ctx.fillStyle = '#2d264b';
  ctx.beginPath();
  ctx.moveTo(0, 490);
  ctx.quadraticCurveTo(220, 390, 440, 475);
  ctx.quadraticCurveTo(630, 405, 800, 465);
  ctx.lineTo(800, 560);
  ctx.lineTo(0, 560);
  ctx.closePath();
  ctx.fill();

  const sea = ctx.createLinearGradient(0, 490, 0, 800);
  sea.addColorStop(0, '#6b3e62');
  sea.addColorStop(1, '#1e2438');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 490, 800, 310);

  const lights = ['#fef08a', '#fb923c', '#38bdf8', '#f472b6', '#ffffff'];
  for (let i = 0; i < 90; i++) {
    const lx = (i * 97) % 800;
    const ly = 480 + ((i * 53) % 240);
    const r = (i % 4) + 2;
    ctx.fillStyle = lights[i % lights.length];
    ctx.globalAlpha = 0.82;
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return c;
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

// iOS Safari でも確実にガウスぼかし風の光学ボケを作る段階ダウンサンプリング描画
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
  // 画角（ズーム率）は固定したまま、傾き視差分の余裕だけ確保する
  const margin = 36;
  const scale = Math.max((w + margin) / bgSource.width, (h + margin) / bgSource.height);
  const dw = bgSource.width * scale;
  const dh = bgSource.height * scale;
  const dx = (w - dw) / 2 - tiltX * 14;
  const dy = (h - dh) / 2 - tiltY * 14;

  if (blurAmount <= 0) {
    ctx.drawImage(bgSource, dx, dy, dw, dh);
  } else {
    // 段階的に縮小してから拡大補間することで、全スマホブラウザで滑らかな光学ボケを作る
    const factor = Math.max(1, 1 + blurAmount * 0.72);
    const targetW = Math.max(18, Math.round(w / factor));
    const targetH = Math.max(22, Math.round(h / factor));

    let currentSource: HTMLImageElement | HTMLCanvasElement = bgSource;
    let curW = w;
    let curH = h;
    let bufIdx = 0;

    // 1ステップ目：対象画角でバッファ0に描画
    const baseBuf = getBlurBuffer(bufIdx++, w, h);
    const bCtx = baseBuf.getContext('2d')!;
    bCtx.imageSmoothingEnabled = true;
    bCtx.imageSmoothingQuality = 'high';
    bCtx.clearRect(0, 0, w, h);
    bCtx.drawImage(bgSource, dx, dy, dw, dh);
    currentSource = baseBuf;

    // 半分ずつ段階的に縮小してガウスぼかしに近い滑らかさを得る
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

    // 最終目標サイズへ縮小
    const finalBuf = getBlurBuffer(bufIdx, targetW, targetH);
    const fCtx = finalBuf.getContext('2d')!;
    fCtx.imageSmoothingEnabled = true;
    fCtx.imageSmoothingQuality = 'high';
    fCtx.clearRect(0, 0, targetW, targetH);
    fCtx.drawImage(currentSource, 0, 0, targetW, targetH);

    // メインCanvasへ滑らかに拡大描画（ズーム率が変わらない真のボケ背景）
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(finalBuf, 0, 0, w, h);
  }

  // 明るさ調整オーバーレイ
  if (brightness < 1) {
    ctx.fillStyle = `rgba(0, 0, 0, ${1 - brightness})`;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.restore();
}

// ==========================================
// 3. 本物のビー玉・球体レンズの強い球面屈折レンダリング
// ==========================================

export function renderWorldInsideSphere(
  mainSource: HTMLImageElement | HTMLCanvasElement,
  bgSource: HTMLImageElement | HTMLCanvasElement,
  size: number,
  invert: boolean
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
        const scale = r === 0 ? 0 : (distortedR / r) * 0.98;
        const dir = invert ? -1 : 1;

        const u = Math.min(size - 1, Math.max(0, Math.round((nx * scale * dir * 0.5 + 0.5) * (size - 1))));
        const v = Math.min(size - 1, Math.max(0, Math.round((ny * scale * dir * 0.5 + 0.5) * (size - 1))));
        const sIdx = (v * size + u) * 4;

        const edgeShift = Math.round(Math.pow(r, 2.4) * 5.2);
        const uRed = Math.min(size - 1, u + edgeShift);
        const uBlue = Math.max(0, u - edgeShift);
        const rIdx = (v * size + uRed) * 4;
        const bIdx = (v * size + uBlue) * 4;

        const boost = (val: number) => Math.min(255, Math.max(0, (val - 122) * 1.12 + 128));
        let mr = boost(mainPixels[rIdx]);
        let mg = boost(mainPixels[sIdx + 1]);
        let mb = boost(mainPixels[bIdx + 2]);

        if (r > 0.83) {
          const rimT = Math.min(1, (r - 0.83) / 0.17);
          const glassShadow = Math.sin(rimT * Math.PI) * 0.14;
          const bgRefractBlend = Math.pow(rimT, 1.8) * 0.68;

          const bgScale = (1.15 - rimT * 0.6) * -0.88;
          const bu = Math.min(size - 1, Math.max(0, Math.round((nx * bgScale * 0.5 + 0.5) * (size - 1))));
          const bv = Math.min(size - 1, Math.max(0, Math.round((ny * bgScale * 0.5 + 0.5) * (size - 1))));
          const bgIdx = (bv * size + bu) * 4;

          const tintR = Math.min(255, bgPixels[bgIdx] * 0.98 + 10);
          const tintG = Math.min(255, bgPixels[bgIdx + 1] * 1.03 + 12);
          const tintB = Math.min(255, bgPixels[bgIdx + 2] * 1.06 + 15);

          mr = (mr * (1 - bgRefractBlend) + tintR * bgRefractBlend) * (1 - glassShadow);
          mg = (mg * (1 - bgRefractBlend) + tintG * bgRefractBlend) * (1 - glassShadow);
          mb = (mb * (1 - bgRefractBlend) + tintB * bgRefractBlend) * (1 - glassShadow);
        }

        const edgeAlpha = r > 0.988 ? Math.max(0, 1 - (r - 0.988) / 0.012) : 1;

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
  isSnowdome: boolean
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  const lightX = cx - r * 0.15 + tiltX * 28;
  const lightY = cy - r * 0.18 + tiltY * 28;
  const innerShade = ctx.createRadialGradient(lightX, lightY, r * 0.42, cx, cy, r);
  innerShade.addColorStop(0, 'rgba(255, 255, 255, 0)');
  innerShade.addColorStop(0.78, 'rgba(15, 25, 40, 0.04)');
  innerShade.addColorStop(0.92, 'rgba(12, 22, 38, 0.18)');
  innerShade.addColorStop(0.98, 'rgba(235, 250, 255, 0.36)');
  innerShade.addColorStop(1, 'rgba(255, 255, 255, 0.28)');
  ctx.fillStyle = innerShade;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  if (isSnowdome) {
    ctx.save();
    const thickBottom = ctx.createRadialGradient(cx, cy + r * 0.92, r * 0.1, cx, cy + r * 0.85, r * 0.65);
    thickBottom.addColorStop(0, 'rgba(235, 250, 255, 0.48)');
    thickBottom.addColorStop(0.55, 'rgba(180, 220, 240, 0.16)');
    thickBottom.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = thickBottom;
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.86, r * 0.68, r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const specAngleShift = tiltX * 0.24 + tiltY * 0.12;
  const specOx = tiltX * 24;
  const specOy = tiltY * 24;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = 'rgba(255, 252, 245, 0.26)';
  ctx.beginPath();
  ctx.arc(cx + specOx, cy + specOy, r * 0.78, Math.PI * 1.13 + specAngleShift, Math.PI * 1.48 + specAngleShift);
  ctx.arc(cx + specOx, cy + specOy, r * 0.64, Math.PI * 1.48 + specAngleShift, Math.PI * 1.13 + specAngleShift, true);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const coreSpec = ctx.createLinearGradient(
    cx - r * 0.65 + specOx,
    cy - r * 0.65 + specOy,
    cx - r * 0.1 + specOx,
    cy - r * 0.35 + specOy
  );
  coreSpec.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
  coreSpec.addColorStop(0.65, 'rgba(255, 255, 255, 0.26)');
  coreSpec.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = coreSpec;
  ctx.beginPath();
  ctx.arc(cx + specOx, cy + specOy, r * 0.84, Math.PI * 1.14 + specAngleShift, Math.PI * 1.43 + specAngleShift);
  ctx.arc(cx + specOx, cy + specOy, r * 0.8, Math.PI * 1.43 + specAngleShift, Math.PI * 1.14 + specAngleShift, true);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.68 + specOx * 0.8, cy + r * 0.22 + specOy * 0.8, r * 0.022, r * 0.08, -0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const cX = cx + r * 0.06 - tiltX * 26;
  const cY = cy + r * 0.76 - tiltY * 14;
  const innerCaustic = ctx.createRadialGradient(cX, cY, 4, cX, cY, r * 0.52);
  innerCaustic.addColorStop(0, 'rgba(255, 252, 230, 0.52)');
  innerCaustic.addColorStop(0.5, 'rgba(210, 240, 255, 0.2)');
  innerCaustic.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = innerCaustic;
  ctx.beginPath();
  ctx.ellipse(cX, cY, r * 0.48, r * 0.19, -0.05 + tiltX * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

// ==========================================
// 4. スノードーム台座・手持ち指・地球風・フィルム粒子
// ==========================================

export function createRealisticBaseCanvas(style: BaseStyle): HTMLCanvasElement {
  const w = 380;
  const h = 120;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const cx = w / 2;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - 142, 8);
  ctx.lineTo(cx + 142, 8);
  ctx.lineTo(cx + 178, 96);
  ctx.quadraticCurveTo(cx, 116, cx - 178, 96);
  ctx.closePath();
  ctx.clip();

  const grad = ctx.createLinearGradient(cx - 178, 0, cx + 178, 0);
  if (style === 'wood') {
    grad.addColorStop(0, '#1f0f08');
    grad.addColorStop(0.24, '#5e331c');
    grad.addColorStop(0.42, '#874e2f');
    grad.addColorStop(0.68, '#4a2614');
    grad.addColorStop(1, '#170a04');
  } else if (style === 'brass') {
    grad.addColorStop(0, '#3d2b0f');
    grad.addColorStop(0.24, '#c49b4b');
    grad.addColorStop(0.42, '#f3d994');
    grad.addColorStop(0.68, '#8c6424');
    grad.addColorStop(1, '#2e200a');
  } else {
    grad.addColorStop(0, 'rgba(130, 155, 175, 0.35)');
    grad.addColorStop(0.32, 'rgba(240, 248, 255, 0.65)');
    grad.addColorStop(0.65, 'rgba(175, 200, 220, 0.42)');
    grad.addColorStop(1, 'rgba(110, 135, 155, 0.3)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (style === 'wood') {
    for (let i = 0; i < 44; i++) {
      const y = 8 + i * 2.6;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(20, 8, 2, 0.22)' : 'rgba(255, 190, 130, 0.08)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.33, y + Math.sin(i) * 4, w * 0.66, y - Math.cos(i) * 4, w, y);
      ctx.stroke();
    }
  } else if (style === 'brass') {
    for (let y = 8; y < h; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, y, w, 1);
    }
  }

  const contactShadow = ctx.createRadialGradient(cx, 6, 30, cx, 10, 155);
  contactShadow.addColorStop(0, 'rgba(0, 0, 0, 0.88)');
  contactShadow.addColorStop(0.55, 'rgba(0, 0, 0, 0.45)');
  contactShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = contactShadow;
  ctx.fillRect(0, 0, w, 60);

  ctx.globalCompositeOperation = 'screen';
  const bounceLight = ctx.createRadialGradient(cx, 26, 4, cx, 28, 82);
  bounceLight.addColorStop(0, 'rgba(255, 248, 220, 0.38)');
  bounceLight.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bounceLight;
  ctx.fillRect(cx - 85, 0, 170, 56);

  ctx.restore();
  return c;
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