# 🐇 BunnyHub

[English version](README.en.md)

Hub personal de entretenimiento: una sola página con lo que has visto, jugado, escuchado y leído, con tu reseña, tu nota y el póster o la carátula.

**[Ver en vivo](https://bunnyhub-ten.vercel.app/)**

![Next.js](https://img.shields.io/badge/Next.js_16-React_19-000000) ![Node.js](https://img.shields.io/badge/Node.js-20-339933) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase-336791) ![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000)

| | |
|---|---|
| ![BunnyHub 1](https://bunnybraixen.github.io/img/b1.png) | ![BunnyHub 2](https://bunnybraixen.github.io/img/b2.png) |

## Qué hace

- **Reúne todo en un lugar**, con filtros por tipo, buscador y paginación.
- **Se actualiza sola** con lo nuevo de Letterboxd, Backloggd y Goodreads.
- **Comentarios** en cada reseña, con nombre, animal y color, sin crear cuenta.
- **Spoilers ocultos** hasta que alguien decide verlos.
- **Panel privado en `/sync`** para subir historial, buscar portadas y borrar obras desde el navegador, sin usar la terminal.
- **Tema claro y oscuro**, según el dispositivo.

| | Fuente | Qué trae | Cómo se actualiza |
|---|---|---|---|
| 🎬 Películas | Letterboxd (RSS + ZIP) | Solo las que tienen reseña | Automático |
| 🎮 Juegos | Backloggd (RSS + JSON) | Solo los que tienen reseña | Automático |
| 📚 Libros | Goodreads (widget + CSV) | Los leídos, con o sin reseña | Automático, o CSV en `/sync` |
| 🎵 Discos | Album of the Year (HTML guardados) | Notas y reseñas, unidas por disco | HTML en `/sync` |

**Tecnologías:** Next.js 16, React 19, Node.js, PostgreSQL en Supabase y despliegue en Vercel. Imágenes de TMDB (películas), IGDB (juegos), MusicBrainz y Cover Art Archive (discos) y Open Library (libros).

## Contenido

1. [Instalación](#1-instalación)
2. [Base de datos](#2-base-de-datos)
3. [Claves (`.env`)](#3-claves-env)
4. [Tus archivos](#4-tus-archivos)
5. [Cargar los datos por primera vez](#5-cargar-los-datos-por-primera-vez)
6. [Publicar en Vercel](#6-publicar-en-vercel)
7. [Panel privado (`/sync`)](#7-panel-privado-sync)
8. [Mantenerla al día](#8-mantenerla-al-día)
9. [Comandos](#9-comandos)
10. [Problemas comunes](#10-problemas-comunes)
11. [Cómo está hecho](#11-cómo-está-hecho)

---

## 1. Instalación

Necesitas **Git**, **Node.js 20.9 o superior** (en Linux sin permisos de administrador, usa [nvm](https://github.com/nvm-sh/nvm)) y una base de datos **PostgreSQL 15 o superior**. Lo más simple es un proyecto gratis en [Supabase](https://supabase.com).

```bash
git clone https://github.com/bunnybraixen/bunnyhub.git
cd bunnyhub
npm install
```

## 2. Base de datos

**Base nueva**

1. En Supabase crea un proyecto y guarda la contraseña (mejor solo letras y números).
2. Abre **SQL Editor** y ejecuta el contenido de `db/schema.sql`. Ya incluye todas las migraciones.
3. Pulsa **Connect** y copia la URL de **Session pooler**.

**Base que ya existía:** no repitas `schema.sql`. Ejecuta solo lo que te falte; estas tres se pueden repetir y no borran datos:

| Archivo | Agrega |
|---|---|
| `db/migrate_003.sql` | Comentarios |
| `db/migrate_004.sql` | Registro de la última sincronización (también se crea sola) |
| `db/migrate_005.sql` | Panel privado `/sync` |

> ⚠️ **No ejecutes `db/migrate_002.sql` en una base con datos:** está hecha para vaciar las reseñas.

## 3. Claves (`.env`)

```bash
cp .env.example .env
```

Abre `.env` y completa:

| Variable | De dónde sale | ¿También en Vercel? |
|---|---|---|
| `DATABASE_URL` | La URL de Session pooler de Supabase, con tu contraseña | Sí |
| `LETTERBOXD_USER` | Tu usuario de Letterboxd | Sí |
| `BACKLOGGD_USER` | Tu usuario de Backloggd | Sí |
| `GOODREADS_USER` | El número de la URL de tu perfil de Goodreads (debe ser público) | Sí |
| `SETUP_TOKEN` | Un código que generas tú para crear la contraseña del panel ([sección 7](#7-panel-privado-sync)) | Sí |
| `TMDB_TOKEN` | [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api) → *API Read Access Token* | Opcional: pósters de películas nuevas |
| `IGDB_CLIENT_ID` y `IGDB_CLIENT_SECRET` | Una app en [dev.twitch.tv/console/apps](https://dev.twitch.tv/console/apps) (requiere verificación en dos pasos) | No |
| `CRON_SECRET` | Otro código aleatorio, solo para Vercel | Opcional: el cron diario sincroniza siempre |

> Si en tu copia faltan los tres usuarios, se usan los de BunnyBraixen y verás sus reseñas.

`.env` y la carpeta `data/` están en `.gitignore`: **nunca se suben a GitHub**.

## 4. Tus archivos

- **Letterboxd (ZIP):** Configuración → *Import & Export* → *Export your data*.
- **Backloggd (JSON):** tu exportación de Backloggd.
- **Goodreads (CSV):** en un navegador, no en la app, abre `goodreads.com/review/import` → *Export Library* y espera el enlace con la fecha.
- **Album of the Year (HTML):** abre cada página y guárdala con **Ctrl+S** como *solo HTML*, con un nombre distinto cada una:
  - **Notas:** `https://www.albumoftheyear.org/user/TU_USUARIO/ratings/`, y después `/ratings/2/`, `/ratings/3/`, etc.
  - **Reseñas:** `https://www.albumoftheyear.org/user/TU_USUARIO/reviews/`, y después `/reviews/2/`, `/reviews/3/`, etc.

Si un disco está en ambas páginas, aparece una sola vez, con su nota y su reseña.

> ⚠️ Los [términos de AOTY](https://www.albumoftheyear.org/terms-of-use/) prohíben el acceso con bots y recopilar reseñas o notas para usarlas fuera del sitio. Por eso las páginas se guardan **a mano**, sin ningún script que entre al sitio. Úsalo bajo tu propio criterio y considera pedirles permiso.

Goodreads y AOTY se pueden subir desde el [panel](#7-panel-privado-sync). Para cargar todo desde la terminal, deja los archivos así:

```
data/
├── letterboxd.zip
├── backloggd.json
├── goodreads_library_export.csv
└── aoty/
    ├── reviews1.html, reviews2.html…
    └── ratings1.html, ratings2.html…
```

## 5. Cargar los datos por primera vez

```bash
npm run import -- data/letterboxd.zip   # historial de Letterboxd
npm run rss                             # lo más reciente de Letterboxd
npm run backloggd                       # historial de juegos
npm run backloggd-rss                   # últimas reseñas de Backloggd
npm run goodreads                       # libros leídos
npm run aoty                            # discos
npm run posters                         # todos los pósters, carátulas y portadas
```

Puedes repetir cualquier paso: **no se duplican datos** ni se pierden comentarios. `npm run goodreads -- --dry-run` y `npm run aoty -- --dry-run` muestran el resultado sin guardar nada.

Para ver la página en tu computador:

```bash
npm run dev
```

Abre http://localhost:3000.

## 6. Publicar en Vercel

La web lee la base de datos en cada visita, así que **no sirve en GitHub Pages**. Con [Vercel](https://vercel.com) (plan Hobby, gratis):

1. Sube tu copia a tu propio repositorio de GitHub.
2. En [vercel.com/new](https://vercel.com/new), importa ese repositorio.
3. En *Environment Variables* agrega las variables marcadas en la [sección 3](#3-claves-env).
4. Pulsa **Deploy**.

Si después cambias una variable, vuelve a desplegar para que se aplique. Recuerda que lo que publicas es visible para todos.

## 7. Panel privado (`/sync`)

| Subir historial | Borrar obras |
|---|---|
| ![Vista previa de una importación](docs/panel-subir.png) | ![Confirmación de borrado](docs/panel-borrar.png) |

### Activarlo

1. Ejecuta `db/migrate_005.sql` en Supabase (en una base nueva ya viene incluida).
2. Genera un código y no lo compartas:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

3. Guárdalo en Vercel como `SETUP_TOKEN` (mínimo 32 caracteres) y vuelve a desplegar.
4. Abre `/sync` en tu página, escribe el código y crea tu contraseña de al menos 12 caracteres.

Solo puede haber un administrador. Una vez creado, esa pantalla no vuelve a aparecer.

### Sincronizar ahora

Revisa Letterboxd, Backloggd y Goodreads en el momento, sin esperar los 15 minutos, y muestra qué llegó nuevo o qué fuente falló. Solo ve lo que cada sitio ya publicó en su RSS o widget.

### Subir historial

Elige el CSV de Goodreads o las páginas HTML de AOTY (varias a la vez, hasta 20 archivos y 2 MB en total). El panel reconoce el origen, muestra qué es nuevo, qué cambia, qué se omite y qué tiene errores, y **solo guarda cuando confirmas**. Los archivos no se guardan.

- **Goodreads:** el CSV manda sobre lo guardado. Las notas privadas nunca se importan.
- **AOTY:** agrega y actualiza por ID de disco. Si subes solo las notas, conserva las reseñas que ya tenías. Para lo nuevo suelen bastar las primeras páginas de cada lista.

### Buscar portadas

Completa discos y libros sin imagen, en tandas pequeñas. MusicBrainz permite una consulta por segundo, así que con muchos discos tarda: deja la página abierta.

### Borrar permanentemente

Borra la obra con sus entradas, comentarios y datos originales, y la **bloquea** para que ninguna sincronización ni importación la vuelva a crear.

- El bloqueo usa el tipo, el título y el año: un remake de otro año no se bloquea.
- Si no se conoce el año, como en los discos, basta el título.
- En **Bloqueadas** puedes permitirla de nuevo. Volverá cuando su fuente la traiga otra vez.

### ¿Olvidaste la contraseña?

Desde tu computador, con tu `.env`:

```bash
npm run sync:reset
```

Borra la contraseña y cierra todas las sesiones, sin tocar las reseñas. Después entra a `/sync` y crea otra con el `SETUP_TOKEN`.

### Seguridad

- Contraseña con scrypt y sal única; nunca se guarda en texto plano.
- Sesiones de 7 días, guardadas solo como hash, en una cookie `HttpOnly`, `Secure` y `SameSite=Strict`.
- Tras 5 intentos fallidos hay que esperar, cada vez más, hasta 1 hora. La IP se guarda solo como hash.
- Cada acción comprueba la sesión y el origen en el servidor.
- `/sync` no se indexa, no se guarda en caché y no se puede incrustar en otros sitios.
- Las tablas del panel tienen RLS activado y sin políticas: la API pública de Supabase no puede leerlas.

> Las tablas `work`, `entry`, `raw_item`, `comment` y `sync_state` no activan RLS en este proyecto. Si usas Supabase, revisa en *Advisors* si quedaron expuestas por su API.

## 8. Mantenerla al día

| Quiero agregar… | Hago esto |
|---|---|
| Películas, juegos o libros nuevos | Nada: llegan solos |
| Discos | Guardar las páginas de AOTY y subirlas en `/sync` |
| Fechas, reseñas largas o spoilers de libros | Subir un CSV nuevo de Goodreads en `/sync` |
| Portadas de discos y libros | `/sync` → *Buscar portadas* |
| Pósters de películas y juegos | `npm run posters` |
| Muchas películas, o cambios antiguos | `npm run import` con un ZIP nuevo |
| Todos mis juegos | `npm run backloggd` con un JSON nuevo |
| Borrar algo para siempre | `/sync` → *Borrar* |

### Sincronización automática

- **Con cada visita:** después de mostrar la página revisa las fuentes, como mucho una vez cada 15 minutos. Lo nuevo aparece al recargar.
- **Una vez al día:** el cron de `vercel.json` llama a `/api/sync` a las 11:00 UTC, aunque nadie entre.

`/api/sync` es la ruta del cron y `/sync` es el panel: son cosas distintas.

**Letterboxd y Backloggd** se leen de sus RSS, que solo traen lo más reciente (en Backloggd, las últimas 20 reseñas). El historial completo viene del ZIP y del JSON. Si un juego ya venía del JSON, se reutiliza sin duplicarlo.

**Goodreads** apagó sus RSS en octubre de 2026, así que se lee el widget público de la estantería *read*, con los últimos 100 libros y estos límites:

- **Fecha:** el widget no la trae; un libro nuevo queda con el día en que se detectó.
- **Reseñas largas:** llegan cortadas (unos 240 caracteres). Si la completa ya vino del CSV, no se pisa.
- **Spoilers:** el widget no avisa. Si la reseña contiene la palabra "spoiler", se oculta sola.

Para esconder un libro sin reseña, agrega su *Book Id* a `HIDDEN` en `lib/goodreads.js`.

## 9. Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Página en tu computador |
| `npm run build` y `npm start` | Versión de producción |
| `npm run import -- archivo.zip` | Historial de Letterboxd |
| `npm run rss` | Lo más reciente de Letterboxd |
| `npm run backloggd` | Historial de Backloggd (`data/backloggd.json`) |
| `npm run backloggd-rss` | Últimas reseñas de Backloggd (acepta otro usuario: `-- usuario`) |
| `npm run goodreads` | CSV de Goodreads (`-- --dry-run` para probar) |
| `npm run goodreads-widget` | Últimos libros de Goodreads |
| `npm run aoty` | Páginas de `data/aoty/` (`-- --dry-run` para probar) |
| `npm run posters` | Todas las imágenes que falten (`-- film`, `game`, `album` o `book` para un solo tipo) |
| `npm run migrate:comments` | Migración 003 (comentarios) |
| `npm run migrate:sync` | Migración 005 (panel) |
| `npm run sync:reset` | Borra la contraseña y las sesiones del panel |

Los que leen o cambian datos usan la base de tu `.env`.

## 10. Problemas comunes

**Panel**

- **"Panel sin activar":** el mensaje dice qué falta. Si es `SETUP_TOKEN`, revisa que tenga 32 caracteres o más y vuelve a desplegar.
- **"No se pudo entrar" con la contraseña correcta:** tras varios fallos hay una espera de hasta 1 hora. También puedes usar `npm run sync:reset`.
- **"No lo reconozco" al subir un archivo:** en AOTY guarda la página como *solo HTML*, no como "página completa".
- **Borré algo y no vuelve a importarse:** está en *Bloqueadas*.

**Datos**

- **`npm run import` parece colgado:** hace varias consultas por fila. Mira el contador o la tabla `entry` en Supabase.
- **Faltan pósters de películas:** revisa que `TMDB_TOKEN` no esté vacío. `npm run posters` imprime qué títulos no encontró.
- **Faltan carátulas de algunos discos:** se emparejan por texto con MusicBrainz y puede fallar con nombres raros o símbolos.
- **Las carátulas de discos cargan más lento:** Cover Art Archive redirige a los servidores de Internet Archive, más lentos que las CDN de TMDB e IGDB.
- **Error de conexión a la base:** usa la URL de *Session pooler* y una contraseña sin caracteres especiales.
- **Quiero empezar de cero:** en el SQL Editor ejecuta `truncate comment, entry, work restart identity;` y repite la sección 5. Borra **todas** las reseñas y los comentarios.

## 11. Cómo está hecho

```
app/
├── page.js             portada: filtros, buscador y lista
├── resena/[id]/        detalle de una reseña y comentarios
├── sync/               panel privado
└── api/sync/           ruta del cron diario
lib/
├── sync.js             RSS de Letterboxd y Backloggd, y turnos de sincronización
├── goodreads-widget.js widget de Goodreads
├── import.js           vista previa y guardado de Goodreads (CSV) y AOTY (HTML)
├── save.js             guarda una reseña sin duplicarla
├── blocked.js          obras borradas que no deben volver
├── library.js          lista, borrado y bloqueos del panel
├── auth.js             contraseña, sesiones y límite de intentos
└── covers.js           portadas en tandas
db/                     esquema y migraciones
scripts/                comandos de la terminal
```

Cada obra es una fila de `work`, y cada reseña o nota, una de `entry`. Los datos originales quedan en `raw_item`. El panel y los scripts comparten el mismo código de `lib/`, así que siguen las mismas reglas.

## Créditos y atribución

This product uses the TMDB API but is not endorsed or certified by TMDB. Datos de juegos: IGDB. Carátulas de discos: MusicBrainz y Cover Art Archive. Portadas de libros: Open Library.
