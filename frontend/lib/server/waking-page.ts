import 'server-only';

/** Se recarga sola hasta que el backend responde y sale la página pedida. */
const HTML = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="4">
<meta name="theme-color" content="#1b35c7">
<title>Cupo</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-content: center; padding: 24px;
    box-sizing: border-box; font: 18px/1.45 system-ui, sans-serif; color: #fff; background: #1b35c7; }
  main { max-width: 24rem; }
  svg { width: 64px; display: block; margin: 0 0 24px; }
  rect { animation: llegar 1.6s ease-in-out infinite alternate; }
  h1 { font-size: 32px; line-height: 1.1; margin: 0 0 12px; }
  p { margin: 0; }
  @keyframes llegar { from { transform: translateX(26px); } }
  @media (prefers-reduced-motion: reduce) { rect { animation: none; } }
</style>
</head>
<body>
<main role="status">
<svg viewBox="0 0 56 56" aria-hidden="true" overflow="visible"><path d="M49.5 18.5a12 12 0 0 0-12-12h-19a12 12 0 0 0-12 12v19a12 12 0 0 0 12 12h19a12 12 0 0 0 12-12" fill="none" stroke="#fff" stroke-width="13"/><rect x="43" y="22" width="13" height="12" rx="3" fill="#ffb733"/></svg>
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
