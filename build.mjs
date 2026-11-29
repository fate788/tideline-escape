import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const [html, css, app, engine, render, levels] = await Promise.all(
  ['index.html', 'styles.css', 'app.mjs', 'game.mjs', 'render.mjs', 'levels.mjs'].map(
    async file => (await readFile(new URL(file, import.meta.url), 'utf8')).replaceAll('\r\n', '\n'),
  ),
);
const moduleURL = content => `data:text/javascript;base64,${Buffer.from(content).toString('base64')}`;
const imports = (content, modules) => content.replace(/(['"])(\.\/[a-z]+\.mjs)\1/g, (match, quote, path) => {
  if (!Object.hasOwn(modules, path)) throw new Error(`未处理模块入口 ${path}`);
  return `${quote}${modules[path]}${quote}`;
});
const core = { './game.mjs': moduleURL(engine) };
const entry = moduleURL(imports(app, {
  ...core,
  './render.mjs': moduleURL(imports(render, core)),
  './levels.mjs': moduleURL(imports(levels, core)),
}));
const stylesheet = '<link rel="stylesheet" href="styles.css">';
const script = '<script type="module" src="app.mjs"></script>';
if (!html.includes(stylesheet) || !html.includes(script)) throw new Error('找不到游戏样式或脚本入口。');
const policy = "default-src 'none'; style-src 'unsafe-inline'; script-src data:; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'";
const page = html.replace('<head>', `<head>\n  <meta http-equiv="Content-Security-Policy" content="${policy}">`)
  .replace(stylesheet, () => `<style>\n${css}\n</style>`)
  .replace(script, () => `<script type="module" src="${entry}"></script>`);
const destination = resolve(process.argv[2] ?? 'dist/index.html');
const media = resolve(dirname(destination), 'media');
await mkdir(media, { recursive: true });
await copyFile(new URL('media/harbor.webp', import.meta.url), resolve(media, 'harbor.webp'));
await writeFile(destination, page, 'utf8');
console.log(`已生成 ${destination}`);
