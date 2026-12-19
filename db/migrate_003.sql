create table if not exists comment (
  id serial primary key,
  work_id int not null references work(id) on delete cascade,
  author_name text not null,
  author_color text not null default 'violet',
  author_animal text not null default 'rabbit',
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_comment_work_created on comment (work_id, created_at desc);
