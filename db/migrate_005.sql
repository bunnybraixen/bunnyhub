-- Panel privado /sync: administrador, sesiones, intentos y obras bloqueadas.
-- Se puede ejecutar más de una vez. No modifica ni borra tablas existentes.
-- Un solo administrador: la clave primaria y el check no permiten una segunda fila.
create table if not exists sync_admin (
  id smallint primary key default 1 check (id = 1),
  password_hash text not null,
  created_at timestamptz not null default now()
);

-- Solo se guarda el hash del token; si se borra el administrador, caen sus sesiones.
create table if not exists sync_session (
  token_hash text primary key,
  admin_id smallint not null default 1 references sync_admin(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table if not exists sync_attempt (
  ip_hash text primary key,
  failures int not null default 0,
  last_at timestamptz not null default now(),
  blocked_until timestamptz
);

-- Obras borradas desde el panel: las sincronizaciones no las vuelven a crear.
create table if not exists blocked_work (
  id serial primary key,
  type text not null,
  title text not null,
  title_key text not null,
  years int[] not null default '{0}',
  created_at timestamptz not null default now()
);
create index if not exists idx_blocked_work_title on blocked_work (type, title_key);

create table if not exists blocked_key (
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
