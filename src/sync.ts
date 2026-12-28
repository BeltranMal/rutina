// Cliente del servidor de datos (server/index.mjs). El teléfono sigue siendo la
// copia de trabajo: sin servidor la app funciona igual.
import type { Profile } from "./store.ts";
import type { Review } from "./review.ts";
import type { State } from "./state.ts";

/** Subirla si un cliente viejo perdería datos al leer el estado nuevo. */
export const STATE_VERSION = 2;
export type SyncStatus = "off" | "saving" | "saved" | "offline" | "outdated";
/** Lo último en que coincidieron este dispositivo y el servidor. */
export type SyncBase = { id: string; rev: number; base: State };
export type Remote = { id: string; rev: number; version: number; savedAt: string | null; state: unknown };

const KEY = "rutina-servidor";
export const customServer = (): string => { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } };
export const saveServer = (url: string) => { if (url) localStorage.setItem(KEY, url); else localStorage.removeItem(KEY); };
const serverUrl = () => customServer() || new URL(import.meta.env.BASE_URL, location.origin).href;

/** Acepta "mi-server.ts.net:8443" y devuelve la dirección completa, o null. */
export function parseServer(text: string): string | null {
  try {
    const url = new URL(/^https?:\/\//.test(text.trim()) ? text.trim() : "https://" + text.trim());
    if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) return null;
    return url.origin + (url.pathname === "/" ? "/rutina/" : url.pathname.replace(/\/*$/, "/"));
  } catch { return null; }
}

const isRemote = (v: unknown): v is Remote => {
  const r = v as Partial<Remote> | null;
  return !!r && typeof r.id === "string" && Number.isInteger(r.rev) && Number.isInteger(r.version);
};

export async function pull(profile: Profile, server = serverUrl()): Promise<Remote> {
  const res = await fetch(`${server}api/estado/${profile}`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
  const data: unknown = res.ok ? await res.json() : null;
  if (!isRemote(data)) throw new Error("No es un servidor de Rutina");
  return data;
}

/** La revisión semanal que dejó el servidor, o null. Es opcional: si falla, la app sigue igual. */
export async function pullReview(profile: Profile): Promise<Review | null> {
  try {
    const res = await fetch(`${serverUrl()}api/revision/${profile}`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    const r = (res.ok ? await res.json() : null) as Review | null;
    return r && typeof r.id === "string" && typeof r.at === "string" && typeof r.mensaje === "string" && Array.isArray(r.cambios) && Array.isArray(r.estudios) ? r : null;
  } catch { return null; }
}

/** Si otro dispositivo guardó antes, devuelve lo que hay para volver a mezclar. */
export async function push(profile: Profile, rev: number, state: State): Promise<{ rev: number; savedAt: string } | { conflict: Remote }> {
  const res = await fetch(`${serverUrl()}api/estado/${profile}`, {
    method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ rev, version: STATE_VERSION, state }), signal: AbortSignal.timeout(30_000)
  });
  if (!res.ok && res.status !== 409) throw new Error("El servidor no guardó");
  const data = await res.json();
  if (res.status !== 409) return data;
  if (!isRemote(data)) throw new Error("Respuesta inválida");
  return { conflict: data };
}
