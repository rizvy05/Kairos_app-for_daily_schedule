import type { TextStyle, ViewStyle } from 'react-native';

/**
 * KAIROS design tokens.
 *
 * EVERY colour used anywhere in the app is defined in this file. Components, screens, navigation,
 * notifications and native-facing configuration all read from these tokens. No screen or component
 * should contain a colour literal.
 *
 * Four curated colour themes, each with a light and a dark palette whose text pairings are verified
 * against WCAG AA (4.5:1) by `scripts/check-contrast.mjs`.
 */

export type ColorThemeId = 'golden-hour' | 'forest' | 'deep-sea' | 'mulberry';
export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export interface ColorThemeMeta {
  id: ColorThemeId;
  name: string;
  tagline: string;
  description: string;
}

/** Ordered list of selectable themes. Golden hour is the default. */
export const COLOR_THEMES: ColorThemeMeta[] = [
  {
    id: 'golden-hour',
    name: 'Golden hour',
    tagline: 'Ivory · Ink · Brass',
    description: 'Warm ivory paper, deep ink typography and a calm brass accent.',
  },
  {
    id: 'forest',
    name: 'Forest',
    tagline: 'Sage white · Deep green',
    description: 'Soft sage-white surfaces with a grounded deep green accent.',
  },
  {
    id: 'deep-sea',
    name: 'Deep sea',
    tagline: 'Mist white · Dark teal',
    description: 'Cool mist-white surfaces with a quiet, deep teal accent.',
  },
  {
    id: 'mulberry',
    name: 'Mulberry',
    tagline: 'Blush white · Wine',
    description: 'Warm blush-white surfaces with a refined wine accent.',
  },
];

export const DEFAULT_COLOR_THEME: ColorThemeId = 'golden-hour';

export function themeMeta(id: ColorThemeId): ColorThemeMeta {
  return COLOR_THEMES.find((item) => item.id === id) ?? COLOR_THEMES[0];
}

export const THEME_MODES: { value: ThemeMode; label: string; description: string }[] = [
  { value: 'system', label: 'System', description: 'Follows your device appearance' },
  { value: 'light', label: 'Light', description: 'Always use the light palette' },
  { value: 'dark', label: 'Dark', description: 'Always use the dark palette' },
];

/** Required colour slots for every theme / mode pairing. */
export interface ThemePalette {
  /** App canvas. */
  background: string;
  /** Cards, sheets, navigation bar. */
  card: string;
  /** Secondary surfaces such as inputs, chips and pressed rows. */
  surfaceSecondary: string;
  /** Main text. */
  text: string;
  /** Secondary text. */
  textSecondary: string;
  /** Muted captions, placeholders and disabled labels. Still AA on both background and card. */
  muted: string;
  border: string;
  divider: string;
  /** Reserved for primary actions, selection and focus. */
  accent: string;
  /** Text/icons placed on top of the accent. */
  onAccent: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
}

/**
 * Theme palettes. The object between the markers is valid JSON so the contrast checker can parse
 * it directly without a TypeScript runner.
 */
