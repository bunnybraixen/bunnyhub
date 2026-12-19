'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { ANIMAL_MAP, COMMENT_ANIMALS, COMMENT_COLORS } from '../../../lib/reviews.js';
import { createComment } from './actions.js';

const initialState = { ok: false, error: null, nonce: 0 };

export default function CommentForm({ workId, disabled = false }) {
  const [state, formAction, isPending] = useActionState(createComment, initialState);
  const [name, setName] = useState('');
  const [color, setColor] = useState('violet');
  const [animal, setAnimal] = useState('rabbit');
  const bodyRef = useRef(null);

  useEffect(() => {
    if (state?.ok && bodyRef.current) {
      bodyRef.current.value = '';
    }
  }, [state?.nonce, state?.ok]);

  const previewEmoji = ANIMAL_MAP[animal]?.emoji ?? '🐰';

  return (
    <form action={formAction} className="comment-form">
      <input type="hidden" name="work_id" value={workId} />

      <div className="form-row">
        <label className="field-label" htmlFor="author_name">
          Tu nombre
        </label>
        <input
          id="author_name"
          name="author_name"
          type="text"
          required
          maxLength={40}
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="Ej: Coni, Mati, Guest..."
          className="text-input"
          disabled={disabled || isPending}
        />
      </div>

      <div className="picker-grid">
        <fieldset className="picker-group" disabled={disabled || isPending}>
          <legend className="field-label">Elige tu animal</legend>
          <div className="animal-options">
            {COMMENT_ANIMALS.map(item => (
              <label key={item.id} className={`animal-option${animal === item.id ? ' is-selected' : ''}`}>
                <input
                  type="radio"
                  name="author_animal"
                  value={item.id}
                  checked={animal === item.id}
                  onChange={() => setAnimal(item.id)}
                />
                <span className="animal-emoji" aria-hidden="true">{item.emoji}</span>
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="picker-group" disabled={disabled || isPending}>
          <legend className="field-label">Color del nombre</legend>
          <div className="color-options">
            {COMMENT_COLORS.map(item => (
              <label
                key={item.id}
                className={`color-option${color === item.id ? ' is-selected' : ''}`}
                title={item.label}
              >
                <input
                  type="radio"
                  name="author_color"
                  value={item.id}
                  checked={color === item.id}
                  onChange={() => setColor(item.id)}
                  aria-label={item.label}
                />
                <span className="color-swatch" style={{ backgroundColor: item.swatch }} aria-hidden="true" />
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="author-preview" aria-live="polite">
        <span className="preview-label">Vista previa:</span>
        <span className="comment-author-badge">
          <span className="comment-avatar" aria-hidden="true">{previewEmoji}</span>
          <strong className="comment-author-name" data-color={color}>
            {name.trim() || 'Tu nombre'}
          </strong>
        </span>
      </div>

      <div className="form-row">
        <label className="field-label" htmlFor="comment_body">
          Comentario
        </label>
        <textarea
          ref={bodyRef}
          id="comment_body"
          name="body"
          required
          maxLength={2000}
          rows={4}
          placeholder="¿Qué te pareció esta reseña?"
          className="text-input textarea-input"
          disabled={disabled || isPending}
        />
      </div>

      {state?.error && (
        <p className="form-feedback is-error" role="alert">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p className="form-feedback is-success" role="status">
          ¡Comentario publicado!
        </p>
      )}

      <div className="form-actions">
        <button type="submit" className="submit-btn" disabled={disabled || isPending}>
          {isPending ? 'Publicando...' : 'Publicar comentario'}
        </button>
      </div>
    </form>
  );
}
