import './globals.css';

export const metadata = {
  title: 'BunnyHub — Reseñas de cine, juegos, discos y libros',
  description: 'Archivo personal de reseñas y puntuaciones de Letterboxd, Backloggd, Album of the Year y Goodreads.',
};

export default function Layout({ children }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
