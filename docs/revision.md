# Revisión semanal con IA

Una vez por semana Copilot recibe un resumen de lo entrenado y contesta con un mensaje y,
si hace falta, uno o dos cambios. Aparece en Hoy como un consejo más. Nada cambia sin aceptarlo.

## Límites

Los pone el código ([`src/review.ts`](../src/review.ts)), no el modelo. Se controlan al
guardar la respuesta y otra vez al aceptarla; lo que no cumple se descarta.

- Dos cambios como mucho: una serie más o menos (entre 2 y 4), u otro ejercicio de los que la app ya ofrece.
- No suma series si pasa el tope semanal del músculo o el tiempo elegido, ni donde hubo una molestia hace poco.
- Nunca decide kilos. El peso lo calcula la app en el teléfono, también sin señal.
- Solo cita estudios que se le pasaron. Los nuevos se buscan en Europe PMC (metaanálisis de
  fuerza del último año) y se le da el resumen: puede interpretarlos mal, por eso va el enlace.
- Las reglas de la app no se reescriben solas: eso se hace leyendo los estudios.

## Qué sale del servidor

A GitHub Copilot: objetivo, experiencia, minutos por sesión, la rutina, y hasta ocho sesiones por
ejercicio de las últimas ocho semanas (peso, repeticiones, esfuerzo y hace cuántos días). **No** van nombre, sede, edad,
peso corporal, fechas, notas ni el nombre de los ejercicios propios. Solo el perfil principal;
el de la otra persona no se manda nunca. A Europe PMC va una búsqueda fija, sin datos.

## Cómo corre

[`ops/rutina-revision`](../ops/rutina-revision) corre en el host, donde está la sesión de Copilot, sin
herramientas ni acceso a archivos. El timer prueba todos los días, pero solo pide una
revisión si pasó una semana de la última, hubo tres días entrenados en cuatro semanas y uno
en los últimos ocho días. Si falla (sin cuota, sin red), prueba al día siguiente.

```sh
install -m 755 ops/rutina-revision ~/.local/bin/
cp ops/rutina-revision.{service,timer} ~/.config/systemd/user/
systemctl --user daemon-reload && systemctl --user enable --now rutina-revision.timer
```
