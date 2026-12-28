# Rutina

Planificador de entrenamiento para rutinas de máquinas. Genera una propuesta
editable a partir de objetivo, experiencia, días, minutos y equipamiento de la
sede. Permite construir planes manualmente, registrar series, peso y RIR, y
conservar las versiones anteriores y sus historiales.

**https://beltranmal.github.io/rutina/**

Sin cuenta, sin servidor y sin red: todo se guarda en el navegador y la app abre
offline una vez que la visitaste.

## Cómo funciona

- **Mi plan:** propuesta inicial de hipertrofia de tres días, editable o desde
  cero. Cambiar objetivo, experiencia, duración o equipamiento genera una
  propuesta nueva, no modifica registros existentes. La generación es local
  y determinista, sin LLM ni API paga. No fija cargas iniciales.
- **Máquinas:** catálogo con 24 ejercicios, por sede y marcado manual de
  disponibilidad. Las páginas públicas de SportClub Cabildo, Smart Fit La
  Imprenta y Megatlon La Imprenta son fuentes de referencia, no inventarios
  completos. Las fotos locales y modelo ingresados por el usuario se guardan
  en su dispositivo; no se detectan automáticamente ni se suben al servidor.
  En modo estricto solo entran máquinas confirmadas.
- **Criterio:** [ACSM 2026](https://pubmed.ncbi.nlm.nih.gov/41843416/) recomienda
  trabajar los grupos musculares principales al menos dos veces por semana y
  progresar gradualmente. La propuesta empieza con 2 series si la persona está
  retomando, 3 si ya entrena; estima duración y volumen, no prescribe 1RM.
  Referentes de diseño: [Kaizer](https://kaizer.app/funcionalidades/creacion-de-rutinas),
  [Fitbod](https://help.fitbod.me/hc/en-us/articles/360004429814-How-Fitbod-Creates-Your-Workout)
  y [Hevy](https://www.hevyapp.com/features/exercise-library/).
- **Historial:** cada plan guardado tiene IDs propios por día/ejercicio. Editar
  crea una versión nueva; el plan preexistente sigue disponible. La copia JSON
  v3 conserva planes, historial e inventario; admite importaciones v1 y v2.

- **Progresión doble.** Empezás en el extremo bajo del rango de reps. Cuando
  llegás al extremo alto en todas las series, la próxima sesión subís el peso y
  volvés al extremo bajo. La app te avisa cuándo toca.
- **Cada serie guarda su propio peso.** Si subís el peso a mitad de la sesión,
  las series ya registradas conservan el que tenían. El historial de cada
  ejercicio se ve en el detalle, semana por semana.
- **Entrenar juntos.** Cada teléfono conserva su historial local; también podés
  alternar entre Mi perfil y Pareja en el mismo dispositivo. Los dos perfiles
  tienen pesos, semana, series e historial independientes. El historial anterior
  se conserva en Mi perfil; no se sincronizan perfiles entre dispositivos.
- **Resumen de sesión.** Series completadas, reps, volumen registrado y un botón
  para seguir el próximo ejercicio pendiente. La técnica y fotos se pueden abrir
  sin que ocupen espacio por delante del registro de series.
- **Los datos son tuyos y solo tuyos.** Se muestra si el guardado quedó confirmado
  o falló. El botón `DATOS → EXPORTAR JSON` permite una copia por perfil. Los JSON
  de versiones anteriores siguen siendo compatibles; un archivo ajeno se rechaza.
  Importar reemplaza solo el perfil activo y requiere confirmación. Exportá antes
  de reemplazar o cambiar de teléfono.
- **En el gimnasio.** El descanso usa una hora de finalización real, mantiene el
  aviso visible hasta cerrarlo y permite activar un sonido opcional. Intenta
  vibrar y mantener la pantalla despierta solo si el navegador lo admite; Safari
  en iPhone no soporta la vibración web ni se garantiza sonido en segundo plano.
- **Offline.** Un service worker cachea la app. El HTML se pide primero a la red
  (para que un deploy nuevo se vea al toque), se cachea junto con sus assets y cae
  a la última copia completa si no hay señal. Las otras apps del origen conservan sus propios cachés.

## Desarrollo

```sh
npm install
npm run dev        # http://localhost:5173
npm run typecheck
npm test           # runner de Node, sin dependencias
npm run build      # a dist/, con base /rutina/
```

Prueba móvil opcional (Playwright Python + Chromium), contra un build local
servido bajo `/rutina/`: `RUTINA_URL=http://127.0.0.1:4178/rutina/ python scripts/smoke_mobile.py`.
Usa datos ficticios y valida perfiles, importación, persistencia, descanso y offline.

`RUTINA_URL=http://127.0.0.1:4178/rutina/ python scripts/smoke_planner.py`
prueba la creación automática, configuración de máquinas, foto local, RIR, edición y conservación del historial.

Push a `main` construye y publica en GitHub Pages (`.github/workflows/deploy.yml`).

## Estructura

| Archivo | Qué es |
| --- | --- |
| `src/program.ts` | Datos puros: los 3 días, los 18 ejercicios, la geometría de cada máquina y las dos poses de cada movimiento. Sin DOM ni imports. |
| `src/app.tsx` | Registro de entrenamiento y renderer SVG (`Figure`, `Gear`, `MovementStage`). |
| `src/planner.ts` y `src/planner-view.tsx` | Generador, editor versionado y catálogo por sede. |
| `src/state.ts` | Lógica pura del estado: saneado de lo que entra, migraciones y export/import. Sin DOM ni Preact, por eso se puede testear con Node pelado. |
| `src/store.ts` | El mismo estado, guardado en IndexedDB. |
| `test/` | Los tests. Protegen la geometría de las poses y el saneado del estado. |
| `public/sw.js` | Service worker, sin dependencias. |
| `public/ref/` | Fotos de referencia preexistentes, no corresponden a una sede. La licencia de las imágenes upstream debe verificarse individualmente; no se añaden fotos de terceros a esta versión. |

El renderer tiene un vocabulario chico de primitivas de máquina —`frame`, `pad`,
`pulley`, `cableRun`, `stack`, `grip`, `bar`, `rollerPad`, `sled`, `dumbbell`,
`ground`— y cada ejercicio se describe con esas piezas más dos poses del
esqueleto. Agregar una máquina es agregar datos en `program.ts`, no código.

## Entrenar con guía

Inicio → Empezar entrenamiento: una sesión de cuerpo completo, objetivo de repeticiones concreto, dos fotos de referencia y preparación de la máquina. Registrá peso y repeticiones reales, descansá y pasá al siguiente ejercicio. Tras cada serie, indicá cómo te resultó: si completás todas con margen, el objetivo de la próxima semana sube una repetición hasta el máximo. Después se recomienda un incremento pequeño de carga, sujeto a lo que permita la máquina, y se vuelve a menos repeticiones. Sin datos de esfuerzo, con cansancio o sesión incompleta, no se recomienda subir. Cada ejercicio y perfil conserva su historial. Basado en los principios de progresión y esfuerzo de [ACSM 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/); la regla específica es conservadora y propia de la app. Desde Mi plan se puede editar o crear una rutina; Máquinas permite confirmar equipos reales. Las fotos son referencias generales, no el inventario confirmado de una sede. Las variantes sin fotos se indican expresamente.

## Lo que falta

- **Los dibujos.** La trayectoria de las articulaciones ya está bien y cada
  ejercicio tiene la foto real de la máquina, pero la figura sigue siendo un
  palote genérico y varias máquinas están dibujadas de memoria:
  ver [`docs/dibujos.md`](docs/dibujos.md).
- **Sincronizar entre dispositivos.** Hoy el historial no sale de este navegador.
  La idea, si alguna vez molesta: Supabase con Google auth y RLS, sincronizando
  cuando hay red, con lo local siempre mandando. No está hecho ni empezado.
