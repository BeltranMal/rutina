# Cómo decide la progresión

Código: [`src/progression.ts`](../src/progression.ts). Separa lo que tiene respaldo de
lo que es criterio de la app.

## Con respaldo

| Decisión | Fuente |
| --- | --- |
| Subir repeticiones o peso son dos caminos válidos: resultados parecidos en 8 semanas. | [Plotkin 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9528903/), 43 personas entrenadas |
| Terminar las series con unas 2–3 repeticiones en reserva; llegar al fallo no es necesario. No hay evidencia para fijar un número exacto. | [ACSM 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/), 137 revisiones |
| Al menos 2 series por ejercicio y 2 sesiones por semana por músculo. | ACSM 2026 |
| Para ganar músculo pesa el volumen: referencia de 10 series semanales por grupo, con rendimientos decrecientes. | ACSM 2026; [Pelland 2026](https://doi.org/10.1007/s40279-025-02344-w), 67 estudios |
| Una serie indirecta cuenta media. | Pelland 2026 (el modelo "fractional" fue el que mejor ajustó) |
| Para fuerza, cargas de 80 % o más y al principio de la sesión: por eso 4–6 repeticiones en los principales. | ACSM 2026 |
| Máquinas y pesos libres rinden parecido. | ACSM 2026 |
| Sin periodización obligatoria ni semanas de descarga: no mostraron ventaja consistente. Una semana sin entrenar a mitad de 9 no mejoró el músculo y dio algo menos de fuerza. | ACSM 2026; [Coleman 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC10809978/) |
| Tras una pausa larga se recupera rápido (10 semanas sin entrenar, unas 5 para volver). | [Halonen 2024](https://www.jyu.fi/en/news/breaks-in-resistance-training-do-not-impair-long-term-development-in-strength-and-muscle-size) (nota de la universidad) |

## Criterio de la app

- Con margen en todas las series, una repetición más; con el tope del rango en todas, un salto de la máquina.
- Solo sube si las repeticiones esperadas con el peso nuevo (Epley, con 2 en reserva) entran en
  el rango. Si el salto es grande, suma repeticiones antes, hasta 8 sobre el tope.
- Si no llega al mínimo dos veces seguidas, o por 3 o más, baja 10 %. Tres sesiones completas
  y exigentes sin mejorar: también.
- Pausa de 3 semanas: 10 % menos. De 8: 20 %.
- Sin dato de esfuerzo no sube.
- La primera vez no hay peso sugerido: no se deduce de la edad ni del peso corporal.
- Con 4 semanas de constancia (75 % de las sesiones) ofrece una tercera serie en los
  ejercicios principales, si entra en el tiempo elegido. Nunca la agrega sola.
