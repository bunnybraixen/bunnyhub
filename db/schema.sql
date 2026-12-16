create table work (
  id serial primary key,
  type text not null,
  title text not null,
  year int not null default 0,
  tmdb_id int,
  unique (type, title, year)
);
create table entry (
  id serial primary key,
  work_id int not null references work(id),
  source text not null,
  entry_key text not null,
  rating numeric,
  rating_scale numeric not null default 5,
  review text,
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
