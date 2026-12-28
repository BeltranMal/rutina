import { normalizeCoach, type CoachProfile } from "./coach-profile.ts";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { slotKey, type Exercise } from "./program.ts";
import { type Plan, type Inventory } from "./planner.ts";
import { adoptPlan } from "./history.ts";
import { BLANK, merge, same } from "./merge.ts";
import { STATE_VERSION, customServer, pull, pullReview, push, saveServer, type Remote, type SyncBase, type SyncStatus } from "./sync.ts";
import type { Review } from "./review.ts";
import {
  EMPTY,
  clampKg,
  clampReps,
  clampWeek,
  emptyEntry,
  hasWork,
  sanitize,
  activatePlan,
  savePlan,
  type SetEntry,
  type State
} from "./state.ts";

const DB = "rutina";
const STORE = "state";
// Conservar la clave original para migrar sin perder los datos existentes.
export type Profile = "personal" | "pareja";
const keyFor = (profile: Profile) => profile === "personal" ? "current" : "current:pareja";
const pending = new Map<string, Promise<void>>();

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    try {
      const transaction = db.transaction(STORE, mode);
      const req = run(transaction.objectStore(STORE));
      // Un request exitoso no garantiza que la transacción haya hecho commit.
      transaction.oncomplete = () => { db.close(); resolve(req.result); };
      transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("Guardado cancelado")); };
      transaction.onerror = () => { db.close(); reject(transaction.error ?? req.error); };
    } catch (e) { db.close(); reject(e); }
  }));
}

export type Store = {
  state: State;
  ready: boolean;
  loaded: boolean;
  saveStatus: "saving" | "saved" | "error";
  retry: () => void;
  sync: { status: SyncStatus; savedAt: string | null; now: () => void; connect: (server: string) => Promise<void> };
  /** Revisión semanal del servidor, si hay. */
  review: Review | null;
  logSet: (ex: Exercise, setIndex: number, reps: number, kg: number, rir: number | null) => void;
  startSession: (week: number) => void;
  closeSession: (key: string) => void;
  reopenSession: (key: string) => void;
  swapExercise: (slot: string, catalogId: string | null) => void;
  /** Cambios que calcula el entrenador, siempre a pedido de la persona. */
  apply: (change: (state: State) => State) => void;
  markExported: () => void;
  replace: (next: State) => void;
  saveTrainingPlan: (plan: Plan, edited?: boolean) => void;
  saveCoachProfile: (profile:CoachProfile, plan?:Plan) => void;
  selectPlan: (id: string|null) => void;
  updateInventory: (inventory: Inventory) => void;
};

