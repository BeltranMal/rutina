# Rutina

App de entrenamiento para un programa propio de 3 días. Registra series, lleva el
peso de cada ejercicio, sugiere cuándo subirlo y dibuja el movimiento de cada
máquina.

**https://beltranmal.github.io/rutina/**

Sin cuenta, sin servidor y sin red: todo se guarda en el navegador y la app abre
offline una vez que la visitaste.

## Cómo funciona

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

Push a `main` construye y publica en GitHub Pages (`.github/workflows/deploy.yml`).

## Estructura

| Archivo | Qué es |
| --- | --- |
| `src/program.ts` | Datos puros: los 3 días, los 18 ejercicios, la geometría de cada máquina y las dos poses de cada movimiento. Sin DOM ni imports. |
| `src/app.tsx` | Toda la UI, incluido el renderer SVG (`Figure`, `Gear`, `MovementStage`). |
| `src/state.ts` | Lógica pura del estado: saneado de lo que entra, migraciones y export/import. Sin DOM ni Preact, por eso se puede testear con Node pelado. |
| `src/store.ts` | El mismo estado, guardado en IndexedDB. |
| `test/` | Los tests. Protegen la geometría de las poses y el saneado del estado. |
| `public/sw.js` | Service worker, sin dependencias. |
| `public/ref/` | Dos fotos por ejercicio, de dominio público. Se bajan solo si abrís el panel. Se regeneran con `node scripts/fetch-ref-photos.mjs`. |

El renderer tiene un vocabulario chico de primitivas de máquina —`frame`, `pad`,
`pulley`, `cableRun`, `stack`, `grip`, `bar`, `rollerPad`, `sled`, `dumbbell`,
`ground`— y cada ejercicio se describe con esas piezas más dos poses del
esqueleto. Agregar una máquina es agregar datos en `program.ts`, no código.

## Lo que falta

- **Los dibujos.** La trayectoria de las articulaciones ya está bien y cada
  ejercicio tiene la foto real de la máquina, pero la figura sigue siendo un
  palote genérico y varias máquinas están dibujadas de memoria:
  ver [`docs/dibujos.md`](docs/dibujos.md).
- **Sincronizar entre dispositivos.** Hoy el historial no sale de este navegador.
  La idea, si alguna vez molesta: Supabase con Google auth y RLS, sincronizando
  cuando hay red, con lo local siempre mandando. No está hecho ni empezado.
