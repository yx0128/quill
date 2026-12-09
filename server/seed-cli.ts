import path from 'node:path';
import { Library } from './storage.js';

const dataDir = process.env.QUILL_DATA_DIR ?? path.join(process.cwd(), 'data');
const library = await new Library({ dataDir }).init();
const stats = library.stats();

console.log(`Quill data ready at ${dataDir}`);
console.log(
  `${stats.total} papers · ${stats.quotes} quotes · index.csv + quotes.csv synced`,
);
