'use client';

import { useState, useTransition } from 'react';
import { unblockWork } from './actions.js';

export default function UnblockButton({ id, title }) {
  const [error, setError] = useState(null);
  const [isPending, startTransition] = useTransition();

  function allow() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await unblockWork(id);
        if (!result?.ok) setError(result?.error ?? 'No se pudo completar.');
      } catch {
        setError('Recarga la página e intenta de nuevo.');
      }
    });
  }

  return (
    <span className="sync-row-action">
      {error && <small role="alert">{error}</small>}
      <button type="button" className="ghost-btn" disabled={isPending} onClick={allow} aria-label={`Permitir de nuevo ${title}`}>
        {isPending ? 'Un momento...' : 'Permitir de nuevo'}
      </button>
    </span>
  );
}
