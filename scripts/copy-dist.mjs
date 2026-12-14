import { rm, mkdir, cp } from 'node:fs/promises';

await rm('assets', { recursive: true, force: true });
await cp('dist/index.html', 'index.html');
await mkdir('assets', { recursive: true });
await cp('dist/assets', 'assets', { recursive: true });
console.log('root synced from dist');
