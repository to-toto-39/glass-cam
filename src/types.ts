export type LensMode = 'snowdome' | 'marble' | 'inside' | 'planet';
export type ParticleMode = 'photo' | 'snow' | 'gold' | 'none';
export type FilterMode = 'utsurun' | 'lightleak' | 'flare' | 'digicam' | 'clear';
export type BaseStyle = 'wood' | 'brass' | 'clear';
export type LedColorMode = 'cream' | 'orange' | 'green';

export type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
  depth: number;
};

export type StylePreset = {
  id: string;
  label: string;
  icon: string;
  lensMode: LensMode;
  particleMode: ParticleMode;
  filterMode: FilterMode;
  baseStyle: BaseStyle;
  bgStyle: 'photo' | 'dark';
  bgBlur: number;
  marbleInvert: boolean;
  handHold: boolean;
  ledColor: LedColorMode;
  lightIntensity: number;
};

// 1タップで完成形になる6つのプリセットスタイル
export const STYLE_PRESETS: StylePreset[] = [
  {
    id: 'clear_marble',
    label: 'クリア玉',
    icon: '🫧',
    lensMode: 'marble',
    particleMode: 'none',
    filterMode: 'clear',
    baseStyle: 'wood',
    bgStyle: 'photo',
    bgBlur: 7,
    marbleInvert: false,
    handHold: false,
    ledColor: 'cream',
    lightIntensity: 60,
  },
  {
    id: 'heisei_retro',
    label: '平成レトロ',
    icon: '🎞️',
    lensMode: 'marble',
    particleMode: 'none',
    filterMode: 'utsurun',
    baseStyle: 'wood',
    bgStyle: 'photo',
    bgBlur: 9,
    marbleInvert: false,
    handHold: false,
    ledColor: 'orange',
    lightIntensity: 70,
  },
  {
    id: 'sunset_hand',
    label: '夕暮れ玉',
    icon: '🌅',
    lensMode: 'marble',
    particleMode: 'photo',
    filterMode: 'flare',
    baseStyle: 'wood',
    bgStyle: 'photo',
    bgBlur: 12,
    marbleInvert: false,
    handHold: true,
    ledColor: 'cream',
    lightIntensity: 68,
  },
  {
    id: 'memory_dome',
    label: '思い出ドーム',
    icon: '🔮',
    lensMode: 'snowdome',
    particleMode: 'photo',
    filterMode: 'lightleak',
    baseStyle: 'wood',
    bgStyle: 'photo',
    bgBlur: 14,
    marbleInvert: false,
    handHold: false,
    ledColor: 'orange',
    lightIntensity: 55,
  },
  {
    id: 'snow_night',
    label: 'スノーナイト',
    icon: '❄️',
    lensMode: 'snowdome',
    particleMode: 'snow',
    filterMode: 'digicam',
    baseStyle: 'brass',
    bgStyle: 'dark',
    bgBlur: 16,
    marbleInvert: false,
    handHold: false,
    ledColor: 'green',
    lightIntensity: 60,
  },
  {
    id: 'tiny_planet',
    label: '地球風',
    icon: '🌍',
    lensMode: 'planet',
    particleMode: 'gold',
    filterMode: 'flare',
    baseStyle: 'clear',
    bgStyle: 'dark',
    bgBlur: 10,
    marbleInvert: false,
    handHold: false,
    ledColor: 'cream',
    lightIntensity: 55,
  },
];

export const LENS_OPTIONS: { id: LensMode; label: string; icon: string }[] = [
  { id: 'snowdome', label: 'スノードーム', icon: '🔮' },
  { id: 'marble', label: 'ビー玉', icon: '🫧' },
  { id: 'inside', label: 'ドーム内', icon: '🌐' },
  { id: 'planet', label: '地球風', icon: '🌍' },
];

export const PARTICLE_OPTIONS: { id: ParticleMode; label: string; icon: string }[] = [
  { id: 'photo', label: '写真の色', icon: '✨' },
  { id: 'snow', label: '雪', icon: '❄️' },
  { id: 'gold', label: 'ラメ', icon: '🌟' },
  { id: 'none', label: 'なし', icon: '🚫' },
];

export const FILTER_OPTIONS: { id: FilterMode; label: string; icon: string }[] = [
  { id: 'utsurun', label: 'フィルムカメラ', icon: '🎞️' },
  { id: 'lightleak', label: '光漏れ', icon: '🌅' },
  { id: 'flare', label: '逆光フレア', icon: '☀️' },
  { id: 'digicam', label: 'デジカメ', icon: '📷' },
  { id: 'clear', label: 'クリア', icon: '💎' },
];

export const BASE_OPTIONS: { id: BaseStyle; label: string }[] = [
  { id: 'wood', label: 'ウッド台座' },
  { id: 'brass', label: '真鍮ゴールド' },
  { id: 'clear', label: 'クリアガラス' },
];

export const LED_COLORS: Record<LedColorMode, { label: string; main: string; glow: string; dim: string }> = {
  cream: {
    label: 'LED時計',
    main: '#FFFCE6',
    glow: 'rgba(255, 240, 160, 0.9)',
    dim: 'rgba(255, 250, 220, 0.12)',
  },
  orange: {
    label: 'デート印字',
    main: '#FF9F1C',
    glow: 'rgba(255, 110, 0, 0.9)',
    dim: 'rgba(255, 159, 28, 0.12)',
  },
  green: {
    label: '液晶グリーン',
    main: '#72EFDD',
    glow: 'rgba(72, 202, 228, 0.85)',
    dim: 'rgba(114, 239, 221, 0.12)',
  },
};