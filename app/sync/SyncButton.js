'use client';

import { useState } from 'react';
import { SOURCE_LABELS } from '../../lib/reviews.js';
import { syncNow } from './actions.js';

const SOURCES = ['letterboxd', 'backloggd', 'goodreads'];

function describe({ read, added }) {
  if (!added.length) return `Sin novedades (${read} revisadas)`;
  const titles = added.slice(0, 10).map(a => (a.visible ? a.title : `${a.title} (sin reseña, no se muestra)`));
  if (added.length > 10) titles.push(`y ${added.length - 10} más`);
  return `${added.length} ${added.length === 1 ? 'nueva' : 'nuevas'}: ${titles.join(', ')}`;
}

export default function SyncButton() {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState({});

  async function start() {
    setRunning(true);
    setResults({});
    for (const name of SOURCES) {
      const show = (text, status) => setResults(r => ({ ...r, [name]: { text, status } }));
      show('Revisando...');
      try {
        const result = await syncNow(name);
        if (result?.ok) show(describe(result), result.added.length ? 'new' : 'same');
        else show(result?.error ?? 'No se pudo leer.', 'error');
        if (result?.denied) break;
      } catch {
        show('Se cortó la conexión. Intenta de nuevo.', 'error');
      }
    }
    setRunning(false);
  }

  return (
    <section className="comments-section">
      <div className="comments-header">
        <h2>Sincronizar ahora</h2>
      </div>
      <p className="sync-note">
        Revisa Letterboxd, Backloggd y Goodreads sin esperar los 15 minutos de la sincronización automática.
      </p>
      <div className="form-actions sync-actions">
        <button type="button" className="submit-btn" disabled={running} onClick={start}>
          {running ? 'Sincronizando...' : 'Sincronizar'}
        </button>
      </div>
      <ul className="sync-list" role="status">
        {SOURCES.filter(name => results[name]).map(name => (
          <li key={name} className="sync-row">
            <span className="sync-row-text">
              <strong>{SOURCE_LABELS[name]}</strong>
              <small>{results[name].text}</small>
            </span>
            {results[name].status === 'new' && <span className="sync-tag is-new">Nuevo</span>}
            {results[name].status === 'error' && <span className="sync-tag is-error">Error</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
