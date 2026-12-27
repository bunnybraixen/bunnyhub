const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const decode = s => String(s).replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, c) => {
  if (c[0] !== '#') return named[c.toLowerCase()] ?? m;
  const hex = c[1].toLowerCase() === 'x';
  return String.fromCodePoint(parseInt(c.slice(hex ? 2 : 1), hex ? 16 : 10));
});

// Título para comparar: sin mayúsculas, tildes ni comillas o guiones tipográficos.
// Conserva los símbolos: "Ed Sheeran - +" y "Ed Sheeran - ÷" son discos distintos.
export const titleKey = s => String(s ?? '')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[‘’`´]/g, "'")
  .replace(/[“”]/g, '"')
  .replace(/[‐-―]/g, '-')
  .toLowerCase()
  .replace(/\s+/g, ' ')
  .trim();
