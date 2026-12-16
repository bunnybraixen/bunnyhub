const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const decode = s => String(s).replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, c) => {
  if (c[0] !== '#') return named[c.toLowerCase()] ?? m;
  const hex = c[1].toLowerCase() === 'x';
  return String.fromCodePoint(parseInt(c.slice(hex ? 2 : 1), hex ? 16 : 10));
});
