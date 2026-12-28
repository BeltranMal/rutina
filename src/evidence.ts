// Lo que dicen los estudios, en un solo lugar: lo muestra la app y lo recibe la revisión semanal.
// Qué se leyó completo y qué solo en resumen: docs/progresion.md
export const SOURCES = {
  acsm: ["ACSM 2026", "https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/"],
  pelland: ["Pelland 2026", "https://doi.org/10.1007/s40279-025-02344-w"],
  plotkin: ["Plotkin 2022", "https://pmc.ncbi.nlm.nih.gov/articles/PMC9528903/"],
  robinson: ["Robinson 2024", "https://pubmed.ncbi.nlm.nih.gov/38970765/"],
  halperin: ["Halperin 2022", "https://pubmed.ncbi.nlm.nih.gov/34542869/"],
  singer: ["Singer 2024", "https://pmc.ncbi.nlm.nih.gov/articles/PMC11349676/"],
  nuzzo: ["Nuzzo 2024", "https://pmc.ncbi.nlm.nih.gov/articles/PMC10933212/"],
  coleman: ["Coleman 2024", "https://pmc.ncbi.nlm.nih.gov/articles/PMC10809978/"],
  enes: ["Enes 2024", "https://pubmed.ncbi.nlm.nih.gov/37796222/"],
  barsuhn: ["Barsuhn 2025", "https://pubmed.ncbi.nlm.nih.gov/39665246/"],
  kassiano: ["Kassiano 2022", "https://pubmed.ncbi.nlm.nih.gov/35438660/"]
} as const satisfies Record<string, readonly [string, string]>;
export type Source = keyof typeof SOURCES;

export const FINDINGS: { text: string; sources: Source[] }[] = [
  { text: "Más series semanales por músculo dan más músculo, con rendimientos decrecientes. Referencia: 10 o más.", sources: ["acsm", "pelland"] },
  { text: "Entrenar un músculo más días por semana ayuda a la fuerza. Para ganar músculo casi no cambia si las series son las mismas.", sources: ["acsm", "pelland"] },
  { text: "No hace falta llegar al fallo: alcanza con 2 o 3 repeticiones en reserva. Para músculo, acercarse algo más puede sumar; para fuerza, no se ve diferencia.", sources: ["acsm", "robinson"] },
  { text: "La gente suele tener cerca de una repetición más de las que cree en reserva.", sources: ["halperin"] },
  { text: "Subir repeticiones o subir peso dan resultados parecidos en 8 semanas.", sources: ["plotkin"] },
  { text: "En personas ya entrenadas, sumar series sobre lo que hacían no dio claramente más músculo.", sources: ["enes", "barsuhn"] },
  { text: "Una semana sin entrenar en medio de un plan no mejoró el músculo y dio algo menos de fuerza. Una semana con menos series no se probó ahí.", sources: ["coleman"] },
  { text: "Cambiar ejercicios con un motivo puede ayudar; rotarlos mucho o al azar puede perjudicar.", sources: ["kassiano"] }
];
