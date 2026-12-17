import './globals.css';

export const metadata = {
  title: 'BunnyHub — Reseñas de cine, juegos y discos',
  description: 'Archivo personal de reseñas y puntuaciones de Letterboxd, Backloggd y Album of the Year.',
};

export default function Layout({ children }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
