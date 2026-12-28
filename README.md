# Rutina

App de gimnasio para rutinas de máquinas. La abrís y te dice qué toca hoy, con
cuánto peso, y por qué subís o no.

**https://beltranmal.github.io/rutina/**

Sin cuenta. Funciona sin señal, y si conectás tu servidor los datos también quedan en
una base SQLite tuya y se comparten entre dispositivos ([`docs/servidor.md`](docs/servidor.md)).

## Cómo funciona

- **Hoy.** Si es día de entrenar o de descanso, la lista de ejercicios con el peso
  y las repeticiones de hoy, y qué cambia contra la última vez. Las sesiones van en
  orden: si faltás un día, seguís con la que tocaba. Una sesión a medias de otro
  día no traba la siguiente.
- **Sesión.** Una pantalla por serie: peso, repeticiones y un toque para decir
  cuántas más podías hacer, que también la registra. Ajusta la serie siguiente, corre
  el descanso y pasa solo al próximo ejercicio. Se puede cambiar una máquina ocupada
  por otra del mismo grupo solo por hoy. Recargar vuelve a la sesión.
- **Progresión.** Doble progresión según tu esfuerzo; reglas y fuentes en
  [`docs/progresion.md`](docs/progresion.md). El historial es **por ejercicio y
  sede**, no por fila del plan: editar o cambiar de rutina no lo reinicia.
- **Revisión semanal.** Opcional, con servidor propio: Copilot mira tus series y propone
  hasta dos cambios, dentro de límites fijos, que aceptás o no ([`docs/revision.md`](docs/revision.md)).
- **Progreso.** Días entrenados, marcas por ejercicio, series semanales por músculo y
  peso corporal.
- **Rutina.** La app propone una con reglas fijas según objetivo, experiencia, días y
  tiempo, sin LLM, y explica cada decisión ("Por qué esta rutina"). Se modifica entera:
  ejercicios, series, repeticiones, descanso, orden y días, con máquinas, pesos libres o
  ejercicios propios. Cada edición guarda una versión nueva.
- **Sedes de SportClub.** Las que publica su web, agrupadas por zona; los gimnasios
  adheridos van por "Otra sede". La lista está en `src/gyms.ts` y se actualiza a mano.
- **Máquinas.** 24 ejercicios, por sede. Las páginas públicas de los gimnasios son
  referencia, no inventario: confirmás vos lo que hay. Fotos, modelo y salto de peso
  real se guardan con tus datos.
- **Dos personas** en el mismo teléfono, con todo separado.
- **Copia de seguridad.** Ajustes → Guardar copia baja un JSON; acepta los de versiones
  anteriores. Restaurar reemplaza solo a la persona activa.
- **iPhone.** Safari no soporta vibración web y no garantiza sonido con la pantalla
  bloqueada; por eso la app intenta mantenerla prendida durante la sesión.

## Desarrollo

```sh
npm install
npm run dev        # http://localhost:5173
npm run typecheck
npm test           # runner de Node, sin dependencias
npm run build      # a dist/, con base /rutina/
npm run serve      # la app y su base de datos en http://127.0.0.1:4190/rutina/
```

Recorridos de navegador (Playwright Python + Chromium), con datos ficticios contra el
build local. Con `npm run build && npm run preview -- --port 4178` corriendo:

```sh
for f in scripts/smoke_*.py; do uv run --with playwright python $f; done
```

Push a `main` construye y publica en GitHub Pages (`.github/workflows/deploy.yml`).

## Estructura

| Archivo | Qué es |
| --- | --- |
| `src/program.ts` | Datos puros: los ejercicios, la geometría de cada máquina y las dos poses de cada movimiento. |
| `src/progression.ts` | Qué hacer hoy en un ejercicio, y cómo ajustar la serie siguiente. Puro. |
| `src/history.ts` | Historial por ejercicio, qué toca hoy, constancia y volumen. Puro. |
| `src/planner.ts` | Generador de rutinas y catálogo. Puro. |
| `src/gyms.ts` | Sedes de SportClub. |
| `src/state.ts` | Estado: saneado, migraciones y copias. Puro. |
| `src/store.ts` | El mismo estado, guardado en IndexedDB y sincronizado. |
| `src/merge.ts` | Mezcla de lo que cambiaron dos dispositivos. Puro. |
| `src/evidence.ts` | Qué dicen los estudios, con sus enlaces. |
| `src/review.ts` | Revisión semanal: el pedido a la IA y qué se acepta de su respuesta. Puro. |
| `src/why.ts` | Explicación de la rutina propuesta. Puro. |
| `server/index.mjs` | Servidor opcional: sirve la app y guarda en SQLite. |
| `server/revision.mjs`, `ops/` | Revisión semanal en el servidor y su tarea programada. |
| `src/app.tsx` y `src/*-view.tsx` | Navegación (por hash) y una vista por pantalla. |
| `src/exercises3d.ts` | Los 37 modelos 3D: la pose en cada punto del recorrido y la máquina. |
| `src/body-pose.ts` | De manos, pies y tronco a la rotación de cada hueso. Puro. |
| `src/body3d.ts`, `src/gym.ts`, `src/stage3d-view.tsx` | El cuerpo, las piezas de gimnasio y el visor que gira. |
| `src/stage3d.tsx` | Carga lo anterior aparte, sin demorar la app. |
| `scripts/model/` | Genera `public/model/` y `src/body-rest.ts` (ver [`docs/dibujos.md`](docs/dibujos.md)). |
| `src/figure.tsx` | Renderer SVG de la figura y la máquina, para ejercicios sin modelo 3D. |
| `test/` | Los tests. Geometría de las poses, saneado del estado, progresión e historial. |
| `public/sw.js` | Service worker, sin dependencias. |
| `public/ref/` | Fotos de referencia preexistentes, no corresponden a una sede. La licencia de las imágenes upstream debe verificarse individualmente; no se añaden fotos de terceros a esta versión. |

El renderer tiene un vocabulario chico de primitivas de máquina —`frame`, `pad`,
`pulley`, `cableRun`, `stack`, `grip`, `bar`, `rollerPad`, `sled`, `dumbbell`,
`ground`— y cada ejercicio se describe con esas piezas más dos poses del
esqueleto. Agregar una máquina es agregar datos en `program.ts`, no código.

## Lo que falta

- **Las máquinas exactas.** El cuerpo y los movimientos son 3D anatómicos, pero cada
  máquina representa su tipo, no la marca y el modelo de tu sede.
