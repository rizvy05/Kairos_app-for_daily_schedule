import { getDb, withTransaction } from '@/database/db';
import type { WidgetId, WidgetPreference } from '@/types/models';
import { emitDataChanged } from '@/stores/dataBus';
import { DEFAULT_WIDGETS, WIDGET_META } from '@/constants/widgets';
import { toBool } from '@/utils/validation';

interface WidgetRow {
  widget_id: string;
  position: number;
  visible: number;
}

const KNOWN_IDS = new Set<string>(WIDGET_META.map((meta) => meta.id));

/** Returns every known widget in display order, backfilling defaults for any missing row. */
export async function listWidgetPreferences(): Promise<WidgetPreference[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<WidgetRow>('SELECT widget_id, position, visible FROM dashboard_preferences');
  const stored = new Map(rows.map((row) => [row.widget_id, row]));
  const merged: WidgetPreference[] = DEFAULT_WIDGETS.map((fallback, index) => {
    const row = stored.get(fallback.widgetId);
    if (!row) return { ...fallback };
    return {
      widgetId: fallback.widgetId,
      position: typeof row.position === 'number' ? row.position : index,
      visible: toBool(row.visible),
    };
  });
  merged.sort((a, b) => a.position - b.position);
  return merged.map((pref, index) => ({ ...pref, position: index }));
}

export async function saveWidgetPreferences(preferences: WidgetPreference[]): Promise<void> {
  const seen = new Set<WidgetId>();
  const cleaned = preferences.filter((pref) => {
    if (!KNOWN_IDS.has(pref.widgetId) || seen.has(pref.widgetId)) return false;
    seen.add(pref.widgetId);
    return true;
  });
  // Include any known widget missing from the payload at the end so nothing is ever lost.
  const missing = DEFAULT_WIDGETS.filter((def) => !seen.has(def.widgetId));
  const ordered = [...cleaned, ...missing];
  const now = Date.now();
  await withTransaction(async () => {
    const db = await getDb();
    for (let index = 0; index < ordered.length; index += 1) {
      const pref = ordered[index];
      await db.runAsync(
        `INSERT INTO dashboard_preferences (widget_id, position, visible, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(widget_id) DO UPDATE SET position = excluded.position, visible = excluded.visible, updated_at = excluded.updated_at`,
        pref.widgetId,
        index,
        pref.visible ? 1 : 0,
        now,
      );
    }
  });
  emitDataChanged();
}
