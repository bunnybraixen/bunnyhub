const PRIVATE_HEADERS = [
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
  { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
];

/** @type {import('next').NextConfig} */
export default {
  experimental: {
    // El panel /sync acepta hasta 2 MB de archivos; el resto es margen del formulario.
    serverActions: { bodySizeLimit: '2200kb' },
  },
  // En desarrollo Next escribe los argumentos de cada acción en la terminal, y ahí va la contraseña.
  logging: { serverFunctions: false },
  async headers() {
    return ['/sync', '/sync/:path*'].map(source => ({ source, headers: PRIVATE_HEADERS }));
  },
};
