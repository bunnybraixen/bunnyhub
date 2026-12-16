# BunnyHub

Hub personal de entretenimiento. Fase 1: películas desde Letterboxd.

## Requisitos
Node.js 20.9 o superior, Git y Docker Desktop.

## Levantar en local
1. `cp .env.example .env` (en PowerShell: `copy .env.example .env`) y pon tu usuario.
2. `docker compose up -d`
3. `npm install`
4. Copia tu export de Letterboxd a `data/` y ejecuta `npm run import -- data/archivo.zip`
5. `npm run rss`
6. `npm run dev` y abre http://localhost:3000

Para borrar la base y empezar de cero: `docker compose down -v`
# bunnyhub
