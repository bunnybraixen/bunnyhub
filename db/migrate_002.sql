alter table work add column if not exists poster_url text;
alter table work add column if not exists igdb_id int;
alter table entry add column if not exists spoilers boolean not null default false;
alter table work drop constraint if exists work_type_title_year_key;
alter table work drop constraint if exists work_identity;
alter table work add constraint work_identity unique nulls not distinct (type, title, year, igdb_id);
-- Vacía los datos para eliminar duplicados; se vuelven a importar.
truncate entry, work restart identity;
