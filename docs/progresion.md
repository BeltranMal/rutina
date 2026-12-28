# Cómo decide la progresión

Código: [`src/progression.ts`](../src/progression.ts) (peso y repeticiones),
[`src/planner.ts`](../src/planner.ts) (la rutina) y [`src/coach.ts`](../src/coach.ts)
(los consejos). Son reglas fijas, sin IA; aparte hay una [revisión semanal](revision.md) que sí la usa.
Separa lo que tiene respaldo de lo que es criterio de la app. Lo que muestra la app sale de
[`src/evidence.ts`](../src/evidence.ts).

Revisado en diciembre de 2026. Se leyeron completos ACSM 2026 y Plotkin 2022, y la discusión de
Coleman 2024 y Nuzzo 2024. De los demás, solo el resumen.

## Con respaldo

| Decisión | Fuente |
| --- | --- |
| Subir repeticiones o peso son dos caminos válidos: resultados parecidos en 8 semanas. | [Plotkin 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9528903/), 43 personas entrenadas |
| Terminar las series con unas 2–3 repeticiones en reserva; llegar al fallo no es necesario. No hay evidencia para fijar un número exacto. Más cerca del fallo da algo más de músculo; para fuerza no se ve diferencia. | [ACSM 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/), 137 revisiones; [Robinson 2024](https://pubmed.ncbi.nlm.nih.gov/38970765/) |
| Dos o más sesiones por semana por músculo ayudan a la **fuerza**. Para ganar **músculo** la frecuencia casi no cambia si las series son las mismas: se reparten por comodidad. | ACSM 2026; Pelland 2026 |
| Descansar más de 60 s parece ayudar un poco a ganar músculo; más de 90 s no mostró una diferencia clara. | [Singer 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11349676/) |
| Para ganar músculo pesa el volumen: referencia de 10 series semanales por grupo, con rendimientos decrecientes. | ACSM 2026; [Pelland 2026](https://doi.org/10.1007/s40279-025-02344-w), 67 estudios |
| Una serie indirecta cuenta media. | Pelland 2026 (el modelo "fractional" fue el que mejor ajustó) |
| Para fuerza, cargas de 80 % o más y al principio de la sesión: por eso 4–6 repeticiones en los principales. | ACSM 2026 |
| Máquinas y pesos libres rinden parecido para la **fuerza**. Para el músculo no se puede determinar. | ACSM 2026 |
| Sin periodización obligatoria ni semanas de descarga: no mostraron ventaja consistente. Una semana sin entrenar a mitad de 9 no mejoró el músculo y dio algo menos de fuerza. La semana liviana de la app (menos series, sin parar) no está probada: es criterio. | ACSM 2026; [Coleman 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC10809978/) |
| Tras una pausa larga se recupera rápido (10 semanas sin entrenar, unas 5 para volver). | [Halonen 2024](https://pubmed.ncbi.nlm.nih.gov/39364857/) |
| Sumar series cada dos semanas no dio más músculo que mantenerlas; sí más fuerza de piernas. Subir 30 o 60 % el volumen previo tampoco dio más músculo. Por eso el aumento es chico y se pregunta. | [Enes 2024](https://pubmed.ncbi.nlm.nih.gov/37796222/), 31 personas; [Barsuhn 2025](https://pubmed.ncbi.nlm.nih.gov/39665246/), 29 |
| Cambiar ejercicios con un motivo puede ayudar; rotarlos mucho o al azar puede perjudicar. | [Kassiano 2022](https://pubmed.ncbi.nlm.nih.gov/35438660/), 8 estudios, 241 hombres jóvenes |
| La gente cree que le quedan menos repeticiones de las que tiene, por una en promedio, y calcula peor en series largas. Por eso hay tres botones y no un número. | [Halperin 2022](https://pubmed.ncbi.nlm.nih.gov/34542869/), 12 estudios, 414 personas |

## Criterio de la app

Los números de esta parte (umbrales, semanas, porcentajes) no salen de un estudio.

### De una sesión a la otra

- Con margen en todas las series, una repetición más; con el tope del rango en todas, un salto de la máquina.
- Solo sube si las repeticiones esperadas con el peso nuevo (Epley, con 2 en reserva) entran en
  el rango. Contra la tabla de [Nuzzo 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC10933212/) (unas 7000 personas) la fórmula difiere
  en menos de una repetición en saltos chicos y en 1 o 2 en saltos grandes de prensa; entre personas varía más que eso.
  Si el salto es grande, suma repeticiones antes; después lo prueba igual, con un
  mínimo de 4 bien hechas, y si no salen vuelve al peso anterior.
- Si no llega al mínimo dos veces seguidas, o por 3 o más, baja 10 %. Tres sesiones completas
  y exigentes con el mismo peso, sin mejorar en ninguna: también.
- Con el propio peso, 0 kg es válido: suma repeticiones y después carga. La plancha suma de a 5 segundos.
- Pausa de 3 semanas: 10 % menos. De 8: 20 %. Es conservador: tres semanas casi no afectan la fuerza.
- Sin dato de esfuerzo no sube.
- La primera vez no hay peso sugerido: no se deduce de la edad ni del peso corporal.
- Serie al límite: 30 segundos más de descanso (hasta 3 minutos), sin pedir menos repeticiones
  que el mínimo. El peso baja solo si no llega a ese mínimo.

### La rutina

- Cada músculo tiene un objetivo semanal según experiencia y objetivo. Primero van los
  ejercicios base de cada día y después se completa lo que más falta, dentro del tiempo elegido.
- Al menos la mitad del trabajo de un músculo tiene que ser directo.
- Se puede pedir más para una zona. Los rangos bajos (4–6) son solo para ejercicios
  compuestos y con objetivo fuerza.

### Los consejos

Uno por vez, en este orden. Nada cambia sin aceptarlo. La revisión semanal, si hay, va después de la semana liviana.

1. **Molestia.** "Me molesta" ofrece otro ejercicio, saltearlo o seguir más liviano, y la app
   pregunta después cómo sigue. No diagnostica.
2. **Semana liviana.** Si en dos ejercicios, dos sesiones seguidas, caen 2 o más repeticiones
   o 15 %: la mitad de las series por una semana. No hay descargas de calendario.
3. **Rutina nueva.** Si las reglas cambiaron, ofrece rearmar una rutina generada. Las editadas a mano no se tocan.
4. **Revisión de 8 semanas** (y 12 entrenamientos): deja lo que avanzó y propone como mucho dos cambios.
5. **Estancado.** Otra variante o una serie más. La variante trabaja el mismo músculo y es
   parecida de difícil: de una máquina nunca propone barra, dominadas ni peso muerto.
6. **Más volumen.** Tras 4 semanas con 75 % de las sesiones, una serie más en dos músculos como mucho.
