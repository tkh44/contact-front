// Share the native Blood view with independently built game and study pages.
// Keep it outside hydrated islands so client updates never replace the menu.
import {readFileSync, writeFileSync, unlinkSync, copyFileSync} from 'node:fs';
const read = file => readFileSync(file, 'utf8');
const routes = {
  play: ['/', '/guide/', '/play/'],
  studio: ['/studio/', '/studio3d/', '/gallery/', '/audio/', '/aircraft/', '/map-room/', '/map-room/first-look', '/campaign-endings/'],
  manual: ['/overview/', '/maps/', '/guide/terrain/', '/textures/', '/engine/'],
  blog: ['/blog/', '/blog/using-blood/', '/blog/building-a-rifleman/'],
  home: ['/404']
};
copyFileSync(new URL('signal.css', import.meta.url), 'signal.css');
for (const [area, paths] of Object.entries(routes)) {
  const banner = read(area + '.nav');
  unlinkSync(area + '.nav');
  for (const path of paths) {
    const file = path.slice(1) + (path.endsWith('/') ? 'index.html' : '.html');
    const active = path === '/studio/' ? '/studio/#footage' : path;
    const nav = banner.replace(/(<div class="signal-links".*?<\/div>)/, row =>
      row.replace('href="' + active + '"', 'aria-current="page" href="' + active + '"'));
    let page = read(file);
    const type = page.includes('href="/src/game/type.css"') || page.includes('href="./src/game/type.css"')
      ? '' : '<link rel="stylesheet" href="/src/game/type.css">';
    if (!page.includes('</head>') || !/<body\b[^>]*>/.test(page)) throw new Error('Missing shell in ' + path);
    page = page.replace('</head>', type + '<link rel="stylesheet" href="/signal.css"></head>')
      .replace(/<body\b[^>]*>/, body => body + nav)
      .replace(/<a class="studio-return"[^>]*>.*?<\/a>/, '')
      .replace(/<a href="\/studio\/" aria-label="Back to Studio">.*?<\/a>/, '');
    writeFileSync(file, page);
  }
}
