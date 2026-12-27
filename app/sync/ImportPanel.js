'use client';

import { useRef, useState, useTransition } from 'react';
import { confirmImport, previewImport } from './actions.js';

const MAX_BYTES = 2 * 1024 * 1024;

export default function ImportPanel() {
  const input = useRef(null);
  const [files, setFiles] = useState([]);
  const [preview, setPreview] = useState(null);
  const [message, setMessage] = useState(null);
  const [isPending, startTransition] = useTransition();

  // Los archivos se quedan en el navegador y se envían de nuevo al confirmar
  function formData(extra = {}) {
    const data = new FormData();
    for (const f of files) {
      data.append('files', f);
      data.append('saved_at', String(f.lastModified));
    }
    for (const [k, v] of Object.entries(extra)) data.append(k, v);
    return data;
  }

  function reset() {
    setFiles([]);
    setPreview(null);
    if (input.current) input.current.value = '';
  }

  function run(action, onDone) {
    setMessage(null);
    if (files.reduce((n, f) => n + f.size, 0) > MAX_BYTES) {
      setMessage({ error: true, text: 'Los archivos superan los 2 MB.' });
      return;
    }
    startTransition(async () => {
      try {
        const result = await action();
        if (result?.ok) onDone(result);
        else setMessage({ error: true, text: result?.error ?? 'No se pudo completar.' });
      } catch {
        setMessage({ error: true, text: 'No se pudo enviar. Recarga la página e intenta de nuevo.' });
      }
    });
  }

  const summary = preview?.summary;
  const toSave = summary?.toSave ?? 0;

  return (
    <section className="comments-section">
      <div className="comments-header"><h2>Subir historial</h2></div>
      <p className="sync-note">
        <strong>Goodreads:</strong> el CSV de <em>Export Library</em>. <strong>AOTY:</strong> tus páginas de
        {' '}<em>ratings</em> y <em>reviews</em> guardadas con Ctrl+S como “solo HTML”; puedes elegir varias a la vez.
        Máximo 2 MB en total. Los archivos no se guardan.
      </p>
      <div className="sync-form">
        <input ref={input} type="file" multiple accept=".csv,.html,.htm,text/csv,text/html" className="text-input"
          aria-label="Archivos de Goodreads o AOTY" disabled={isPending}
          onChange={e => { setFiles([...e.target.files]); setPreview(null); setMessage(null); }} />

        {!summary && (
          <div className="form-actions">
            <button type="button" className="submit-btn" disabled={isPending || !files.length}
              onClick={() => run(() => previewImport(formData()), setPreview)}>
              {isPending ? 'Revisando...' : 'Ver vista previa'}
            </button>
          </div>
        )}

        {summary && (
          <>
            <h3 className="sync-subtitle">Vista previa · {summary.source}</h3>
            {summary.pages.length > 0 && (
              <p className="sync-note">{summary.pages.map(p => `${p.name}: ${p.count} ${p.kind}`).join(' · ')}</p>
            )}
            <dl className="sync-counts">
              {Object.entries(summary.counts).map(([label, n]) => (
                <div key={label}><dt>{label}</dt><dd>{n}</dd></div>
              ))}
            </dl>
            {summary.counts.omitidos > 0 && (
              <p className="sync-note">
                Omitidos: {summary.detail.same} sin cambios, {summary.detail.blocked} bloqueados, {summary.detail.hidden} ocultos.
              </p>
            )}
            {summary.rows.length > 0 && (
              <ul className="sync-list sync-scroll">
                {summary.rows.map((r, i) => (
                  <li key={i} className="sync-row">
                    <span className="sync-row-text">
                      <strong>{r.title}</strong>
                      <small>
                        {[r.rating !== null && `Nota ${r.rating}`, r.review && 'con reseña', r.note].filter(Boolean).join(' · ')}
                      </small>
                    </span>
                    <span className={`sync-tag is-${r.status}`}>{r.label}</span>
                  </li>
                ))}
              </ul>
            )}
            {summary.more > 0 && <p className="sync-note">… y {summary.more} más.</p>}
            <div className="form-actions sync-actions">
              <button type="button" className="ghost-btn" disabled={isPending} onClick={reset}>Cancelar</button>
              <button type="button" className="submit-btn" disabled={isPending || !toSave}
                onClick={() => run(() => confirmImport(formData({ digest: preview.digest })), ({ summary: done }) => {
                  reset();
                  setMessage({ text: `Listo: ${done.counts.nuevos} nuevos y ${done.counts.actualizados} actualizados.` });
                })}>
                {isPending ? 'Guardando...' : toSave ? 'Confirmar y guardar' : 'Nada que guardar'}
              </button>
            </div>
          </>
        )}
        {message && (
          <p className={`form-feedback ${message.error ? 'is-error' : 'is-success'}`} role={message.error ? 'alert' : 'status'}>
            {message.text}
          </p>
        )}
      </div>
    </section>
  );
}
