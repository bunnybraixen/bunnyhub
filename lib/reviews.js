export const TYPE_META = {
  film: { label: 'Película', icon: '🎬', sourceFallback: 'Letterboxd' },
  game: { label: 'Juego', icon: '🎮', sourceFallback: 'Backloggd' },
  album: { label: 'Disco', icon: '🎵', sourceFallback: 'AOTY' },
  book: { label: 'Libro', icon: '📚', sourceFallback: 'Goodreads' },
};

export const SOURCE_LABELS = {
  letterboxd: 'Letterboxd',
  backloggd: 'Backloggd',
  aoty: 'AOTY',
  goodreads: 'Goodreads',
};

export const COMMENT_ANIMALS = [
  { id: 'cat', label: 'Gato', emoji: '🐱' },
  { id: 'dog', label: 'Perro', emoji: '🐶' },
  { id: 'rabbit', label: 'Conejo', emoji: '🐰' },
  { id: 'fox', label: 'Zorro', emoji: '🦊' },
  { id: 'shark', label: 'Tiburón', emoji: '🦈' },
];

export const ANIMAL_MAP = Object.fromEntries(COMMENT_ANIMALS.map(a => [a.id, a]));

export const COMMENT_COLORS = [
  { id: 'violet', label: 'Violeta', swatch: '#8b5cf6' },
  { id: 'pink', label: 'Rosa', swatch: '#ec4899' },
  { id: 'rose', label: 'Rojo', swatch: '#ef4444' },
  { id: 'orange', label: 'Naranja', swatch: '#f97316' },
  { id: 'amber', label: 'Dorado', swatch: '#eab308' },
  { id: 'emerald', label: 'Verde', swatch: '#10b981' },
  { id: 'cyan', label: 'Celeste', swatch: '#06b6d4' },
  { id: 'blue', label: 'Azul', swatch: '#3b82f6' },
];

export const VALID_ANIMAL_IDS = new Set(COMMENT_ANIMALS.map(a => a.id));
export const VALID_COLOR_IDS = new Set(COMMENT_COLORS.map(c => c.id));