export const THEME_PALETTES: Record<ColorThemeId, Record<ResolvedTheme, ThemePalette>> =
  /* THEME_PALETTES_JSON_START */ {
  "golden-hour": {
    "light": {
      "background": "#FBF7EF",
      "card": "#FFFDF8",
      "surfaceSecondary": "#F3EDE1",
      "text": "#26221C",
      "textSecondary": "#635A4D",
      "muted": "#6E6558",
      "border": "#E8E0D2",
      "divider": "#EFE8DC",
      "accent": "#8A6522",
      "onAccent": "#FFFFFF",
      "success": "#3F7A57",
      "warning": "#966314",
      "danger": "#A93F45",
      "info": "#3E6E9E"
    },
    "dark": {
      "background": "#171512",
      "card": "#211E19",
      "surfaceSecondary": "#2A2620",
      "text": "#F5EFE4",
      "textSecondary": "#C9BFB0",
      "muted": "#B3A998",
      "border": "#353028",
      "divider": "#2B2721",
      "accent": "#D8B25E",
      "onAccent": "#2A1F08",
      "success": "#7CC49B",
      "warning": "#E0B15F",
      "danger": "#EE8C92",
      "info": "#86B7E6"
    }
  },
  "forest": {
    "light": {
      "background": "#F4F7F2",
      "card": "#FFFFFF",
      "surfaceSecondary": "#E8EFE6",
      "text": "#1C2A21",
      "textSecondary": "#4C5F51",
      "muted": "#56685A",
      "border": "#DCE5DA",
      "divider": "#E6EDE4",
      "accent": "#2E6046",
      "onAccent": "#FFFFFF",
      "success": "#2F6B4C",
      "warning": "#8A6216",
      "danger": "#A23D45",
      "info": "#3C6C96"
    },
    "dark": {
      "background": "#101713",
      "card": "#18221C",
      "surfaceSecondary": "#202D25",
      "text": "#ECF2EC",
      "textSecondary": "#B4C6B8",
      "muted": "#9DB0A1",
      "border": "#2A382F",
      "divider": "#212D26",
      "accent": "#7FC49A",
      "onAccent": "#0D2417",
      "success": "#7FC49A",
      "warning": "#DDB56A",
      "danger": "#EF8E92",
      "info": "#86B8E0"
    }
  },
  "deep-sea": {
    "light": {
      "background": "#F3F7F8",
      "card": "#FFFFFF",
      "surfaceSecondary": "#E5EEF0",
      "text": "#15272C",
      "textSecondary": "#44606A",
      "muted": "#506A73",
      "border": "#D8E5E8",
      "divider": "#E3EDEF",
      "accent": "#145F6B",
      "onAccent": "#FFFFFF",
      "success": "#2E6F55",
      "warning": "#8F6218",
      "danger": "#A23F48",
      "info": "#1F6E8C"
    },
    "dark": {
      "background": "#0D1518",
      "card": "#142126",
      "surfaceSecondary": "#1B2B31",
      "text": "#E9F2F4",
      "textSecondary": "#A7BDC4",
      "muted": "#90A8B0",
      "border": "#25373E",
      "divider": "#1C2B31",
      "accent": "#5FB8C4",
      "onAccent": "#06232A",
      "success": "#71C2A2",
      "warning": "#DFB56A",
      "danger": "#EF8E97",
      "info": "#7FB9E3"
    }
  },
  "mulberry": {
    "light": {
      "background": "#FAF3F3",
      "card": "#FFFFFF",
      "surfaceSecondary": "#F3E7E9",
      "text": "#2A1B21",
      "textSecondary": "#614C55",
      "muted": "#6E5861",
      "border": "#EADDE0",
      "divider": "#F0E5E7",
      "accent": "#8A2B4A",
      "onAccent": "#FFFFFF",
      "success": "#3F7257",
      "warning": "#90601A",
      "danger": "#A53B46",
      "info": "#456A9B"
    },
    "dark": {
      "background": "#191114",
      "card": "#241A1E",
      "surfaceSecondary": "#2E2227",
      "text": "#F7EEF1",
      "textSecondary": "#CDB7BF",
      "muted": "#B39DA5",
      "border": "#3A2B31",
      "divider": "#2E2227",
      "accent": "#E08CA6",
      "onAccent": "#3A0F1E",
      "success": "#7DC49E",
      "warning": "#DFB36C",
      "danger": "#F08E96",
      "info": "#88B4E2"
    }
  }
} /* THEME_PALETTES_JSON_END */;

/** Fixed brand defaults (Golden hour, light) used by build-time configuration. */
export const BRAND = {
  background: THEME_PALETTES['golden-hour'].light.background,
  ink: THEME_PALETTES['golden-hour'].light.text,
  accent: THEME_PALETTES['golden-hour'].light.accent,
  card: THEME_PALETTES['golden-hour'].light.card,
} as const;

