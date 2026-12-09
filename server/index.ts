import path from 'node:path';
import { Library } from './storage.js';
import { buildApp } from './app.js';

const port = Number(process.env.PORT ?? 4318);
const dataDir = process.env.QUILL_DATA_DIR ?? path.join(process.cwd(), 'data');
const isProduction = process.env.NODE_ENV === 'production';

const library = await new Library({ dataDir }).init();
const app = buildApp({
  library,
  serveStatic: isProduction,
  distDir: path.join(process.cwd(), 'dist'),
});

try {
  await app.listen({ port, host: '127.0.0.1' });
  // eslint-disable-next-line no-console
  console.log(
    `Quill API on http://127.0.0.1:${port} · data: ${dataDir} · ${library.getPapers().length} papers`,
  );
  if (!isProduction) {
    console.log('Run the UI with `npm run dev:web` (http://127.0.0.1:5173).');
  }
} catch (error) {
  console.error(error);
  process.exit(1);
}
