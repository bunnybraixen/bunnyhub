import Form from 'next/form';
import Link from 'next/link';
import { MIN_PASSWORD, adminState, setupEnabled } from '../../lib/auth.js';
import { countMissingCovers } from '../../lib/covers.js';
import { listBlocked, listWorks } from '../../lib/library.js';
import { TYPE_META } from '../../lib/reviews.js';
import { signOut, signOutEverywhere } from './actions.js';
import AccessForm from './AccessForm.js';
import CoverButton from './CoverButton.js';
import DeleteButton from './DeleteButton.js';
import ImportPanel from './ImportPanel.js';
import SyncButton from './SyncButton.js';
import UnblockButton from './UnblockButton.js';
import { hasSession } from './session.js';

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // también vale para las acciones de esta página

export const metadata = {
  title: 'Panel — BunnyHub',
  description: null,
  robots: { index: false, follow: false },
};

const TABS = [['', 'Subir'], ['borrar', 'Borrar'], ['bloqueadas', 'Bloqueadas']];
const TYPES = [['', 'Todo'], ...Object.entries(TYPE_META).map(([id, m]) => [id, m.label])];

function buildHref({ vista = '', tipo = '', q = '', pagina = 1 }) {
  const params = new URLSearchParams();
  if (vista) params.set('vista', vista);
  if (tipo) params.set('tipo', tipo);
  if (q) params.set('q', q);
  if (pagina > 1) params.set('pagina', String(pagina));
  const qs = params.toString();
  return qs ? `/sync?${qs}` : '/sync';
}

const one = v => (Array.isArray(v) ? v[0] : v) ?? '';

function Shell({ children }) {
  return (
    <main className="page-shell">
      <div className="detail-topbar">
        <Link href="/" className="back-link">← Volver a reseñas</Link>
        <span className="brand-mini">
          <span aria-hidden="true">🐇</span>
          <span>Panel privado</span>
        </span>
      </div>
      {children}
    </main>
  );
}

async function Access() {
  const state = await adminState();
  if (state === 'missing' || (state === 'setup' && !setupEnabled())) {
    return (
      <section className="comments-section sync-access">
        <h1 className="sync-title">Panel sin activar</h1>
        <p className="sync-note">
          {state === 'missing'
            ? 'Falta ejecutar la migración db/migrate_005.sql en la base de datos.'
            : 'Falta la variable SETUP_TOKEN (32 caracteres o más). Sin ella no se puede crear la contraseña.'}
        </p>
      </section>
    );
  }
  return <AccessForm mode={state === 'setup' ? 'setup' : 'login'} minLength={MIN_PASSWORD} />;
}

async function DeleteTab({ tipo, q, pagina }) {
  const { rows, total, pages, current } = await listWorks({ type: tipo, query: q, page: pagina });
  const href = extra => buildHref({ vista: 'borrar', tipo, q, ...extra });
  return (
    <section className="comments-section">
      <div className="comments-header">
        <h2>Borrar permanentemente</h2>
        <span className="comments-count-pill">{total}</span>
      </div>
      <Form action="/sync" className="search-form" role="search">
        <input type="hidden" name="vista" value="borrar" />
        {tipo && <input type="hidden" name="tipo" value={tipo} />}
        <input key={q} type="search" name="q" defaultValue={q} className="text-input"
          placeholder="Buscar por título, artista o autor..." aria-label="Buscar por título, artista o autor" />
        <button type="submit" className="search-submit">Buscar</button>
      </Form>
      <nav className="filters" aria-label="Filtrar por tipo">
        {TYPES.map(([id, label]) => (
          <Link key={id || 'all'} href={href({ tipo: id })} prefetch={false}
            className={`filter-pill${tipo === id ? ' is-active' : ''}`} aria-current={tipo === id ? 'page' : undefined}>
            {id && <span aria-hidden="true">{TYPE_META[id].icon}</span>}
            <span>{label}</span>
          </Link>
        ))}
      </nav>
      {rows.length ? (
        <ul className="sync-list">
          {rows.map(w => (
            <li key={w.id} className="sync-row">
              <span className="sync-row-text">
                <strong>{TYPE_META[w.type]?.icon} {w.title}</strong>
                <small>
                  {w.year > 0 ? `${w.year} · ` : ''}
                  {w.entries} {w.entries === 1 ? 'entrada' : 'entradas'} · {w.comments} {w.comments === 1 ? 'comentario' : 'comentarios'}
                </small>
              </span>
              <DeleteButton id={w.id} title={w.year > 0 ? `${w.title} (${w.year})` : w.title} comments={w.comments} />
            </li>
          ))}
        </ul>
      ) : <p className="comments-empty">No hay obras que coincidan.</p>}
      {pages > 1 && (
        <nav className="pagination" aria-label="Paginación">
          {current > 1
            ? <Link className="page-btn page-nav" prefetch={false} href={href({ pagina: current - 1 })}>← Anterior</Link>
            : <span className="page-btn page-nav is-disabled" aria-disabled="true">← Anterior</span>}
          <span className="page-indicator">Página {current} de {pages}</span>
          {current < pages
            ? <Link className="page-btn page-nav" prefetch={false} href={href({ pagina: current + 1 })}>Siguiente →</Link>
            : <span className="page-btn page-nav is-disabled" aria-disabled="true">Siguiente →</span>}
        </nav>
      )}
    </section>
  );
}

