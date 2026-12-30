# 🐇 BunnyHub

[Versión en español](README.md)

A personal entertainment hub: a single page with what you've watched, played, listened to and read, with your review, your rating and the poster or cover art.

**[See it live](https://bunnyhub-ten.vercel.app/)**

![Next.js](https://img.shields.io/badge/Next.js_16-React_19-000000) ![Node.js](https://img.shields.io/badge/Node.js-20-339933) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase-336791) ![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000)

| | |
|---|---|
| ![BunnyHub 1](https://bunnybraixen.github.io/img/b1.png) | ![BunnyHub 2](https://bunnybraixen.github.io/img/b2.png) |

## What it does

- **Brings everything into one place**, with filters by type, search and pagination.
- **Updates itself** with what's new on Letterboxd, Backloggd and Goodreads.
- **Comments** on every review, with a name, an animal and a color, no account needed.
- **Spoilers stay hidden** until someone chooses to see them.
- **Private panel at `/sync`** to upload history, find covers and delete works from the browser, without using the terminal.
- **Light and dark theme**, following the device.

| | Source | What it brings in | How it updates |
|---|---|---|---|
| 🎬 Movies | Letterboxd (RSS + ZIP) | Only the ones with a review | Automatic |
| 🎮 Games | Backloggd (RSS + JSON) | Only the ones with a review | Automatic |
| 📚 Books | Goodreads (widget + CSV) | Books read, with or without a review | Automatic, or CSV in `/sync` |
| 🎵 Albums | Album of the Year (saved HTML) | Ratings and reviews, merged per album | HTML in `/sync` |

**Tech:** Next.js 16, React 19, Node.js, PostgreSQL on Supabase and deployment on Vercel. Images from TMDB (movies), IGDB (games), MusicBrainz and Cover Art Archive (albums) and Open Library (books).

## Contents

1. [Installation](#1-installation)
2. [Database](#2-database)
3. [Keys (`.env`)](#3-keys-env)
4. [Your files](#4-your-files)
5. [Loading the data for the first time](#5-loading-the-data-for-the-first-time)
6. [Deploying to Vercel](#6-deploying-to-vercel)
7. [Private panel (`/sync`)](#7-private-panel-sync)
8. [Keeping it up to date](#8-keeping-it-up-to-date)
9. [Commands](#9-commands)
10. [Common problems](#10-common-problems)
11. [How it's built](#11-how-its-built)

---

## 1. Installation

You need **Git**, **Node.js 20.9 or newer** (on Linux without admin rights, use [nvm](https://github.com/nvm-sh/nvm)) and a **PostgreSQL 15 or newer** database. The simplest option is a free project on [Supabase](https://supabase.com).

```bash
git clone https://github.com/bunnybraixen/bunnyhub.git
cd bunnyhub
npm install
```

## 2. Database

**New database**

1. In Supabase, create a project and save the password (letters and numbers only is best).
2. Open the **SQL Editor** and run the contents of `db/schema.sql`. It already includes every migration.
3. Click **Connect** and copy the **Session pooler** URL.

**Existing database:** don't run `schema.sql` again. Run only what you're missing; these three can be run more than once and don't delete data:

| File | Adds |
|---|---|
| `db/migrate_003.sql` | Comments |
| `db/migrate_004.sql` | Record of the last sync (it's also created automatically) |
| `db/migrate_005.sql` | Private panel `/sync` |

> ⚠️ **Don't run `db/migrate_002.sql` on a database with data:** it's meant to empty the reviews.

## 3. Keys (`.env`)

```bash
cp .env.example .env
```

Open `.env` and fill in:

| Variable | Where it comes from | Also in Vercel? |
|---|---|---|
| `DATABASE_URL` | The Supabase Session pooler URL, with your password | Yes |
| `LETTERBOXD_USER` | Your Letterboxd username | Yes |
| `BACKLOGGD_USER` | Your Backloggd username | Yes |
| `GOODREADS_USER` | The number in your Goodreads profile URL (the profile must be public) | Yes |
| `SETUP_TOKEN` | A code you generate to create the panel password ([section 7](#7-private-panel-sync)) | Yes |
| `TMDB_TOKEN` | [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api) → *API Read Access Token* | Optional: posters for new movies |
| `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET` | An app at [dev.twitch.tv/console/apps](https://dev.twitch.tv/console/apps) (requires two-step verification) | No |
| `CRON_SECRET` | Another random code, only for Vercel | Optional: the daily cron always syncs |

> If the three usernames are missing in your copy, BunnyBraixen's are used and you'll see their reviews.

`.env` and the `data/` folder are in `.gitignore`: **they are never uploaded to GitHub**.

## 4. Your files

- **Letterboxd (ZIP):** Settings → *Import & Export* → *Export your data*.
- **Backloggd (JSON):** your Backloggd export.
- **Goodreads (CSV):** in a browser, not the app, open `goodreads.com/review/import` → *Export Library* and wait for the link with the date.
- **Album of the Year (HTML):** open each page and save it with **Ctrl+S** as *HTML only*, with a different name each time:
  - **Ratings:** `https://www.albumoftheyear.org/user/YOUR_USERNAME/ratings/`, then `/ratings/2/`, `/ratings/3/`, etc.
  - **Reviews:** `https://www.albumoftheyear.org/user/YOUR_USERNAME/reviews/`, then `/reviews/2/`, `/reviews/3/`, etc.

If an album is on both pages, it shows up only once, with its rating and its review.

> ⚠️ [AOTY's terms](https://www.albumoftheyear.org/terms-of-use/) prohibit bot access and collecting reviews or ratings to use outside the site. That's why the pages are saved **by hand**, with no script that visits the site. Use it at your own discretion and consider asking them for permission.

Goodreads and AOTY can be uploaded from the [panel](#7-private-panel-sync). To load everything from the terminal, arrange the files like this:

```
data/
├── letterboxd.zip
├── backloggd.json
├── goodreads_library_export.csv
└── aoty/
    ├── reviews1.html, reviews2.html…
    └── ratings1.html, ratings2.html…
```

## 5. Loading the data for the first time

```bash
npm run import -- data/letterboxd.zip   # Letterboxd history
npm run rss                             # latest from Letterboxd
npm run backloggd                       # game history
npm run backloggd-rss                   # latest Backloggd reviews
npm run goodreads                       # books read
npm run aoty                            # albums
npm run posters                         # all posters, album art and book covers
```

You can repeat any step: **data isn't duplicated** and comments aren't lost. `npm run goodreads -- --dry-run` and `npm run aoty -- --dry-run` show the result without saving anything.

To see the page on your computer:

```bash
npm run dev
```

Open http://localhost:3000.

## 6. Deploying to Vercel

The site reads the database on every visit, so **it doesn't work on GitHub Pages**. With [Vercel](https://vercel.com) (Hobby plan, free):

1. Push your copy to your own GitHub repository.
2. At [vercel.com/new](https://vercel.com/new), import that repository.
3. Under *Environment Variables*, add the variables marked in [section 3](#3-keys-env).
4. Click **Deploy**.

If you change a variable later, deploy again for it to take effect. Keep in mind that what you publish is visible to everyone.

## 7. Private panel (`/sync`)

| Upload history | Delete works |
|---|---|
| ![Preview of an import](docs/panel-subir.png) | ![Delete confirmation](docs/panel-borrar.png) |

### Turning it on

1. Run `db/migrate_005.sql` in Supabase (a new database already includes it).
2. Generate a code and don't share it:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

3. Save it in Vercel as `SETUP_TOKEN` (at least 32 characters) and deploy again.
4. Open `/sync` on your site, enter the code and create a password of at least 12 characters.

There can only be one administrator. Once it's created, that screen doesn't appear again.

### Sync now

Checks Letterboxd, Backloggd and Goodreads right away, without waiting the 15 minutes, and shows what's new or which source failed. It only sees what each site has already published in its RSS or widget.

### Upload history

Choose the Goodreads CSV or the AOTY HTML pages (several at once, up to 20 files and 2 MB in total). The panel recognizes the source, shows what's new, what changes, what's skipped and what has errors, and **only saves when you confirm**. The files aren't stored.

- **Goodreads:** the CSV takes priority over what's stored. Private notes are never imported.
- **AOTY:** adds and updates by album ID. If you upload only the ratings, it keeps the reviews you already had. For new items, the first pages of each list are usually enough.

### Find covers

Fills in albums and books with no image, in small batches. MusicBrainz allows one request per second, so with many albums it takes a while: leave the page open.

### Delete permanently

Deletes the work along with its entries, comments and original data, and **blocks** it so that no sync or import creates it again.

- The block uses the type, title and year: a remake from another year isn't blocked.
- If the year isn't known, as with albums, the title is enough.
- Under **Blocked** you can allow it again. It will come back when its source brings it in again.

### Forgot the password?

From your computer, with your `.env`:

```bash
npm run sync:reset
```

It deletes the password and closes every session, without touching the reviews. Then go to `/sync` and create a new one with the `SETUP_TOKEN`.

### Security

- Password hashed with scrypt and a unique salt; it's never stored in plain text.
- 7-day sessions, stored only as a hash, in an `HttpOnly`, `Secure` and `SameSite=Strict` cookie.
- After 5 failed attempts you have to wait, longer each time, up to 1 hour. The IP is stored only as a hash.
- Every action checks the session and the origin on the server.
- `/sync` isn't indexed, isn't cached and can't be embedded in other sites.
- The panel's tables have RLS enabled with no policies: Supabase's public API can't read them.

> The `work`, `entry`, `raw_item`, `comment` and `sync_state` tables don't enable RLS in this project. If you use Supabase, check under *Advisors* whether they're exposed through its API.

## 8. Keeping it up to date

| I want to add… | I do this |
|---|---|
| New movies, games or books | Nothing: they arrive on their own |
| Albums | Save the AOTY pages and upload them in `/sync` |
| Dates, long reviews or book spoilers | Upload a new Goodreads CSV in `/sync` |
| Album and book covers | `/sync` → *Find covers* |
| Movie and game posters | `npm run posters` |
| Lots of movies, or old changes | `npm run import` with a new ZIP |
| All my games | `npm run backloggd` with a new JSON |
| Delete something for good | `/sync` → *Delete* |

### Automatic sync

- **On every visit:** after showing the page it checks the sources, at most once every 15 minutes. New items appear when you reload.
- **Once a day:** the cron in `vercel.json` calls `/api/sync` at 11:00 UTC, even if nobody visits.

`/api/sync` is the cron route and `/sync` is the panel: they're different things.

**Letterboxd and Backloggd** are read from their RSS feeds, which only include the most recent items (on Backloggd, the last 20 reviews). The full history comes from the ZIP and the JSON. If a game already came from the JSON, it's reused without duplicating it.

**Goodreads** shut down its RSS feeds in October 2026, so the public widget of the *read* shelf is used instead, with the last 100 books and these limits:

- **Date:** the widget doesn't include it; a new book gets the day it was detected.
- **Long reviews:** they arrive cut off (about 240 characters). If the full one already came from the CSV, it isn't overwritten.
- **Spoilers:** the widget doesn't flag them. If the review contains the word "spoiler", it's hidden automatically.

To hide a book with no review, add its *Book Id* to `HIDDEN` in `lib/goodreads.js`.

## 9. Commands

| Command | What it does |
|---|---|
| `npm run dev` | The page on your computer |
| `npm run build` and `npm start` | Production build |
| `npm run import -- file.zip` | Letterboxd history |
| `npm run rss` | Latest from Letterboxd |
| `npm run backloggd` | Backloggd history (`data/backloggd.json`) |
| `npm run backloggd-rss` | Latest Backloggd reviews (accepts another user: `-- username`) |
| `npm run goodreads` | Goodreads CSV (`-- --dry-run` to test) |
| `npm run goodreads-widget` | Latest Goodreads books |
| `npm run aoty` | Pages in `data/aoty/` (`-- --dry-run` to test) |
| `npm run posters` | Every missing image (`-- film`, `game`, `album` or `book` for a single type) |
| `npm run migrate:comments` | Migration 003 (comments) |
| `npm run migrate:sync` | Migration 005 (panel) |
| `npm run sync:reset` | Deletes the panel password and sessions |

The ones that read or change data use the database in your `.env`.

## 10. Common problems

**Panel**

- **"Panel sin activar" (panel not turned on):** the message says what's missing. If it's `SETUP_TOKEN`, check that it has 32 or more characters and deploy again.
- **"No se pudo entrar" (couldn't sign in) with the right password:** after several failures there's a wait of up to 1 hour. You can also use `npm run sync:reset`.
- **"No lo reconozco" (not recognized) when uploading a file:** on AOTY, save the page as *HTML only*, not as "complete page".
- **I deleted something and it won't import again:** it's under *Blocked*.

**Data**

- **`npm run import` looks stuck:** it runs several queries per row. Watch the counter or the `entry` table in Supabase.
- **Movie posters are missing:** check that `TMDB_TOKEN` isn't empty. `npm run posters` prints the titles it couldn't find.
- **Some album covers are missing:** they're matched by text with MusicBrainz, which can fail with unusual names or symbols.
- **Album covers load more slowly:** Cover Art Archive redirects to Internet Archive's servers, which are slower than the TMDB and IGDB CDNs.
- **Database connection error:** use the *Session pooler* URL and a password with no special characters.
- **I want to start from scratch:** in the SQL Editor run `truncate comment, entry, work restart identity;` and repeat section 5. It deletes **all** reviews and comments.

## 11. How it's built

```
app/
├── page.js             home page: filters, search and list
├── resena/[id]/        review details and comments
├── sync/               private panel
└── api/sync/           daily cron route
lib/
├── sync.js             Letterboxd and Backloggd RSS, and sync turns
├── goodreads-widget.js Goodreads widget
├── import.js           preview and saving of Goodreads (CSV) and AOTY (HTML)
├── save.js             saves a review without duplicating it
├── blocked.js          deleted works that must not come back
├── library.js          panel list, deletion and blocks
├── auth.js             password, sessions and attempt limit
└── covers.js           covers in batches
db/                     schema and migrations
scripts/                terminal commands
```

Each work is a row in `work`, and each review or rating is a row in `entry`. The original data is kept in `raw_item`. The panel and the scripts share the same code in `lib/`, so they follow the same rules.

## Credits and attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. Game data: IGDB. Album covers: MusicBrainz and Cover Art Archive. Book covers: Open Library.
