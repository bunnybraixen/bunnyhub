-- Registro de la última sincronización automática (RSS de Letterboxd y Backloggd).
-- La app también la crea sola la primera vez que sincroniza.
create table if not exists sync_state (
  name text primary key,
  last_run timestamptz not null default now()
);
