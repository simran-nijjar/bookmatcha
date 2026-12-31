import { rename, writeFile } from 'node:fs/promises';
import { build } from 'vite';

process.env.NODE_ENV = 'production';

await build();
await rename('dist/index.html', 'dist/app.html');
await build({
    publicDir: false,
    build: { ssr: 'ssr/index.js', outDir: 'dist-server', emptyOutDir: true },
    ssr: { noExternal: true },
});

const { staticPages } = await import('../dist-server/index.js');
for (const [file, render] of Object.entries(staticPages)) {
    await writeFile(`dist/${file}`, render());
}
