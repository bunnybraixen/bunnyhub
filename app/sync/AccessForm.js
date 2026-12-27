'use client';

import { useActionState } from 'react';
import { createPassword, signIn } from './actions.js';

const initialState = { ok: false, error: null };

export default function AccessForm({ mode, minLength }) {
  const setup = mode === 'setup';
  const [state, formAction, isPending] = useActionState(setup ? createPassword : signIn, initialState);

  return (
    <section className="comments-section sync-access">
      <h1 className="sync-title">{setup ? 'Crear contraseña' : 'Entrar al panel'}</h1>
      <form action={formAction} className="sync-form">
        {setup && (
          <div className="form-row">
            <label className="field-label" htmlFor="setup_token">Código de instalación (SETUP_TOKEN)</label>
            <input id="setup_token" name="setup_token" type="password" required autoComplete="off"
              className="text-input" disabled={isPending} />
          </div>
        )}
        <div className="form-row">
          <label className="field-label" htmlFor="password">
            {setup ? `Contraseña (mínimo ${minLength} caracteres)` : 'Contraseña'}
          </label>
          <input id="password" name="password" type="password" required minLength={setup ? minLength : undefined}
            maxLength={200} autoComplete={setup ? 'new-password' : 'current-password'}
            className="text-input" disabled={isPending} />
        </div>
        {setup && (
          <div className="form-row">
            <label className="field-label" htmlFor="repeat">Repite la contraseña</label>
            <input id="repeat" name="repeat" type="password" required minLength={minLength} maxLength={200}
              autoComplete="new-password" className="text-input" disabled={isPending} />
          </div>
        )}
        {state?.error && <p className="form-feedback is-error" role="alert">{state.error}</p>}
        <div className="form-actions">
          <button type="submit" className="submit-btn" disabled={isPending}>
            {isPending ? 'Un momento...' : setup ? 'Crear contraseña' : 'Entrar'}
          </button>
        </div>
      </form>
    </section>
  );
}