/**
 * Fixed palette for the Focus Shield completion screen. That screen has a deliberately
 * theme-independent visual identity specified by the product brief (light grey canvas,
 * white panel, large dark DONE wordmark, small orange accent).
 */
export const COMPLETION_COLORS = {
  background: '#ECECEF',
  panel: '#FFFFFF',
  text: '#2B2B31',
  muted: '#8B8B94',
  accent: '#F2994A',
  divider: '#E7E7EC',
} as const;

/**
 * Selectable clock colours for the full-screen focus timer and Focus Shield countdown.
 * Each accent has a light and dark value verified for WCAG AA contrast against every
 * theme's background and card surfaces by `scripts/check-contrast.mjs`.
 */
export type ClockColorId = 'auto' | 'amber' | 'jade' | 'ocean' | 'berry' | 'violet';

export interface ClockColorOption {
  id: ClockColorId;
  label: string;
  light: string | null;
  dark: string | null;
}

export const CLOCK_COLOR_OPTIONS: ClockColorOption[] =
  /* CLOCK_COLORS_JSON_START */ [
    { "id": "auto", "label": "Auto", "light": null, "dark": null },
    { "id": "amber", "label": "Amber", "light": "#8A5A12", "dark": "#F2C572" },
    { "id": "jade", "label": "Jade", "light": "#236B4B", "dark": "#86D8AD" },
    { "id": "ocean", "label": "Ocean", "light": "#1C5E85", "dark": "#8CC8F0" },
    { "id": "berry", "label": "Berry", "light": "#8B2E57", "dark": "#F09ABF" },
    { "id": "violet", "label": "Violet", "light": "#5A3D9A", "dark": "#C3ABF5" }
  ] /* CLOCK_COLORS_JSON_END */;

export function isClockColorId(value: unknown): value is ClockColorId {
  return CLOCK_COLOR_OPTIONS.some((option) => option.id === value);
}

export function clockColorLabel(id: ClockColorId): string {
  return CLOCK_COLOR_OPTIONS.find((option) => option.id === id)?.label ?? 'Auto';
}

/** Resolves a clock accent for the active light/dark mode; `null` means follow the timer mode colour. */
export function resolveClockColor(id: ClockColorId, isDark: boolean): string | null {
  if (id === 'auto') return null;
  const option = CLOCK_COLOR_OPTIONS.find((item) => item.id === id);
  if (!option) return null;
  return isDark ? option.dark : option.light;
}

/** Neutral overlay and elevation colours used by every theme. */
export const OVERLAY_COLORS = {
  light: 'rgba(22, 20, 18, 0.42)',
  dark: 'rgba(0, 0, 0, 0.64)',
} as const;
export const SHADOW_COLOR = '#000000';

/** Colour shown on Android notification accents / channel lights. */
export const NOTIFICATION_COLOR = BRAND.accent;

/**
 * Data label colours (project, habit, event and task category colours chosen by the user).
 * These are content labels stored in the database, not UI chrome, and live here so that all
 * colour values remain in one file.
 */
export const DATA_COLORS = [
  '#8A6522',
  '#2E6046',
  '#145F6B',
  '#8A2B4A',
  '#596DCB',
  '#B0762F',
  '#667085',
  '#7A5A93',
  '#B0524C',
] as const;
export const DATA_COLOR_DEFAULT = DATA_COLORS[0];
export const DATA_COLOR_NEUTRAL = '#9C99A8';
export const DATA_COLOR_SHIELD = '#5E8F7C';

/** Fixed colours for task priorities and event categories. */
export const STATUS_COLORS = {
  priorityUrgent: '#C2454E',
  priorityHigh: '#B0762F',
  priorityMedium: '#438BCB',
  priorityLow: '#5E8F7C',
  eventWork: '#596DCB',
  eventStudy: '#7A5A93',
  eventPersonal: '#2E6046',
  eventHealth: '#C2454E',
  eventSocial: '#B0762F',
  eventOther: '#667085',
} as const;

