import { build } from 'esbuild';
import fs from 'node:fs';
const read = (p) => fs.readFileSync(p, 'utf8');
const { outputFiles } = await build({
  entryPoints: ['src/lantern/main.ts'],
  minify: true,
  define: {'import.meta.env':'{}'},
  bundle: true,
  write: false,
  format: 'iife',
  target: 'es2022',
  loader: { '.ttf': 'dataurl', '.jpg': 'dataurl', '.hdr': 'dataurl', '.glb': 'dataurl' },
  outdir: 'local',
  legalComments: 'inline',
});
const js = outputFiles.find((x) => x.path.endsWith('.js')).text;
const css = outputFiles.find((x) => x.path.endsWith('.css')).text;
const notices = [
  'LICENSE',
  'node_modules/three/LICENSE',
  'node_modules/zod/LICENSE',
  'src/lantern/fonts/bebas-neue-LICENSE.txt',
  'src/lantern/fonts/inter-LICENSE.txt',
  'src/lantern/fonts/dm-mono-LICENSE.txt',
  'docs/ASSET_LICENSES.md',
]
  .map(read)
  .join('\n\n');
const html = read('lantern.html')
  .replace('<body>', '<body data-build="portable">')
  .replace('</head>', () => '<style>' + css + '</style></head>')
  .replace(
    /<script type="module".*?<\/script>/,
    () =>
      '<script>' +
      js.replace(/<\/script/gi, '<\\/script') +
      '</script>\n<!--\n' +
      notices.replace(/-->/g, '-- >') +
      '\n-->',
  );
fs.mkdirSync('local', { recursive: true });
fs.writeFileSync('local/Lantern-Run.html', html);
