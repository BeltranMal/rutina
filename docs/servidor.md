# Servidor de datos

`server/index.mjs` sirve la app y guarda los datos en SQLite. No tiene dependencias:
usa `node:sqlite` de Node 22.13 o posterior. La revisión semanal necesita 22.18.

```sh
npm run build && npm run serve      # http://127.0.0.1:4190/rutina/
docker build -t rutina . && docker run -d -p 127.0.0.1:4190:4190 -v rutina-data:/data rutina
```

| Variable | Por defecto | |
| --- | --- | --- |
| `RUTINA_DB` | `data/rutina.db` | Archivo de la base |
| `HOST`, `PORT` | `127.0.0.1`, `4190` | |
| `RUTINA_ORIGINS` | `https://beltranmal.github.io` | Sitios que pueden usar la API desde otro dominio |

**No tiene login.** Lo protege la red: publicarlo solo con Tailscale
(`tailscale serve --bg --https=8443 http://127.0.0.1:4190`), nunca con Funnel ni un túnel público.

Si se abre la app desde el servidor, se conecta sola. Desde GitHub Pages hay que
cargar la dirección en Ajustes → Dónde se guarda.

## Cómo sincroniza

El teléfono es la copia de trabajo, así que todo funciona sin señal. Al abrir, al volver
a la app y 1,5 s después de cada cambio, compara con el servidor y mezcla en tres vías
([`src/merge.ts`](../src/merge.ts)): se suma lo que cambió cada lado. En un choque sobre la misma serie gana la
más nueva; en lo demás, el dispositivo que está guardando. El servidor rechaza una escritura
que no parte de la última revisión, y el cliente vuelve a mezclar.

## La base

- `state`: el estado actual de cada persona.
- `daily`: el último estado de cada día, 90 días. Sirve contra errores, no contra perder el
  disco: para eso hay que copiar el archivo a otro equipo (`sqlite3 data/rutina.db ".backup copia.db"`).
- `review`: la última [revisión semanal](revision.md).
- `series`: vista con una fila por serie. `SELECT * FROM series ORDER BY at DESC;`

Para volver a un día, exportarlo y cargarlo desde Ajustes → Restaurar. No alcanza con
reponer la base: los teléfonos volverían a subir lo suyo.

```sh
sqlite3 data/rutina.db "SELECT json_object('app','rutina','version',3,'exportedAt',day,'state',json(json)) FROM daily WHERE profile='personal' AND day='2026-12-28'" > copia.json
```
