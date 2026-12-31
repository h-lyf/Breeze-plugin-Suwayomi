export const PLUGIN_ID = "e8c1c5f4-4a2d-4c0a-9b7e-7a8e9d1c2f31";
export const DEFAULT_SERVER_URL = "http://127.0.0.1:4567";
export const PLACEHOLDER_IMAGE = "https://httpstat.us/200?breeze-suwayomi-placeholder";
export function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : value == null ? fallback : String(value);
}
export function asNumber(value: unknown, fallback = 0): number {
  const n = Number(value); return Number.isFinite(n) ? n : fallback;
}
export function absoluteUrl(base: string, path: string): string {
  try { return new URL(path, base.replace(/\/+$/, "") + "/").toString(); } catch { return path; }
}
export function imageItem(id: string, url: string, name: string, path: string, extern: Record<string, unknown> = {}) {
  return { id, url: url || PLACEHOLDER_IMAGE, name, path, extern };
}
export function metadata(type: string, name: string, values: unknown) {
  const list = Array.isArray(values) ? values : values == null ? [] : [values];
  return { type, name, value: list.map((v) => String(v ?? "").trim()).filter(Boolean).map((v) => ({ name: v, onTap: null, extern: {} })) };
}
