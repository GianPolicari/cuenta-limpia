import type { NextConfig } from "next";

// Cabeceras de seguridad: antes no se emitía ninguna.
// - CSP: sin ella, un XSS roba la sesión (el browser client de Supabase deja el
//   token accesible a JS). 'unsafe-inline' en script-src es necesario porque el
//   runtime de Next inyecta bootstrap inline sin nonce en el App Router.
// - frame-ancestors + X-Frame-Options: una app de plata no debe ser embebible
//   (clickjacking sobre los botones de eliminar).
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  // Supabase (REST + auth + realtime) y la cotización del dólar
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://dolarapi.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join('; ')

const securityHeaders = [
  { key: 'Content-Security-Policy', value: CSP },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  // Vercel ya sirve por HTTPS; explicitarlo cubre cualquier otro hosting.
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
]

const nextConfig: NextConfig = {
  // No anunciar el framework
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
};

export default nextConfig;
