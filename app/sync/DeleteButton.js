'use client';

import { useRef, useState, useTransition } from 'react';
import { removeWork } from './actions.js';

export default function DeleteButton({ id, title, comments }) {
  const dialog = useRef(null);
  const [error, setError] = useState(null);
  const [isPending, startTransition] = useTransition();

  function confirm() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await removeWork(id);
        if (!result?.ok) setError(result?.error ?? 'No se pudo borrar.');
        else dialog.current?.close();
      } catch {
        setError('No se pudo borrar. Recarga la página e intenta de nuevo.');
      }
    });
  }

  return (
    <>
      <button type="button" className="ghost-btn is-danger" aria-label={`Borrar ${title}`}
        onClick={() => { setError(null); dialog.current?.showModal(); }}>
        Borrar
      </button>
      <dialog ref={dialog} className="sync-dialog" aria-label={`Confirmar borrado de ${title}`}>
        <h2>¿Borrar “{title}”?</h2>
        <p>
          Se borra para siempre, con todas sus entradas y{' '}
          {comments > 0 ? <strong>{comments === 1 ? 'su comentario' : `sus ${comments} comentarios`}</strong> : 'sus comentarios'}.
          {' '}No volverá con las sincronizaciones, salvo que la permitas en “Bloqueadas”.
        </p>
        {error && <p className="form-feedback is-error" role="alert">{error}</p>}
        <div className="form-actions sync-actions">
          <button type="button" className="ghost-btn" disabled={isPending} onClick={() => dialog.current?.close()}>Cancelar</button>
          <button type="button" className="submit-btn is-danger" disabled={isPending} onClick={confirm}>
            {isPending ? 'Borrando...' : 'Borrar para siempre'}
          </button>
        </div>
      </dialog>
    </>
  );
}
