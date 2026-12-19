export default function RatingBadge({ row }) {
  if (row.rating === null || row.score === null) return null;
  if (row.type === 'album') {
    const val = Number(row.rating);
    return (
      <span className="rating-pill rating-album" title={`${val} de 100`}>
        <strong>{val}</strong>
        <span className="rating-scale">/100</span>
      </span>
    );
  }
  const rounded = Math.round(Number(row.score) * 2) / 2;
  const fullStars = Math.floor(rounded);
  const hasHalf = rounded % 1 !== 0;
  const emptyStars = Math.max(0, 5 - fullStars - (hasHalf ? 1 : 0));
  return (
    <span
      className="rating-pill rating-stars"
      aria-label={`${rounded} de 5 estrellas`}
      title={`${rounded} / 5`}
    >
      <span className="stars-filled">
        {'★'.repeat(fullStars)}
        {hasHalf ? '½' : ''}
      </span>
      {emptyStars > 0 && <span className="stars-empty">{'☆'.repeat(emptyStars)}</span>}
      <span className="rating-num">{rounded.toFixed(1).replace(/\.0$/, '')}/5</span>
    </span>
  );
}