export interface AppearancePreferences {
  /** Selected colour theme. */
  colorTheme: ColorThemeId;
  /** Light, dark or follow the device. */
  mode: ThemeMode;
  /** Automatically switch light/dark between dayStart and nightStart. */
  autoDayNight: boolean;
  /** Kept as an alias of autoDayNight for users who want a scheduled switch. */
  scheduleEnabled: boolean;
  dayStart: string;
  nightStart: string;
  density: Density;
  cardStyle: CardStyle;
  radius: number;
  fontScale: FontScale;
  fontFamily: FontFamilyOption;
  animations: boolean;
  reducedMotion: boolean;
  navFloating: boolean;
  navLabels: boolean;
}

export type Density = 'comfortable' | 'compact';
export type CardStyle = 'soft' | 'flat' | 'outlined';
export type FontScale = 'small' | 'medium' | 'large';
export type FontFamilyOption = 'system' | 'serif';

export const DEFAULT_APPEARANCE: AppearancePreferences = {
  colorTheme: DEFAULT_COLOR_THEME,
  mode: 'system',
  autoDayNight: false,
  scheduleEnabled: false,
  dayStart: '07:00',
  nightStart: '21:00',
  density: 'comfortable',
  cardStyle: 'soft',
  radius: 24,
  fontScale: 'medium',
  fontFamily: 'system',
  animations: true,
  reducedMotion: false,
  navFloating: false,
  navLabels: true,
};

export interface AppColors extends ThemePalette {
  /** Alias of `card`, kept for components that refer to surfaces. */
  surface: string;
  primary: string;
  onPrimary: string;
  primarySoft: string;
  primaryBorder: string;
  successSoft: string;
  warningSoft: string;
  dangerSoft: string;
  infoSoft: string;
  overlay: string;
  shadow: string;
  skeleton: string;
}

export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;

export const MIN_RADIUS = 8;
export const MAX_RADIUS = 36;
export const RADIUS_OPTIONS = [12, 16, 20, 24, 28, 32] as const;

export interface Theme {
  preferences: AppearancePreferences;
  colorTheme: ColorThemeId;
  themeName: string;
  mode: ThemeMode;
  resolvedMode: ResolvedTheme;
  isDark: boolean;
  accent: string;
  colors: AppColors;
  radii: { sm: number; md: number; lg: number; xl: number; full: number };
  spacing: typeof SPACING;
  layout: {
    density: Density;
    compact: boolean;
    cardPadding: number;
    gap: number;
    sectionGap: number;
    pagePadding: number;
  };
  typography: {
    scale: number;
    family: FontFamilyOption;
    fontFamily: string | undefined;
  };
  motion: boolean;
  navigation: { floating: boolean; labels: boolean };
  card: ViewStyle;
}

// ---------- colour utilities ----------

export function normalizeHex(input: string): string | null {
  const value = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(value)) {
    const expanded = value
      .split('')
      .map((c) => c + c)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(value)) {
    return `#${value.toUpperCase()}`;
  }
  return null;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const normalized = normalizeHex(hex) ?? BRAND.accent;
  return {
    r: parseInt(normalized.slice(1, 3), 16),
    g: parseInt(normalized.slice(3, 5), 16),
    b: parseInt(normalized.slice(5, 7), 16),
  };
}