export function useStore(profile: Profile): Store {
  const key = keyFor(profile);
  const [state, setState] = useState<State>(EMPTY);
  const [ready, setReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState<Store["saveStatus"]>("saving");
  const latest = useRef<State>(EMPTY);
  const revision = useRef(0);
  const alive = useRef(true);
  // Si no pudimos leer, no pisar un historial posiblemente existente con el vacío.
  const readOk = useRef(false);
  const [sync, setSync] = useState<{ status: SyncStatus; savedAt: string | null }>({ status: "off", savedAt: null });
  const [review, setReview] = useState<Review | null>(null);
  const reviewAt = useRef(0);
  const agreed = useRef<SyncBase | null>(null);
  const syncing = useRef(false);
  const again = useRef(false);
  const timer = useRef(0);

  const load = useCallback(() => {
    setReady(false);
    setSaveStatus("saving");
    void (pending.get(key) ?? Promise.resolve()).catch(() => {}).then(() => Promise.all([
      tx("readonly", (s) => s.get(key) as IDBRequest<unknown>),
      tx("readonly", (s) => s.get("sync:" + key) as IDBRequest<SyncBase | undefined>)
    ])).then(([raw, base]) => {
      if (!alive.current) return;
      agreed.current = base ?? null;
      readOk.current = true;
      latest.current = sanitize(raw);
      setState(latest.current);
      setSaveStatus("saved");
      // Sin esto el navegador puede descartar el historial si falta espacio.
      void navigator.storage?.persist?.().catch(() => {});
    }).catch(() => {
      if (alive.current) setSaveStatus("error");
    }).finally(() => {
      if (alive.current) setReady(true);
    });
  }, [key]);

  useEffect(() => {
    alive.current = true;
    load();
    return () => { alive.current = false; };
  }, [load]);

  const persist = useCallback((next: State, base?: SyncBase | null) => {
    if (!readOk.current) { setSaveStatus("error"); return; }
    const version = ++revision.current;
    setSaveStatus("saving");
    const work = (pending.get(key) ?? Promise.resolve()).catch(() => {}).then(async () => {
      // En la misma transacción: una base más nueva que el estado parecería un borrado.
      await tx("readwrite", (s) => { if (base) s.put(base, "sync:" + key); else if (base === null) s.delete("sync:" + key); return s.put(next, key); });
    });
    pending.set(key, work);
    void work.then(() => {
      if (alive.current && revision.current === version) setSaveStatus("saved");
    }).catch(() => {
      if (alive.current && revision.current === version) setSaveStatus("error");
    });
  }, [key]);

  const runSync = useCallback(async () => {
    clearTimeout(timer.current);
    if (!readOk.current || !alive.current) return;
    if (syncing.current) { again.current = true; return; }
    syncing.current = true;
    const known = () => customServer() !== "" || agreed.current !== null;
    try {
      let remote: Remote = await pull(profile);
      for (let attempt = 0; attempt < 5; attempt++) {
        if (!alive.current) return;
        if (remote.version > STATE_VERSION) { setSync((s) => ({ ...s, status: "outdated" })); return; }
        const last = agreed.current;
        // Otra base de datos, o una restaurada de antes: no hay punto en común.
        const base = last && last.id === remote.id && last.rev <= remote.rev ? last.base : BLANK;
        const mine = latest.current;
        const theirs = remote.state ? sanitize(remote.state) : BLANK;
        const merged = merge(base, mine, theirs);
        let { rev, savedAt } = remote;
        if (!same(merged, theirs)) {
          setSync((s) => ({ ...s, status: "saving" }));
          const result = await push(profile, rev, merged);
          if ("conflict" in result) { remote = result.conflict; continue; }
          ({ rev, savedAt } = result);
        }
        if (!alive.current) return;
        if (!last || last.id !== remote.id || last.rev !== rev || !same(merged, mine)) {
          agreed.current = { id: remote.id, rev, base: merged };
          // Lo que se registró mientras viajaba el pedido se conserva encima.
          latest.current = merge(mine, latest.current, merged);
          setState(latest.current);
          persist(latest.current, agreed.current);
        }
        setSync({ status: "saved", savedAt });
        // Una vez por hora alcanza: cambia una vez por semana.
        if (Date.now() - reviewAt.current > 3_600_000) { reviewAt.current = Date.now(); void pullReview(profile).then((r) => { if (alive.current && r) setReview(r); }); }
        return;
      }
      throw new Error("Demasiados cambios a la vez");
    } catch {
      if (!alive.current) return;
      setSync((s) => ({ ...s, status: known() ? "offline" : "off" }));
      if (known()) timer.current = window.setTimeout(() => void runSync(), 60_000);
    } finally {
      syncing.current = false;
      if (again.current && alive.current) { again.current = false; void runSync(); }
    }
  }, [persist, profile]);

  useEffect(() => {
    if (!ready) return;
    void runSync();
    const wake = () => void runSync();
    addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => { clearTimeout(timer.current); removeEventListener("online", wake); document.removeEventListener("visibilitychange", wake); };
  }, [ready, runSync]);

  const connect = useCallback(async (server: string) => {
    if (server) await pull(profile, server);
    else if (agreed.current) { agreed.current = null; persist(latest.current, null); }
    saveServer(server);
    setSync({ status: "off", savedAt: null });
    reviewAt.current = 0;
    await runSync();
  }, [persist, profile, runSync]);

  const update = useCallback((fn: (prev: State) => State) => {
    if (!readOk.current) return;
    const next = fn(latest.current);
    latest.current = next;
    setState(next);
    persist(next);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void runSync(), 1500);
  }, [persist, runSync]);

  const retry = useCallback(() => {
    if (!readOk.current) load();
    else persist(latest.current);
  }, [load, persist]);

  const logSet = useCallback(
    (ex: Exercise, setIndex: number, reps: number, kg: number, rir: number | null) => {
      if (setIndex < 0 || setIndex >= ex.sets) return;
      update((prev) => {
        const slot = slotKey(prev.week, ex.id);
        const current = prev.log[slot] ?? emptyEntry(ex, prev.weights[ex.id] ?? ex.start);
        const entry: SetEntry = {
          at: new Date().toISOString(),
          reps: clampReps(current.reps, ex.sets),
          kg: [...current.kg],
          rir: current.rir ? [...current.rir] : current.reps.map(() => null)
        };
        entry.reps[setIndex] = Math.max(0, Math.min(300, Math.floor(reps)));
        entry.kg[setIndex] = clampKg(kg, ex.start);
        entry.rir![setIndex] = reps > 0 ? rir : null;
        const log = { ...prev.log };
        if (hasWork(entry)) log[slot] = entry;
        else delete log[slot];
        return { ...prev, log, weights: { ...prev.weights, [ex.id]: clampKg(kg, ex.start) } };
      });
    },
    [update]
  );

  const startSession = useCallback((week: number) => update((prev) => ({ ...prev, week: clampWeek(week) })), [update]);
  const closeSession = useCallback((key: string) => update((prev) => ({ ...prev, closed: { ...prev.closed, [key]: new Date().toISOString() } })), [update]);
  const reopenSession = useCallback((key: string) => update((prev) => {
    const closed = { ...prev.closed };
    delete closed[key];
    return { ...prev, closed };
  }), [update]);
  const swapExercise = useCallback((slot: string, catalogId: string | null) => update((prev) => {
    // Con series ya registradas, cambiar el ejercicio las atribuiría a otro.
    if (prev.log[slot]) return prev;
    const swaps = { ...prev.swaps };
    if (catalogId) swaps[slot] = catalogId; else delete swaps[slot];
    return { ...prev, swaps };
  }), [update]);

  const markExported = useCallback(
    () => update((prev) => ({ ...prev, lastExport: new Date().toISOString() })),
    [update]
  );

  const replace = useCallback((next: State) => update(() => next), [update]);

  const saveTrainingPlan = useCallback((plan: Plan, edited = false)=>update(prev=>edited?adoptPlan(prev,plan,Date.now()):savePlan(prev,plan)),[update]);
  const selectPlan = useCallback((id: string|null)=>update(prev=>activatePlan(prev,id)),[update]);
  const updateInventory = useCallback((inventory: Inventory)=>update(prev=>({...prev,inventory:{...prev.inventory,...inventory}})),[update]);
  const saveCoachProfile=useCallback((profile:CoachProfile, plan?:Plan)=>update(prev=>{const next={...prev,coachProfile:normalizeCoach(profile)};return plan?savePlan(next,plan):next}),[update]);
  return { sync: { ...sync, now: () => void runSync(), connect }, review, saveCoachProfile, saveTrainingPlan, selectPlan, updateInventory, state, ready, loaded: readOk.current, saveStatus, retry, logSet, startSession, closeSession, reopenSession, swapExercise, apply: update, markExported, replace };
}