async function BlockedTab() {
  const rows = await listBlocked();
  return (
    <section className="comments-section">
      <div className="comments-header">
        <h2>Bloqueadas</h2>
        <span className="comments-count-pill">{rows.length}</span>
      </div>
      <p className="sync-note">
        Lo que borraste no vuelve con las sincronizaciones ni al importar. Si lo permites de nuevo,
        aparecerá cuando su fuente lo traiga otra vez.
      </p>
      {rows.length ? (
        <ul className="sync-list">
          {rows.map(b => (
            <li key={b.id} className="sync-row">
              <span className="sync-row-text">
                <strong>{TYPE_META[b.type]?.icon} {b.title}</strong>
                <small>{b.years.includes(0) ? 'Sin año: bloquea cualquier año' : b.years.join(', ')} · Borrada el {b.day}</small>
              </span>
              <UnblockButton id={b.id} title={b.title} />
            </li>
          ))}
        </ul>
      ) : <p className="comments-empty">No hay obras bloqueadas.</p>}
    </section>
  );
}

export default async function SyncPage({ searchParams }) {
  if (!(await hasSession())) return <Shell><Access /></Shell>;

  const sp = await searchParams;
  const vista = TABS.some(([id]) => id === one(sp?.vista)) ? one(sp?.vista) : '';
  const tipo = Object.hasOwn(TYPE_META, one(sp?.tipo)) ? one(sp?.tipo) : '';
  const q = one(sp?.q).replaceAll('\0', '').trim().slice(0, 200);
  const page = Number.parseInt(one(sp?.pagina), 10);
  const pagina = page >= 1 && page < 1e6 ? page : 1;

  return (
    <Shell>
      <header className="hero">
        <h1>Panel</h1>
        <nav className="filters" aria-label="Secciones del panel">
          {TABS.map(([id, label]) => (
            <Link key={id || 'subir'} href={buildHref({ vista: id })} prefetch={false}
              className={`filter-pill${vista === id ? ' is-active' : ''}`} aria-current={vista === id ? 'page' : undefined}>
              {label}
            </Link>
          ))}
        </nav>
      </header>

      {vista === '' && (
        <>
          <SyncButton />
          <ImportPanel />
          <CoverButton missing={await countMissingCovers()} />
        </>
      )}
      {vista === 'borrar' && <DeleteTab tipo={tipo} q={q} pagina={pagina} />}
      {vista === 'bloqueadas' && <BlockedTab />}

      <footer className="site-footer sync-actions">
        <form action={signOut}><button className="ghost-btn">Cerrar sesión</button></form>
        <form action={signOutEverywhere}><button className="ghost-btn">Cerrar todas las sesiones</button></form>
      </footer>
    </Shell>
  );
}
