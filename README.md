# BunnyHub

Hub personal de entretenimiento: una sola página con lo que he visto, jugado y escuchado, con mi reseña, mi nota y el póster o la carátula.

| | Fuente | Qué trae |
|---|---|---|
| 🎬 Películas | Letterboxd (ZIP + RSS) | Solo las que tienen reseña |
| 🎮 Juegos | Backloggd (JSON) | Solo los que tienen reseña |
| 🎵 Discos | Album of the Year (HTML guardados) | Reseñas y notas, unidas por disco |

Pósters: TMDB (películas) e IGDB (juegos). Carátulas de discos: MusicBrainz y Cover Art Archive.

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
| `TMDB_TOKEN` | [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api) → *API Read Access Token* |
| `IGDB_CLIENT_ID` y `IGDB_CLIENT_SECRET` | Una app en [dev.twitch.tv/console/apps](https://dev.twitch.tv/console/apps) (requiere verificación en dos pasos) |

`.env` y la carpeta `data/` están en `.gitignore`: **nunca se suben a GitHub**.

## 5. Tus archivos (carpeta `data/`)

```
data/
├── letterboxd.zip      ← exportación de Letterboxd
├── backloggd.json      ← exportación de Backloggd
└── aoty/               ← páginas de Album of the Year guardadas
    ├── reviews1.html … reviews6.html
    └── ratings1.html … ratings7.html
```

**Letterboxd:** Configuración → *Import & Export* → *Export your data*. Deja el ZIP como `data/letterboxd.zip`.

**Backloggd:** guarda tu JSON como `data/backloggd.json`.

**Album of the Year:** abre cada página en el navegador y guárdala con **Ctrl+S** (*solo HTML*), con un nombre distinto cada una:

- `https://www.albumoftheyear.org/user/TU_USUARIO/reviews/` y `/reviews/2/`, `/3/`, etc.
- `https://www.albumoftheyear.org/user/TU_USUARIO/ratings/` y `/ratings/2/`, `/3/`, etc.

Si un disco está en ambas, aparece una sola vez con su reseña. Si solo tiene nota, aparece con la nota.

> ⚠️ Los [términos de AOTY](https://www.albumoftheyear.org/terms-of-use/) prohíben el acceso con bots y recopilar reseñas o notas para usarlas fuera del sitio. Por eso las páginas se guardan **a mano**, sin ningún script que entre al sitio. Úsalo bajo tu propio criterio y considera pedirles permiso.

## 6. Cargar los datos

Ejecuta una vez, en este orden:

```bash
npm run import -- data/letterboxd.zip   # historial de Letterboxd
npm run rss                             # lo más reciente de Letterboxd
npm run backloggd                       # juegos
node --env-file=.env scripts/aoty.js    # discos (lee data/aoty/*.html)
npm run posters                         # pósters de películas y juegos
npm run posters -- album                # carátulas de discos
```

Cada paso muestra su avance. Puedes repetirlos sin miedo: **no se duplican datos**. La excepción es AOTY, que reconstruye todos los discos desde los HTML en cada ejecución, y por eso conviene volver a lanzar las carátulas después.

### Todo en un solo comando

```bash
npm run import -- data/letterboxd.zip && npm run rss && npm run backloggd && node --env-file=.env scripts/aoty.js && npm run posters && npm run posters -- album
```

## 7. Ver la página

```bash
npm run dev
```

Abre http://localhost:3000. Los botones de arriba filtran entre 🎬 películas, 🎮 juegos y 🎵 discos.

## 8. Actualizar más adelante

| Quiero agregar… | Hago esto |
|---|---|
| Películas nuevas | `npm run rss` (trae las más recientes) |
| Muchas películas, o cambios antiguos | Descargar un ZIP nuevo e importarlo |
| Juegos | Exportar un JSON nuevo y `npm run backloggd` |
| Discos | Guardar de nuevo las páginas de AOTY y ejecutar el paso de discos |
| Los pósters que falten | `npm run posters` |

## 9. Problemas comunes

- **`npm run import` parece colgado:** no lo está; hace varias consultas por fila. Mira el contador o revisa la tabla `entry` en Supabase.
- **Faltan pósters de películas:** revisa que `TMDB_TOKEN` no esté vacío. `npm run posters` imprime qué títulos no encontró.
- **Una página de AOTY da 0 resultados:** guárdala de nuevo como *solo HTML*, no como "página completa".
- **Quiero empezar de cero:** en el SQL Editor de Supabase ejecuta `truncate entry, work restart identity;` y repite el paso 6.
- **Error de conexión a la base:** revisa que uses la URL de *Session pooler* y que la contraseña no tenga caracteres especiales.

## 10. Subir cambios a GitHub

```bash
git add .
git commit -m "Describe el cambio"
git push
```

## Créditos y atribución

This product uses the TMDB API but is not endorsed or certified by TMDB. Datos de juegos: IGDB. Carátulas de discos: MusicBrainz y Cover Art Archive.
