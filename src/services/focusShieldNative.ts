import { requireOptionalNativeModule } from 'expo';
import {
  IDLE_SHIELD_STATE,
  type InstalledApp,
  type NativeShieldState,
  type ShieldStatus,
} from '@/types/shield';

/**
 * Raw shape of the local `FocusShield` Expo module (Kotlin, modules/focus-shield).
 * Values come back as plain JS objects; everything is parsed defensively below.
 */
interface RawFocusShieldModule {
  isSupported(): boolean;
  hasAccessibilityPermission(): boolean;
  openAccessibilitySettings(): void;
  hasOverlayPermission(): boolean;
  openOverlaySettings(): void;
  getInstalledAppsAsync(): Promise<Record<string, unknown>[]>;
  startSessionAsync(
    sessionId: string,
    bagId: number | null,
    bagName: string,
    packages: string[],
    plannedSeconds: number,
  ): Promise<Record<string, unknown>>;
  startBreakAsync(minutes: number): Promise<Record<string, unknown>>;
  getState(): Record<string, unknown>;
  resumeMonitoring(): void;
  dismissCompletion(): void;
  getPendingCompletions(): Record<string, unknown>[];
  clearPendingCompletions(ids: string[]): void;
}

let cached: RawFocusShieldModule | null | undefined;

function nativeModule(): RawFocusShieldModule | null {
  if (cached !== undefined) return cached;
  try {
    cached = requireOptionalNativeModule<RawFocusShieldModule>('FocusShield') ?? null;
  } catch {
    cached = null;
  }
  return cached;
}

export function isFocusShieldSupported(): boolean {
  const mod = nativeModule();
  if (!mod) return false;
  try {
    return !!mod.isSupported();
  } catch {
    return false;
  }
}

export function hasAccessibilityPermission(): boolean {
  const mod = nativeModule();
  if (!mod) return false;
  try {
    return !!mod.hasAccessibilityPermission();
  } catch {
    return false;
  }
}

export function openAccessibilitySettings(): boolean {
  const mod = nativeModule();
  if (!mod) return false;
  try {
    mod.openAccessibilitySettings();
    return true;
  } catch {
    return false;
  }
}

export function hasOverlayPermission(): boolean {
  const mod = nativeModule();
  if (!mod) return false;
  try {
    return !!mod.hasOverlayPermission();
  } catch {
    return false;
  }
}

export function openOverlaySettings(): boolean {
  const mod = nativeModule();
  if (!mod) return false;
  try {
    mod.openOverlaySettings();
    return true;
  } catch {
    return false;
  }
}

function num(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function numOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = num(value, Number.NaN);
  return Number.isFinite(parsed) ? parsed : null;
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function strOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function statusOf(value: unknown): ShieldStatus {
  return value === 'active' || value === 'break' || value === 'completed' ? value : 'idle';
}

function parseState(raw: Record<string, unknown> | null | undefined): NativeShieldState {
  if (!raw || typeof raw !== 'object') return { ...IDLE_SHIELD_STATE };
  const packages = Array.isArray(raw.blockedPackages)
    ? raw.blockedPackages.filter((item): item is string => typeof item === 'string')
    : [];
  return {
    status: statusOf(raw.status),
    sessionId: strOrNull(raw.sessionId),
    bagId: numOrNull(raw.bagId),
    bagName: str(raw.bagName),
    plannedSeconds: num(raw.plannedSeconds),
    startedAt: numOrNull(raw.startedAt),
    endsAt: numOrNull(raw.endsAt),
    breakEndsAt: numOrNull(raw.breakEndsAt),
    breaksUsed: num(raw.breaksUsed),
    breakSeconds: num(raw.breakSeconds),
    breaksToday: num(raw.breaksToday),
    completedAt: numOrNull(raw.completedAt),
    blockedPackages: packages,
  };
}

export function getNativeShieldState(): NativeShieldState {
  const mod = nativeModule();
  if (!mod) return { ...IDLE_SHIELD_STATE };
  try {
    return parseState(mod.getState());
  } catch {
    return { ...IDLE_SHIELD_STATE };
  }
}

export async function getInstalledApps(): Promise<InstalledApp[]> {
  const mod = nativeModule();
  if (!mod) throw new Error('Focus Shield is not available in this build. Install the KAIROS development build to pick installed apps.');
  const raw = await mod.getInstalledAppsAsync();
  if (!Array.isArray(raw)) return [];
  const apps: InstalledApp[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const packageName = str(item.packageName);
    if (!packageName) continue;
    apps.push({
      packageName,
      appName: str(item.appName, packageName),
      iconBase64: typeof item.iconBase64 === 'string' && item.iconBase64.length > 0 ? item.iconBase64 : null,
    });
  }
  return apps;
}

export async function startNativeShieldSession(config: {
  sessionId: string;
  bagId: number | null;
  bagName: string;
  packages: string[];
  plannedSeconds: number;
}): Promise<NativeShieldState> {
  const mod = nativeModule();
  if (!mod) throw new Error('Focus Shield is not available in this build.');
  const raw = await mod.startSessionAsync(
    config.sessionId,
    config.bagId,
    config.bagName,
    config.packages,
    config.plannedSeconds,
  );
  return parseState(raw);
}

export async function startNativeShieldBreak(minutes: number): Promise<NativeShieldState> {
  const mod = nativeModule();
  if (!mod) throw new Error('Focus Shield is not available in this build.');
  const raw = await mod.startBreakAsync(minutes);
  return parseState(raw);
}

export function resumeNativeMonitoring(): void {
  const mod = nativeModule();
  if (!mod) return;
  try {
    mod.resumeMonitoring();
  } catch {
    // Monitoring resumes on next successful call.
  }
}

export function dismissNativeCompletion(): void {
  const mod = nativeModule();
  if (!mod) return;
  try {
    mod.dismissCompletion();
  } catch {
    // Ignore; state will be reconciled on the next read.
  }
}

export interface PendingShieldCompletion {
  sessionId: string;
  bagId: number | null;
  bagName: string;
  plannedSeconds: number;
  actualSeconds: number;
  startedAt: number;
  endedAt: number;
  breaksUsed: number;
  breakSeconds: number;
}

function parsePending(raw: Record<string, unknown>): PendingShieldCompletion | null {
  const sessionId = str(raw.sessionId);
  const startedAt = numOrNull(raw.startedAt);
  const endedAt = numOrNull(raw.endedAt);
  if (!sessionId || startedAt === null || endedAt === null) return null;
  return {
    sessionId,
    bagId: numOrNull(raw.bagId) === null ? null : Math.round(num(raw.bagId)),
    bagName: str(raw.bagName, 'Focus Shield'),
    plannedSeconds: num(raw.plannedSeconds),
    actualSeconds: num(raw.actualSeconds, num(raw.plannedSeconds)),
    startedAt,
    endedAt,
    breaksUsed: num(raw.breaksUsed),
    breakSeconds: num(raw.breakSeconds),
  };
}

export function getPendingShieldCompletions(): PendingShieldCompletion[] {
  const mod = nativeModule();
  if (!mod) return [];
  try {
    const raw = mod.getPendingCompletions();
    if (!Array.isArray(raw)) return [];
    const items: PendingShieldCompletion[] = [];
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const parsed = parsePending(entry);
      if (parsed) items.push(parsed);
    }
    return items;
  } catch {
    return [];
  }
}

export function clearPendingShieldCompletions(ids: string[]): void {
  const mod = nativeModule();
  if (!mod || ids.length === 0) return;
  try {
    mod.clearPendingCompletions(ids);
  } catch {
    // They will simply be drained (and deduplicated) again later.
  }
}
