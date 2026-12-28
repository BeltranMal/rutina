// Revisión semanal, en dos pasos para que el modelo corra afuera sin acceso a la base:
//   pedido  → escribe el texto para el modelo; nada si no hay qué revisar
//   guardar → lee la respuesta por stdin, descarta lo que no cumple los límites y la guarda
// Solo el perfil "personal": el otro es de otra persona.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openDb } from "./index.mjs";
import { readReview, reviewPrompt, worthReview } from "../src/review.ts";
import { sanitize } from "../src/state.ts";

const PROFILE = "personal", EVERY = 6.5 * 86_400_000;

/** Metaanálisis recientes sobre entrenamiento de fuerza. La búsqueda es fija: no lleva datos de nadie. */
async function studies(now) {
  const year = new Date(now).getUTCFullYear();
  const query = `TITLE:("resistance training" OR "strength training") AND TITLE:("meta-analysis" OR "meta-regression") AND TITLE:(hypertrophy OR strength OR volume OR frequency OR failure OR load OR rest) AND SRC:MED AND PUB_YEAR:[${year - 1} TO ${year}]`
    + " NOT TITLE:(comment OR older OR elderly OR aging OR children OR adolescents OR patients OR disease OR diabetes OR cancer OR sarcopenia OR osteoarthritis OR postmenopausal OR supplementation OR creatine OR protein OR feeding OR \"blood flow\" OR pain OR injury OR athletes OR players OR sports) sort_date:y";
  try {
    const res = await fetch("https://www.ebi.ac.uk/europepmc/webservices/rest/search?" + new URLSearchParams({ query, format: "json", resultType: "core", pageSize: "8" }), { signal: AbortSignal.timeout(20_000) });
    const clean = (s) => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return ((await res.json()).resultList?.result ?? []).filter((r) => /^\d+$/.test(r.id) && r.abstractText).map((r) => ({ id: r.id, title: clean(r.title).slice(0, 200), year: String(r.pubYear), abstract: clean(r.abstractText).slice(0, 1500) }));
  } catch { return []; }
}

export async function request(db, now, find = studies) {
  const last = db.prepare("SELECT at FROM review WHERE profile = ?").get(PROFILE);
  const row = db.prepare("SELECT json FROM state WHERE profile = ?").get(PROFILE);
  if (!row || (last && now - Date.parse(last.at) < EVERY)) return null;
  const state = sanitize(JSON.parse(row.json));
  if (!worthReview(state, now)) return null;
  const found = await find(now);
  db.prepare("INSERT INTO meta VALUES ('estudios', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(JSON.stringify(found));
  return reviewPrompt(state, found, now);
}

export function keep(db, answer, now) {
  const row = db.prepare("SELECT json FROM state WHERE profile = ?").get(PROFILE);
  const found = JSON.parse(db.prepare("SELECT value FROM meta WHERE key = 'estudios'").get()?.value ?? "[]");
  const review = row && readReview(sanitize(JSON.parse(row.json)), answer, found, now);
  if (!review) return false;
  db.prepare("INSERT INTO review VALUES (?, ?, ?) ON CONFLICT (profile) DO UPDATE SET at = excluded.at, json = excluded.json").run(PROFILE, review.at, JSON.stringify(review));
  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = openDb(process.env.RUTINA_DB ?? join(dirname(fileURLToPath(import.meta.url)), "../data/rutina.db"));
  db.exec("PRAGMA busy_timeout = 5000");
  if (process.argv[2] === "pedido") process.stdout.write((await request(db, Date.now())) ?? "");
  else if (process.argv[2] === "guardar") {
    let answer = "";
    for await (const chunk of process.stdin) { answer += chunk; if (answer.length > 100_000) break; }
    if (!keep(db, answer, Date.now())) { console.error("La respuesta no sirve: no se guardó nada."); process.exitCode = 1; }
  } else { console.error("Uso: revision.mjs pedido|guardar"); process.exitCode = 2; }
  db.close();
}
