-- Esquema completo para una base nueva: incluye las migraciones 002 a 005.
create table work (
  id serial primary key,
  type text not null,
  title text not null,
  year int not null default 0,
  tmdb_id int,
  igdb_id int,
  poster_url text,
  constraint work_identity unique nulls not distinct (type, title, year, igdb_id)
);
create table entry (
  id serial primary key,
  work_id int not null references work(id),
  source text not null,
  entry_key text not null,
  rating numeric,
  rating_scale numeric not null default 5,
  review text,
  spoilers boolean not null default false,
  watched_on date,
  url text,
  unique (source, entry_key)
);
create table raw_item (
  source text not null,
  hash text not null,
  payload jsonb not null,
  imported_at timestamptz not null default now(),
  primary key (source, hash)
);
create table comment (
  id serial primary key,
  work_id int not null references work(id) on delete cascade,
  author_name text not null,
  author_color text not null default 'violet',
  author_animal text not null default 'rabbit',
  body text not null,
  created_at timestamptz not null default now()
);
create index idx_comment_work_created on comment (work_id, created_at desc);
create table sync_state (
  name text primary key,
  last_run timestamptz not null default now()
);

-- Panel privado /sync (db/migrate_005.sql)

-- Un solo administrador: la clave primaria y el check no permiten una segunda fila.
create table sync_admin (
  id smallint primary key default 1 check (id = 1),
  password_hash text not null,
  created_at timestamptz not null default now()
);

-- Solo se guarda el hash del token; si se borra el administrador, caen sus sesiones.
create table sync_session (
  token_hash text primary key,
  admin_id smallint not null default 1 references sync_admin(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table sync_attempt (
  ip_hash text primary key,
  failures int not null default 0,
  last_at timestamptz not null default now(),
  blocked_until timestamptz
);

-- Obras borradas desde el panel: las sincronizaciones no las vuelven a crear.
create table blocked_work (
  id serial primary key,
  type text not null,
  title text not null,
  title_key text not null,
  years int[] not null default '{0}',
  created_at timestamptz not null default now()
);
create index idx_blocked_work_title on blocked_work (type, title_key);

create table blocked_key (
  source text not null,
  entry_key text not null,
  blocked_id int not null references blocked_work(id) on delete cascade,
  primary key (source, entry_key)
);

-- RLS sin políticas: la API pública de Supabase no puede leerlas ni escribirlas.
-- La página se conecta como dueña de las tablas, así que no le afecta.
alter table sync_admin enable row level security;
alter table sync_session enable row level security;
alter table sync_attempt enable row level security;
alter table blocked_work enable row level security;
alter table blocked_key enable row level security;
