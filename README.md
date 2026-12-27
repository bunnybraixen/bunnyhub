# BunnyHub

Hub personal de entretenimiento: una sola página con lo que has visto, jugado y escuchado, con tu reseña, tu nota y el póster o la carátula.

**[Ver en vivo](https://bunnyhub-ten.vercel.app/)**

![Next.js](https://img.shields.io/badge/Next.js_16-React_19-000000) ![Node.js](https://img.shields.io/badge/Node.js-20-339933) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase-336791) ![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000)

| | |
|---|---|
| ![BunnyHub 1](https://bunnybraixen.github.io/img/b1.png) | ![BunnyHub 2](https://bunnybraixen.github.io/img/b2.png) |

**Tecnologías:** Next.js 16 y React 19 en el frontend, scripts de importación en Node.js (ZIP, CSV, XML/RSS y HTML), PostgreSQL en Supabase y despliegue en Vercel. Usa las APIs de TMDB, IGDB, MusicBrainz y Cover Art Archive.

| | Fuente | Qué trae |
|---|---|---|
| 🎬 Películas | Letterboxd (ZIP + RSS) | Solo las que tienen reseña |
| 🎮 Juegos | Backloggd (JSON + RSS) | Solo los que tienen reseña |
| 🎵 Discos | Album of the Year (HTML guardados) | Reseñas y notas, unidas por disco |
| 📚 Libros | Goodreads (widget + CSV) | Los leídos, con o sin reseña (los ocultos se eligen en `lib/goodreads.js`) |

Pósters: TMDB (películas) e IGDB (juegos). Carátulas de discos: MusicBrainz y Cover Art Archive. Portadas de libros: Open Library.

---

## 1. Requisitos

- **Git**
- **Node.js 20.9 o superior** (en Linux sin permisos de administrador, usa [nvm](https://github.com/nvm-sh/nvm))
- Una base de datos **PostgreSQL**. La forma más simple es un proyecto gratis en [Supabase](https://supabase.com)

## 2. Instalación

```bash
git clone https://github.com/bunnybraixen/bunnyhub.git
cd bunnyhub
npm install
```

## 3. Base de datos

1. En Supabase crea un proyecto y guarda la contraseña (mejor solo letras y números).
2. Abre **SQL Editor** y ejecuta, en este orden:
   1. el contenido de `db/schema.sql`
   2. el contenido de `db/migrate_002.sql`
3. Pulsa **Connect** y copia la URL de **Session pooler**.

## 4. Claves (`.env`)

```bash
cp .env.example .env
nano .env
```

| Variable | De dónde sale |
|---|---|
| `DATABASE_URL` | La URL de Session pooler de Supabase, con tu contraseña |
| `LETTERBOXD_USER` | Tu usuario de Letterboxd |
| `BACKLOGGD_USER` | Tu usuario de Backloggd |
| `GOODREADS_USER` | El número que sale en la URL de tu perfil de Goodreads (el perfil debe ser público) |
| `TMDB_TOKEN` | [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api) → *API Read Access Token* |
| `IGDB_CLIENT_ID` y `IGDB_CLIENT_SECRET` | Una app en [dev.twitch.tv/console/apps](https://dev.twitch.tv/console/apps) (requiere verificación en dos pasos) |

`.env` y la carpeta `data/` están en `.gitignore`: **nunca se suben a GitHub**.

## 5. Tus archivos (carpeta `data/`)

```
data/
├── letterboxd.zip      ← exportación de Letterboxd
├── backloggd.json      ← exportación de Backloggd
├── goodreads_library_export.csv  ← exportación de Goodreads
└── aoty/               ← páginas de Album of the Year guardadas
    ├── reviews1.html … reviews6.html
    └── ratings1.html … ratings7.html
```

**Letterboxd:** Configuración → *Import & Export* → *Export your data*. Deja el ZIP como `data/letterboxd.zip`.

**Backloggd:** guarda tu JSON como `data/backloggd.json`.

**Goodreads:** en un navegador (no en la app) abre `goodreads.com/review/import` → *Export Library*, espera el enlace con la fecha y guarda el CSV en `data/`. Goodreads apagó sus RSS en octubre de 2026, así que lo nuevo llega por su widget público (ver sección 8) y el CSV sirve para el historial, las fechas y las reseñas largas.

**Album of the Year:** abre cada página en el navegador y guárdala con **Ctrl+S** (*solo HTML*), con un nombre distinto cada una:

- `https://www.albumoftheyear.org/user/TU_USUARIO/reviews/` y `/reviews/2/`, `/3/`, etc.
- `https://www.albumoftheyear.org/user/TU_USUARIO/ratings/` y `/ratings/2/`, `/3/`, etc.

Si un disco está en ambas, aparece una sola vez con su reseña. Si solo tiene nota, aparece con la nota.

> ⚠️ Los [términos de AOTY](https://www.albumoftheyear.org/terms-of-use/) prohíben el acceso con bots y recopilar reseñas o notas para usarlas fuera del sitio. Por eso las páginas se guardan **a mano**, sin ningún script que entre al sitio. Úsalo bajo tu propio criterio y considera pedirles permiso.

## 6. Cargar los datos

Ejecuta una vez, en este orden:

```bash
npm run import -- data/letterboxd.zip   # historial completo de Letterboxd
npm run rss                             # lo más reciente de Letterboxd
npm run backloggd                       # historial de juegos (data/backloggd.json)
npm run backloggd-rss                   # últimas reseñas de Backloggd
node --env-file=.env scripts/aoty.js    # discos (lee data/aoty/*.html)
npm run goodreads                       # libros leídos (data/goodreads_library_export.csv)
npm run posters                         # todos los pósters, carátulas y portadas
npm run posters -- album                # carátulas de discos
```

Cada paso muestra su avance. Puedes repetirlos sin miedo: **no se duplican datos**. La excepción es AOTY, que reconstruye todos los discos desde los HTML en cada ejecución, y por eso conviene volver a lanzar las carátulas después.

### Todo en un solo comando

```bash
npm run import -- data/letterboxd.zip && npm run rss && npm run backloggd && npm run backloggd-rss && node --env-file=.env scripts/aoty.js && npm run posters && npm run posters -- album
```

## 7. Ver la página

```bash
npm run dev
```

Abre http://localhost:3000. Los botones de arriba filtran entre 🎬 películas, 🎮 juegos, 🎵 discos y 📚 libros.

## 8. Actualizar más adelante

### Sincronización automática

Una vez publicada en Vercel, la página trae sola lo nuevo de los RSS de Letterboxd y Backloggd, y del widget de Goodreads:

- **Con cada visita**: después de mostrar la página revisa los RSS, como mucho una vez cada 15 minutos. Lo nuevo aparece al recargar.
- **Una vez al día**: el cron de `vercel.json` llama a `/api/sync` a las 11:00 UTC, aunque nadie entre.

Usa `LETTERBOXD_USER` y `BACKLOGGD_USER` (si faltan, `bunnybraixen`). Para las películas nuevas toma el póster de TMDB si `TMDB_TOKEN` está en Vercel, y si no, el del propio RSS. Opcional: con `CRON_SECRET` en Vercel, el cron diario sincroniza siempre, sin esperar los 15 minutos. El código está en `lib/sync.js`.

**Goodreads** se lee desde el widget público de la estantería *read* (`GOODREADS_USER`; si falta, el de BunnyBraixen), en `lib/goodreads-widget.js`. Trae los últimos 100 libros con nota, reseña y portada, con estos límites:

- **Fecha:** el widget no la trae, así que un libro nuevo queda con el día en que se detectó.
- **Reseñas largas:** llegan cortadas (unos 240 caracteres). Si la completa ya vino del CSV, no se pisa.
- **Spoilers:** el widget no avisa. Si la reseña contiene la palabra "spoiler", se oculta sola.

Los discos de AOTY y las exportaciones completas siguen cargándose a mano:

**Actualización manual** (lo nuevo de Letterboxd y Backloggd, que tienen RSS):

```bash
npm run rss && npm run backloggd-rss && npm run posters
```

| Quiero agregar… | Hago esto |
|---|---|
| Películas nuevas | `npm run rss` (trae las más recientes) |
| Muchas películas, o cambios antiguos | Descargar un ZIP nuevo e importarlo |
| Juegos nuevos con reseña | `npm run backloggd-rss` (solo las últimas 20 reseñas) |
| Todos mis juegos | Exportar un JSON nuevo y `npm run backloggd` |
| Discos | Guardar de nuevo las páginas de AOTY y ejecutar el paso de discos |
| Libros | Nada: llegan solos (o `npm run goodreads-widget`) |
| Fechas, reseñas largas o spoilers de libros | Exportar un CSV nuevo y `npm run goodreads` |
| Los pósters que falten | `npm run posters` y `npm run posters -- album` |

### Cómo funciona el RSS de Backloggd

`npm run backloggd-rss` lee `https://backloggd.com/u/TU_USUARIO/reviews/rss/` (también acepta otro usuario o URL: `npm run backloggd-rss -- usuario`). Trae título, año, nota, fecha, reseña, enlace y carátula de IGDB.

No duplica nada: si el juego o la reseña ya venían del JSON, reutiliza el registro, conserva los datos como los spoilers y completa el enlace a Backloggd. El RSS solo incluye las **últimas 20 reseñas**, así que el historial completo sigue viniendo del JSON.

## 9. Publicar tu propia copia

Esta web lee tu base de datos en cada visita, así que **no sirve en GitHub Pages**. La forma más simple es [Vercel](https://vercel.com) (plan Hobby, gratis):

1. Sube tu copia del proyecto a tu propio repositorio de GitHub.
2. En [vercel.com/new](https://vercel.com/new), importa ese repositorio.
3. En *Environment Variables* agrega solo `DATABASE_URL`. Las claves de TMDB e IGDB no hacen falta: se usan únicamente al cargar datos desde tu computador.
4. Pulsa **Deploy**.

Recuerda que lo que publicas es visible para todos. Las reseñas nuevas de Letterboxd y Backloggd llegan solas (ver sección 8); los discos y las exportaciones completas aparecen cuando los cargas a tu base.

## 10. Problemas comunes

- **`npm run import` parece colgado:** no lo está; hace varias consultas por fila. Mira el contador o revisa la tabla `entry` en Supabase.
- **Faltan pósters de películas:** revisa que `TMDB_TOKEN` no esté vacío. `npm run posters` imprime qué títulos no encontró.
- **Faltan carátulas de algunos discos:** el emparejamiento con MusicBrainz es por texto y puede fallar con nombres raros o símbolos. Esos discos se quedan sin carátula.
- **Una página de AOTY da 0 resultados:** guárdala de nuevo como *solo HTML*, no como "página completa".
- **Quiero empezar de cero:** en el SQL Editor de Supabase ejecuta `truncate entry, work restart identity;` y repite el paso 6.
- **Error de conexión a la base:** revisa que uses la URL de *Session pooler* y que la contraseña no tenga caracteres especiales.

### ¿Por qué las carátulas de discos cargan más lento?

- **Redirecciones:** IGDB y TMDB entregan la imagen directo desde una CDN rápida. Cover Art Archive responde con una redirección a `archive.org`, que redirige otra vez al servidor de archivos, y eso suma varios viajes de red.
- **Velocidad:** Internet Archive es más lento que las CDN comerciales de TMDB e IGDB.
- **Tamaño:** una carátula `front-500` pesa unos 72 KB, mientras que `front-250` pesa unos 23 KB y es más del doble de rápida. Para el tamaño de la tarjeta (unos 100 px), `front-250` se sigue viendo nítida.

## Créditos y atribución

This product uses the TMDB API but is not endorsed or certified by TMDB. Datos de juegos: IGDB. Carátulas de discos: MusicBrainz y Cover Art Archive.
