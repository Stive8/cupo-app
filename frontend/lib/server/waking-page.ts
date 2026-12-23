import 'server-only';

/** Se recarga sola hasta que el backend responde y sale la página pedida. */
const HTML = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="4">
<meta name="theme-color" content="#ffc629">
<title>Cupo</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-content: center; padding: 24px;
    box-sizing: border-box; font: 18px/1.45 system-ui, sans-serif; color: #2b1026; background: #ffc629; }
  main { max-width: 24rem; }
  svg { width: 64px; display: block; margin: 0 0 24px; }
  circle { animation: llegar 1.6s ease-in-out infinite alternate; }
  h1 { font-size: 32px; line-height: 1.1; margin: 0 0 12px; }
  p { margin: 0; }
  @keyframes llegar { from { transform: translateX(14px); } }
  @media (prefers-reduced-motion: reduce) { circle { animation: none; } }
</style>
</head>
<body>
<main role="status">
<svg viewBox="0 0 24 24" aria-hidden="true" overflow="visible"><path d="M12 1a11 11 0 1 0 9.5 16.5l-5.2-3A5 5 0 1 1 16.3 9.5l5.2-3A11 11 0 0 0 12 1Z" fill="#4a1240"/><circle cx="19.5" cy="12" r="3.2" fill="#fff"/></svg>
<h1>Estamos abriendo Cupo</h1>
<p>Nadie la había usado en un rato y tarda cerca de un minuto en abrir. No cierres esta página: entra sola.</p>
</main>
</body>
</html>`;

export const wakingPage = () =>
  new Response(HTML, {
    status: 503,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Retry-After': '4',
    },
  });
