// Sedes con marca SportClub publicadas en https://www.sportclub.com.ar/sedes (28/12/2026).
// Los gimnasios adheridos ("Familia SportClub") y los puntos de otros deportes van por "Otra sede".
export type Gym = { id: string; name: string; area: string; url: string };
const site = "https://www.sportclub.com.ar/sedes/";
/** Zona: [id sin prefijo, nombre, barrio o localidad, página en el sitio]. */
const BRANCHES: Record<string, [string, string, string, string][]> = {
  "Ciudad de Buenos Aires": [
    ["almagro", "Almagro", "Almagro", "27-almagro"],
    ["hacoaj", "HACOAJ", "Almagro", "157-hacoaj"],
    ["medrano", "Medrano", "Almagro", "136-medrano"],
    ["balvanera", "Balvanera", "Balvanera", "sportclub-balvanera"],
    ["congreso", "Congreso", "Balvanera", "43-congreso"],
    ["geba", "GEBA", "Balvanera", "93-geba"],
    ["barracas", "Barracas", "Barracas", "35-barracas"],
    ["la-barraca", "La Barraca", "Barracas", "sportclub-la-barraca"],
    ["arribenos", "Arribeños", "Belgrano", "96-arribenos"],
    ["belgrano", "Belgrano", "Belgrano", "36-belgrano"],
    ["belgrano-plaza", "Belgrano Plaza", "Belgrano", "37-belgrano-plaza"],
    ["belgrano-r", "Belgrano R", "Belgrano", "38-belgrano-r"],
    ["cabildo", "Cabildo", "Belgrano", "39-cabildo"],
    ["la-esquina", "La Esquina", "Belgrano", "100-la-esquina"],
    ["caballito", "Caballito", "Caballito", "28-caballito"],
    ["parque", "Parque", "Caballito", "52-parque"],
    ["colegiales", "Colegiales", "Colegiales", "132-colegiales"],
    ["elcano", "Elcano", "Colegiales", "111-elcano"],
    ["flores", "Flores", "Flores", "45-flores"],
    ["flores-norte", "Flores Norte", "Flores", "sportclub-flores-norte"],
    ["diagonal", "Diagonal", "Microcentro", "44-diagonal"],
    ["le-parc", "Le Parc", "Microcentro", "47-le-parc"],
    ["mujer-centro", "Mujer Centro", "Microcentro", "102-mujer-centro"],
    ["esmeralda", "Esmeralda", "Monserrat", "sportclub-esmeralda"],
    ["hotel-intercontinental", "Hotel Intercontinental", "Monserrat", "sportclub-hotel-intercontinental"],
    ["libertador", "Libertador", "Núñez", "48-nunez"],
    ["obras-alcorta", "Obras Alcorta", "Núñez", "sportclub-obras-alcorta"],
    ["quesada", "Quesada", "Núñez", "sportclub-quesada"],
    ["hipico-aleman", "Hípico Alemán", "Palermo", "hipico-aleman"],
    ["palermo", "Palermo", "Palermo", "50-palermo"],
    ["plaza-italia", "Plaza Italia", "Palermo", "92-plaza-italia"],
    ["soler", "Soler", "Palermo", "171-soler"],
    ["argentinos-juniors", "Argentinos Juniors", "Paternal", "sport-club-argentinos-juniors"],
    ["juan-b-justo", "Juan B Justo", "Paternal", "sportclub-juan-b-justo-"],
    ["puerto-madero", "Puerto Madero", "Puerto Madero", "55-puerto-madero"],
    ["obras-paraguay", "Obras Paraguay", "Recoleta", "51-obras-paraguay"],
    ["plaza-san-martin", "Plaza San Martin", "Retiro", "sportclub-plaza-san-martin"],
    ["quartier", "Quartier", "Retiro", "sportclub-quartier"],
    ["retiro", "Retiro", "Retiro", "sportclub-retiro"],
    ["dot-baires-shopping", "Dot Baires Shopping", "Saavedra", "29-dot-baires-shopping"],
    ["saavedra", "Saavedra", "Saavedra", "110-saavedra"],
    ["tribunales", "Tribunales", "Tribunales", "86-tribunales"],
    ["beiro", "Beiró", "Villa del Parque", "122-beiro"],
    ["gevp", "GEVP", "Villa del Parque", "113-gevp"],
    ["villa-del-parque", "Villa del Parque", "Villa del Parque", "33-villa-del-parque"],
    ["devoto", "Devoto", "Villa Devoto", "sportclub-devoto"],
    ["fenix-devoto", "Fenix Devoto", "Villa Devoto", "108-fenix-devoto"],
    ["villa-luro", "Villa Luro", "Villa Luro", "sportclub-villa-luro"],
    ["alvarez-thomas", "Álvarez Thomas", "Villa Ortuzar", "66-alvarez-thomas"],
    ["tronador", "Tronador", "Villa Ortuzar", "tronador"],
    ["villa-pueyrredon", "Villa Pueyrredon", "Villa Pueyrredon", "sportclub-villa-pueyrredon"],
    ["constituyentes", "Constituyentes", "Villa Urquiza", "80-constituyentes"],
    ["urquiza", "Urquiza", "Villa Urquiza", "sportclub-urquiza"]
  ],
  "Provincia de Buenos Aires": [
    ["independiente", "Independiente", "Avellaneda", "sportclub-independiente-"],
    ["banfield", "Banfield", "Banfield", "64-banfield"],
    ["escobar", "Escobar", "Belen de Escobar", "sportclub-escobar"],
    ["bella-vista", "Bella Vista", "Bella Vista", "30-bella-vista"],
    ["los-berros", "Los Berros", "Bella Vista", "sportclub-los-berros"],
    ["bernal", "Bernal", "Bernal", "109-bernal"],
    ["san-albano", "San Albano", "Burzaco", "sport-club-san-albano"],
    ["canning", "Canning", "Canning", "41-canning"],
    ["caseros", "Caseros", "Caseros", "82-caseros"],
    ["castelar", "Castelar", "Castelar", "42-castelar-2"],
    ["champagnat", "Champagnat", "Don Torcuato", "90-champagnat"],
    ["caza-y-pesca", "Caza y Pesca", "Don Torcuato Oeste", "117-caza-y-pesca"],
    ["hindu", "Hindú", "Don Torcuato Oeste", "88-hindu"],
    ["las-toscas-premium", "Las Toscas Premium", "Ezeiza", "sportclub-las-toscas-premium"],
    ["euskal", "Euskal", "General Pacheco", "97-euskal"],
    ["pacheco", "Pacheco", "General Pacheco", "sportclub-pacheco-"],
    ["general-rodriguez", "General Rodriguez", "General Rodríguez", "131-general-rodriguez"],
    ["pampa-rodriguez", "Pampa Rodriguez", "General Rodríguez", "sportclub-pampa-rodriguez-"],
    ["mitre", "Mitre", "General San Martín", "126-mitre"],
    ["leloir", "Leloir", "Ituzaingó", "sportclub-leloir"],
    ["berlin", "Berlin", "La Plata", "sportclub-berlin"],
    ["estudiantes-de-la-plata", "Estudiantes De La Plata", "La Plata", "sportclub-estudiantes-de-la-plata"],
    ["puerto-nizuc", "Puerto Nizuc", "La Plata", "sportclub-puerto-nizuc"],
    ["uno", "UNO", "La Plata", "sportclub-uno"],
    ["las-lomitas-street", "Las Lomitas Street", "Lomas de Zamora", "sportclub-las-lomitas-street"],
    ["mar-del-plata", "Mar del Plata", "Mar del Plata", "mar-del-plata"],
    ["mdq-centro", "MDQ Centro", "Mar del Plata", "sportclub-mdq-centro"],
    ["paseo-aldrey", "Paseo Aldrey", "Mar del Plata", "sportclub-paseo-aldrey"],
    ["al-rio", "Al Río", "Martínez", "150-al-rio"],
    ["martinez", "Martinez", "Martínez", "142-martinez"],
    ["unicenter", "Unicenter", "Martínez", "23-unicenter"],
    ["mercedes", "Mercedes", "Mercedes", "sportclub-mercedes"],
    ["giocco-alvarez", "Giocco Alvarez", "Moreno", "106-moreno"],
    ["moron", "Morón", "Morón", "sport-club-moron"],
    ["norcenter", "Norcenter", "Munro", "18-norcenter"],
    ["maipu", "Maipu", "Olivos", "170-maipu"],
    ["olivos", "Olivos", "Olivos", "19-olivos"],
    ["caamano", "Caamaño", "Pilar", "139-caamano"],
    ["las-palmas-de-pilar", "Las Palmas de Pilar", "Pilar", "16-las-palmas-de-pilar"],
    ["mujer-pilar", "Mujer Pilar", "Pilar", "17-mujer"],
    ["tortugas", "Tortugas", "Pilar", "22-tortugas"],
    ["pinamar-beach", "Pinamar Beach", "Pinamar", "sportclub-pinamar-beach"],
    ["pinamar-garden-suites", "Pinamar Garden Suites", "Pinamar", "sportclub-pinamar-garden-suites"],
    ["bomberitos", "Bomberitos", "Ramos Mejía", "sportclub-bomberitos-"],
    ["ramos", "Ramos", "Ramos Mejía", "56-ramos"],
    ["san-fernando", "San Fernando", "San Fernando", "sportccub-san-fernando-"],
    ["club-acassuso", "Club Acassuso", "San Isidro", "162-club-acassuso"],
    ["thames", "Thames", "San Isidro", "thames"],
    ["almirante-brown", "Almirante Brown", "San Justo", "club-almirante-brown"],
    ["temperley", "Temperley", "Temperley", "sportclub-temperley"],
    ["buenos-aires-rowing", "Buenos Aires Rowing", "Tigre", "buenos-aires-rowing"],
    ["punto-tigre", "Punto Tigre", "Tigre", "145-punto-tigre"],
    ["remeros-beach", "Remeros Beach", "Tigre", "sportclub-remeros-beach"],
    ["remeros-plaza", "Remeros Plaza", "Tigre", "71-remeros-plaza"],
    ["san-andres", "San Andres", "Tigre", "sportclub-san-andres-"],
    ["platense", "Platense", "Vicente López", "sportclub-platense"],
    ["vicente-lopez", "Vicente López", "Vicente López", "24-vicente-lopez"],
    ["villa-ballester", "Villa Ballester", "Villa Ballester", "94-villa-ballester"],
    ["zarate", "Zárate", "Zárate", "sportclub-zarate"]
  ],
  "Resto del país": [
    ["pehuenes-bariloche", "Pehuenes Bariloche", "Bariloche, Río Negro", "sportclub-pehuenes"],
    ["funes", "Funes", "Funes, Santa Fe", "sportclub-funes"],
    ["mendoza-plaza", "Mendoza Plaza", "Guaymallén, Mendoza", "sportclub-mendoza-plaza"],
    ["mendiolaza", "Mendiolaza", "Mendiolaza, Córdoba", "sport-club-mendiolaza"],
    ["estrada", "Estrada", "Nueva Córdoba, Córdoba", "sport-club-estrada"],
    ["mendoza-palmares", "Mendoza Palmares", "Palmares, Mendoza", "167-mendoza-palmares"],
    ["barrio-martin", "Barrio Martín", "Rosario, Santa Fe", "sportclub-barrio-martin"],
    ["rivadavia", "Rivadavia", "San Juan", "sportclub-rivadavia"],
    ["san-juan-libertad", "San Juan Libertad", "San Juan", "sportclub-san-juan-libertad"],
    ["tucuman", "Tucumán", "San Miguel de Tucumán, Tucumán", "sportclub-tucuman"],
    ["gauss", "Gauss", "Villa Belgrano, Córdoba", "sport-club-gauss"]
  ]
};
export const GYM_ZONES: { zone: string; gyms: Gym[] }[] = Object.entries(BRANCHES).map(([zone, list]) => ({
  zone, gyms: list.map(([id, name, area, path]) => ({ id: "sportclub-" + id, name: "SportClub " + name, area, url: site + path }))
}));
export const OTHER_GYM: Gym = { id: "otro", name: "Otra sede", area: "", url: "" };
/** Ya no se ofrecen, pero hay planes y máquinas guardados con estas sedes. */
export const RETIRED_GYMS: Gym[] = [
  { id: "smartfit-imprenta", name: "Smart Fit La Imprenta", area: "", url: "https://www.smartfit.com.ar/sedes/la-imprenta" },
  { id: "megatlon-imprenta", name: "Megatlon La Imprenta", area: "", url: "https://megatlon.com/la-imprenta/" }
];
const byId = new Map([...GYM_ZONES.flatMap((z) => z.gyms), OTHER_GYM, ...RETIRED_GYMS].map((g) => [g.id, g]));
export const isGym = (id: unknown): id is string => typeof id === "string" && byId.has(id);
export const gymById = (id: string): Gym => byId.get(id) ?? OTHER_GYM;

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const words = (s: string) => plain(s).split(/[^a-z0-9]+/).filter(Boolean);
/** Sedes donde cada palabra buscada empieza alguna del nombre, el barrio o la zona. Primero las que coinciden por nombre. */
export function searchGyms(query: string): Gym[] {
  const wanted = words(query);
  if (!wanted.length) return [];
  const has = (text: string) => { const w = words(text); return wanted.every((q) => w.some((x) => x.startsWith(q))); };
  const found = GYM_ZONES.flatMap(({ zone, gyms }) => gyms.filter((g) => has(`${g.name} ${g.area} ${zone}`)));
  return [...found.filter((g) => has(g.name)), ...found.filter((g) => !has(g.name))];
}
