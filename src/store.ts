import { normalizeCoach, type CoachProfile } from "./coach-profile.ts";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { slotKey, type Exercise } from "./program.ts";
import { type Plan, type Inventory } from "./planner.ts";
import { carryClosed } from "./history.ts";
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
  logSet: (ex: Exercise, setIndex: number, reps: number, kg: number, rir: number | null) => void;
  startSession: (week: number) => void;
  closeSession: (key: string) => void;
  reopenSession: (key: string) => void;
  swapExercise: (slot: string, catalogId: string | null) => void;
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

  const load = useCallback(() => {
    setReady(false);
    setSaveStatus("saving");
    void (pending.get(key) ?? Promise.resolve()).catch(() => {}).then(() =>
      tx("readonly", (s) => s.get(key) as IDBRequest<unknown>)
    ).then((raw) => {
      if (!alive.current) return;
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

  const persist = useCallback((next: State) => {
    if (!readOk.current) { setSaveStatus("error"); return; }
    const version = ++revision.current;
    setSaveStatus("saving");
    const work = (pending.get(key) ?? Promise.resolve()).catch(() => {}).then(async () => {
      await tx("readwrite", (s) => s.put(next, key));
    });
    pending.set(key, work);
    void work.then(() => {
      if (alive.current && revision.current === version) setSaveStatus("saved");
    }).catch(() => {
      if (alive.current && revision.current === version) setSaveStatus("error");
    });
  }, [key]);

  const update = useCallback((fn: (prev: State) => State) => {
    if (!readOk.current) return;
    const next = fn(latest.current);
    latest.current = next;
    setState(next);
    persist(next);
  }, [persist]);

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

  const saveTrainingPlan = useCallback((plan: Plan, edited = false)=>update(prev=>{const next=savePlan(prev,plan);return edited&&next!==prev?{...next,closed:{...next.closed,...carryClosed(prev,plan,Date.now())}}:next}),[update]);
  const selectPlan = useCallback((id: string|null)=>update(prev=>activatePlan(prev,id)),[update]);
  const updateInventory = useCallback((inventory: Inventory)=>update(prev=>({...prev,inventory:{...prev.inventory,...inventory}})),[update]);
  const saveCoachProfile=useCallback((profile:CoachProfile, plan?:Plan)=>update(prev=>{const next={...prev,coachProfile:normalizeCoach(profile)};return plan?savePlan(next,plan):next}),[update]);
  return { saveCoachProfile, saveTrainingPlan, selectPlan, updateInventory, state, ready, loaded: readOk.current, saveStatus, retry, logSet, startSession, closeSession, reopenSession, swapExercise, markExported, replace };
}
