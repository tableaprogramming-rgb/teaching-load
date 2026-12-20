import { DATA_VERSION, isCurrentShape, normalizeData } from './defaults';
import type { AppData } from './types';

type Saver = { save: (r: { filename: string; data: Blob }) => Promise<unknown> } | null;
// When hosted as a Claude artifact, downloads go through the host's save API.
const claudeHost = (globalThis as unknown as { claude?: { use?: (n: string) => Promise<Saver> } }).claude;
const saverPromise: Promise<Saver> = claudeHost?.use
  ? claudeHost.use('downloads').catch(() => null)
  : Promise.resolve(null);

export async function downloadBlob(blob: Blob, filename: string) {
  if (claudeHost?.use) {
    const saver = await Promise.race([saverPromise, new Promise<Saver>((r) => setTimeout(() => r(null), 4000))]);
    if (saver) {
      try {
        await saver.save({ filename, data: blob });
      } catch {
        // declined or unavailable: nothing else to do
      }
      return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(text: string, filename: string, type = 'text/csv;charset=utf-8') {
  downloadBlob(new Blob([text], { type }), filename);
}

/** Opens the browser's file picker and resolves with the chosen file's text (or null if cancelled). */
export function pickTextFile(accept: string): Promise<{ name: string; text: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      resolve({ name: file.name, text: await file.text() });
    };
    input.click();
  });
}

// v1 (period-based preferences, generated times) is not compatible, so it is ignored.
const STORAGE_KEY = 'teaching-load:v2';
const CONFIG_KIND = 'teaching-load-config';

export function loadFromStorage(): AppData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isCurrentShape(parsed) ? normalizeData(parsed) : null;
  } catch {
    return null;
  }
}

export function saveToStorage(data: AppData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage full or disabled: the download/upload config still works.
  }
}

export function clearStorage() {
  localStorage.removeItem(STORAGE_KEY);
}

export function configToJson(data: AppData): string {
  return JSON.stringify({ kind: CONFIG_KIND, version: DATA_VERSION, savedAt: new Date().toISOString(), data }, null, 2);
}

export function configFromJson(text: string): AppData {
  const parsed = JSON.parse(text);
  const data = parsed && parsed.kind === CONFIG_KIND ? parsed.data : parsed;
  if (data && (data.subjects || data.teachers || data.rooms)) {
    if (!isCurrentShape(data) || (parsed.kind === CONFIG_KIND && (parsed.version ?? 1) < DATA_VERSION))
      throw new Error(
        'This config file was made with an earlier version of the app, before subjects had fixed schedules and teachers had target units. Please re-import your data from CSV.',
      );
    return normalizeData(data);
  }
  throw new Error('This file is not a Teaching Load configuration.');
}

export function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'schedule'
  );
}
