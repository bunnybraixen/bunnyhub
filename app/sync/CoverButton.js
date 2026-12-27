'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { nextCovers } from './actions.js';

export default function CoverButton({ missing }) {
  const router = useRouter();
  const stop = useRef(false);
  const [running, setRunning] = useState(false);
  const [text, setText] = useState(null);

  async function start() {
    stop.current = false;
    setRunning(true);
    let afterId = 0;
    let checked = 0;
    let found = 0;
    let end = 'Listo';
    setText('Buscando...');
    try {
      while (afterId !== null && !stop.current) {
        const batch = await nextCovers(afterId);
        if (!batch?.ok) {
          end = batch?.error ?? 'Se detuvo';
          break;
        }
        checked += batch.checked;
        found += batch.found;
        afterId = batch.nextId;
        setText(`Buscando... ${checked} revisadas, ${found} encontradas`);
      }
      if (stop.current) end = 'Detenido';
    } catch {
      end = 'Se cortó la conexión';
    }
    setText(`${end}: ${checked} revisadas, ${found} encontradas.`);
    setRunning(false);
    router.refresh();
  }

  return (
    <section className="comments-section">
      <div className="comments-header">
        <h2>Portadas</h2>
        <span className="comments-count-pill">{missing}</span>
      </div>
      <p className="sync-note">
        Discos y libros sin portada. Se buscan de a poco: deja esta página abierta hasta que termine.
      </p>
      <div className="form-actions sync-actions">
        {running
          ? <button type="button" className="ghost-btn" onClick={() => { stop.current = true; }}>Detener</button>
          : <button type="button" className="submit-btn" disabled={!missing} onClick={start}>Buscar portadas</button>}
      </div>
      {text && <p className="sync-note" role="status">{text}</p>}
    </section>
  );
}