function channelHex(value: number): string {
  const clamped = Math.max(0, Math.min(255, Math.round(value)));
  return clamped.toString(16).padStart(2, '0').toUpperCase();
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

/** Mixes colour a toward colour b. t = 0 returns a, t = 1 returns b. */
export function mixHex(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const k = Math.max(0, Math.min(1, t));
  return `#${channelHex(ca.r + (cb.r - ca.r) * k)}${channelHex(ca.g + (cb.g - ca.g) * k)}${channelHex(
    ca.b + (cb.b - ca.b) * k,
  )}`;
}

function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const channel = (value: number): number => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio between two colours (1..21). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Returns the text colour with the higher WCAG contrast against the supplied background. */
export function readableOn(hex: string): string {
  return contrastRatio(hex, THEME_PALETTES['golden-hour'].light.card) >=
    contrastRatio(hex, THEME_PALETTES['golden-hour'].dark.background)
    ? THEME_PALETTES['golden-hour'].light.card
    : THEME_PALETTES['golden-hour'].dark.background;
}

export function parseTimeToMinutes(time: string | null | undefined): number | null {
  if (!time) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function formatMinutesToTime(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function isDayTime(date: Date, dayStart: string, nightStart: string): boolean {
  const nowMinutes = date.getHours() * 60 + date.getMinutes();
  const day = parseTimeToMinutes(dayStart) ?? 7 * 60;
  const night = parseTimeToMinutes(nightStart) ?? 21 * 60;
  if (day === night) return true;
  if (day < night) return nowMinutes >= day && nowMinutes < night;
  return nowMinutes >= day || nowMinutes < night;
}

export function resolveThemeMode(
  prefs: AppearancePreferences,
  systemScheme: 'light' | 'dark' | null | undefined,
  now: Date,
): ResolvedTheme {
  if (prefs.scheduleEnabled || prefs.autoDayNight) {
    return isDayTime(now, prefs.dayStart, prefs.nightStart) ? 'light' : 'dark';
  }
  if (prefs.mode === 'system') {
    return systemScheme === 'dark' ? 'dark' : 'light';
  }
  return prefs.mode;
}

function isColorThemeId(value: unknown): value is ColorThemeId {
  return value === 'golden-hour' || value === 'forest' || value === 'deep-sea' || value === 'mulberry';
}

function sanitizeMode(value: unknown): ThemeMode {
  if (value === 'light' || value === 'dark' || value === 'system') return value;
  // Legacy stored value from the earlier lavender-era appearance model.
  if (value === 'lavender') return 'light';
  return DEFAULT_APPEARANCE.mode;
}

/** Validates stored appearance preferences and migrates older saved shapes to the current model. */
export function sanitizeAppearance(raw: unknown): AppearancePreferences {
  const base = { ...DEFAULT_APPEARANCE };
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Record<string, unknown>;
  return {
    colorTheme: isColorThemeId(data.colorTheme) ? data.colorTheme : base.colorTheme,
    mode: sanitizeMode(data.mode),
    autoDayNight: typeof data.autoDayNight === 'boolean' ? data.autoDayNight : base.autoDayNight,
    scheduleEnabled: typeof data.scheduleEnabled === 'boolean' ? data.scheduleEnabled : base.scheduleEnabled,
    dayStart: parseTimeToMinutes(data.dayStart as string) !== null ? (data.dayStart as string) : base.dayStart,
    nightStart: parseTimeToMinutes(data.nightStart as string) !== null ? (data.nightStart as string) : base.nightStart,
    density: data.density === 'compact' || data.density === 'comfortable' ? data.density : base.density,
    cardStyle: data.cardStyle === 'flat' || data.cardStyle === 'outlined' || data.cardStyle === 'soft' ? data.cardStyle : base.cardStyle,
    radius: typeof data.radius === 'number' && Number.isFinite(data.radius) ? Math.max(MIN_RADIUS, Math.min(MAX_RADIUS, data.radius)) : base.radius,
    fontScale: data.fontScale === 'small' || data.fontScale === 'large' || data.fontScale === 'medium' ? data.fontScale : base.fontScale,
    fontFamily: data.fontFamily === 'serif' || data.fontFamily === 'system' ? data.fontFamily : base.fontFamily,
    animations: typeof data.animations === 'boolean' ? data.animations : base.animations,
    reducedMotion: typeof data.reducedMotion === 'boolean' ? data.reducedMotion : base.reducedMotion,
    navFloating: typeof data.navFloating === 'boolean' ? data.navFloating : base.navFloating,
    navLabels: typeof data.navLabels === 'boolean' ? data.navLabels : base.navLabels,
  };
}

const FONT_SCALES: Record<FontScale, number> = { small: 0.93, medium: 1, large: 1.09 };

export function buildTheme(prefs: AppearancePreferences, resolvedMode: ResolvedTheme): Theme {
  const isDark = resolvedMode === 'dark';
  const palette = THEME_PALETTES[prefs.colorTheme][resolvedMode];
  const colors: AppColors = {
    ...palette,
    surface: palette.card,
    primary: palette.accent,
    onPrimary: palette.onAccent,
    primarySoft: hexToRgba(palette.accent, isDark ? 0.22 : 0.12),
    primaryBorder: hexToRgba(palette.accent, isDark ? 0.5 : 0.34),
    successSoft: hexToRgba(palette.success, isDark ? 0.2 : 0.12),
    warningSoft: hexToRgba(palette.warning, isDark ? 0.2 : 0.14),
    dangerSoft: hexToRgba(palette.danger, isDark ? 0.2 : 0.12),
    infoSoft: hexToRgba(palette.info, isDark ? 0.2 : 0.12),
    overlay: isDark ? OVERLAY_COLORS.dark : OVERLAY_COLORS.light,
    shadow: SHADOW_COLOR,
    skeleton: palette.surfaceSecondary,
  };

  const r = prefs.radius;
  const radii = {
    sm: Math.max(8, r - 12),
    md: Math.max(10, r - 6),
    lg: r,
    xl: Math.min(40, r + 8),
    full: 999,
  };

  const compact = prefs.density === 'compact';
  const layout = {
    density: prefs.density,
    compact,
    cardPadding: compact ? 14 : 18,
    gap: compact ? 10 : 14,
    sectionGap: compact ? 16 : 22,
    pagePadding: compact ? 16 : 20,
  };

  let card: ViewStyle;
  if (prefs.cardStyle === 'outlined') {
    card = { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border };
  } else if (prefs.cardStyle === 'flat') {
    card = { backgroundColor: palette.card, borderWidth: 0 };
  } else {
    card = {
      backgroundColor: palette.card,
      borderWidth: 0,
      elevation: isDark ? 2 : 2,
      shadowColor: SHADOW_COLOR,
      shadowOpacity: isDark ? 0.3 : 0.07,
      shadowRadius: isDark ? 10 : 14,
      shadowOffset: { width: 0, height: isDark ? 4 : 5 },
    };
  }

  return {
    preferences: prefs,
    colorTheme: prefs.colorTheme,
    themeName: themeMeta(prefs.colorTheme).name,
    mode: prefs.mode,
    resolvedMode,
    isDark,
    accent: palette.accent,
    colors,
    radii,
    spacing: SPACING,
    layout,
    typography: {
      scale: FONT_SCALES[prefs.fontScale],
      family: prefs.fontFamily,
      fontFamily: prefs.fontFamily === 'serif' ? 'serif' : undefined,
    },
    motion: prefs.animations && !prefs.reducedMotion,
    navigation: { floating: prefs.navFloating, labels: prefs.navLabels },
    card,
  };
}

export type TextVariant =
  | 'display'
  | 'title'
  | 'heading'
  | 'subheading'
  | 'body'
  | 'small'
  | 'caption'
  | 'label'
  | 'overline'
  | 'button'
  | 'number';

export const TEXT_STYLES: Record<
  TextVariant,
  { fontSize: number; lineHeight: number; fontWeight: TextStyle['fontWeight']; letterSpacing?: number; uppercase?: boolean }
> = {
  display: { fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.8 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.5 },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '700', letterSpacing: -0.2 },
  subheading: { fontSize: 17, lineHeight: 23, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '400' },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0.1 },
  overline: { fontSize: 11, lineHeight: 14, fontWeight: '700', letterSpacing: 1.1, uppercase: true },
  button: { fontSize: 15, lineHeight: 20, fontWeight: '700' },
  number: { fontSize: 44, lineHeight: 50, fontWeight: '800', letterSpacing: -1.5 },
};
