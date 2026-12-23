import 'server-only';

/** Se recarga sola hasta que el backend responde y sale la página pedida. */
const HTML = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="4">
<title>Cupo</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-content: center; padding: 24px;
    box-sizing: border-box; font: 17px/1.5 system-ui, sans-serif; color: #1c1c1c; background: #fff; }
  main { max-width: 24rem; }
  h1 { font-size: 28px; line-height: 1.15; margin: 0 0 12px; }
  p { margin: 0; }
</style>
</head>
<body>
<main role="status">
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
