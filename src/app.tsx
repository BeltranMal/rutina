import { useEffect, useMemo, useState } from "preact/hooks";
import { closedKey, indexHistory, today, volumeUpgrade } from "./history.ts";
import { currentPlan } from "./state.ts";
import { useStore, type Profile } from "./store.ts";
import { Icon, useNow } from "./ui.tsx";
import { TodayView, Welcome } from "./today-view.tsx";
import { SessionView } from "./session-view.tsx";
import { PlanView } from "./plan-view.tsx";
import { ProgressView } from "./progress-view.tsx";
import { SettingsView } from "./settings-view.tsx";
import { MachinesView } from "./machines-view.tsx";
import { SetupView } from "./setup-view.tsx";

const TABS = [["hoy", "Hoy", "today"], ["rutina", "Rutina", "plan"], ["progreso", "Progreso", "progress"], ["ajustes", "Ajustes", "settings"]] as const;
type Route = (typeof TABS)[number][0] | "sesion" | "maquinas" | "armar";
const ROUTES: Route[] = ["hoy", "rutina", "progreso", "ajustes", "sesion", "maquinas", "armar"];
const readRoute = (): Route => ROUTES.find((r) => r === location.hash.slice(1)) ?? "hoy";

/** La ruta vive en el hash: el botón atrás funciona y recargar no te saca de la sesión. */
type Go = (r: Route, replace?: boolean) => void;
function useRoute(): [Route, Go] {
  const [route, setRoute] = useState<Route>(readRoute);
  useEffect(() => {
    const sync = () => { setRoute(readRoute()); scrollTo(0, 0); };
    addEventListener("hashchange", sync);
    return () => removeEventListener("hashchange", sync);
  }, []);
  return [route, (r, replace) => { if (replace) location.replace("#" + r); else location.hash = r; }];
}

export function App() {
  const [route, go] = useRoute();
  const [profile, setProfile] = useState<Profile>(() => {
    try { return localStorage.getItem("rutina-profile") === "pareja" ? "pareja" : "personal"; }
    catch { return "personal"; }
  });
  function change(next: Profile) {
    try { localStorage.setItem("rutina-profile", next); } catch {}
    setProfile(next);
  }
  return <Main key={profile} profile={profile} changeProfile={change} route={route} go={go} />;
}

function Main({ profile, changeProfile, route, go }: { profile: Profile; changeProfile: (p: Profile) => void; route: Route; go: Go }) {
  const store = useStore(profile);
  const { state } = store;
  const now = useNow();
  const index = useMemo(() => indexHistory(state), [state]);
  const [proposal, setProposal] = useState(false);
  const [active, setActive] = useState<{ week: number; day: string } | null>(null);

  // Fijar la sesión al entrar: al completar la última serie "qué toca" pasa al
  // día siguiente, y no puede cambiar lo que estás viendo.
  useEffect(() => {
    if (!store.ready || !store.loaded) return;
    if (route !== "sesion") { setActive(null); return; }
    if (active) return;
    const t = today(store.state, Date.now());
    if (t.mode === "active") setActive({ week: t.week, day: t.day });
    else go("hoy", true);
  }, [route, store.ready]);
  useEffect(() => { if (route !== "rutina" && route !== "armar") setProposal(false); }, [route]);

  if (!store.ready) return <main class="notice" role="status">Cargando tu rutina…</main>;
  if (!store.loaded) return (
    <main class="notice"><h1>No pudimos leer tu historial</h1><p>No lo vamos a sobrescribir. Probá de nuevo.</p><button type="button" class="primary" onClick={store.retry}>Reintentar</button></main>
  );

  const plan = currentPlan(state);
  const empty = !plan && Object.keys(state.log).length === 0;
  const next = today(state, now);
  // Con una sesión empezada, cambiar de versión del plan la dejaría afuera.
  const upgrade = next.mode === "active" ? null : volumeUpgrade(state, now, "mas-volumen");

  function start(day = next.day, week = next.week) {
    store.startSession(week);
    setActive({ week, day });
    go("sesion");
  }
  const leave = () => go("hoy", true);
  const addVolume = () => {
    const id = crypto.randomUUID();
    const next = volumeUpgrade(state, Date.now(), id);
    if (next) store.saveTrainingPlan(next, true);
  };
  const inSession = route === "sesion" && !empty && active !== null;
  const setup = route === "armar";

  const view = setup ? <SetupView state={state} onCancel={leave} onSave={(p, newPlan) => { store.saveCoachProfile(p, newPlan); setProposal(true); go("rutina", true); }} />
    : route === "ajustes" ? <SettingsView store={store} profile={profile} changeProfile={changeProfile} onMachines={() => go("maquinas")} />
    : route === "maquinas" ? <MachinesView inventory={state.inventory} gym={plan?.settings.gym ?? state.coachProfile?.settings.gym} onChange={store.updateInventory} onBack={() => go("ajustes")} />
    : empty ? <Welcome onStart={() => go("armar")} />
    : inSession ? <SessionView key={active.week + active.day} store={store} index={index} week={active.week} day={active.day} onLeave={leave} onReopen={() => store.reopenSession(closedKey(plan, active.week, active.day))} onFinish={() => store.closeSession(closedKey(plan, active.week, active.day))} />
    : route === "rutina" ? <PlanView store={store} busy={next.mode === "active"} proposal={proposal} onAccept={() => { setProposal(false); leave(); }} onSetup={() => go("armar")} onTrain={(day) => start(day, state.week)} />
    : route === "progreso" ? <ProgressView store={store} index={index} now={now} />
    : <TodayView state={state} index={index} now={now} today={next} onStart={() => start()} upgrade={upgrade !== null} onUpgrade={addVolume} />;

  const bare = setup || inSession || (empty && (route === "hoy" || route === "sesion"));
  return (
    <>
      {store.saveStatus === "error" ? <div role="alert" class="save-error"><span>Los últimos cambios no se guardaron.</span><button type="button" onClick={store.retry}>Reintentar guardado</button></div> : null}
      <span role="status" class="sr-only">{store.saveStatus === "saved" ? "Guardado" : store.saveStatus === "saving" ? "Guardando" : "Sin guardar"}</span>
      <main class={bare ? "screen bare" : "screen"}>{view}</main>
      {bare ? null : (
        <nav class="tabs" aria-label="Principal">
          {TABS.map(([id, name, icon]) => (
            <a key={id} href={"#" + id} aria-current={route === id || (id === "ajustes" && route === "maquinas") || (id === "hoy" && route === "sesion") ? "page" : undefined}>
              <Icon name={icon} /><span>{name}</span>
            </a>
          ))}
        </nav>
      )}
    </>
  );
}
