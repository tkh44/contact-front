// Fragments never reach the server. The runtime subscribes to popstate during
// hydration, so forward the initial fragment once when the island is ready.
function forwardGameTab() {
  if (location.pathname === "/" && /^#(play|overview|studio3d|gallery|textures|maps|engine|audio)$/.test(location.hash)) {
    location.replace("/" + location.hash.slice(1) + "/");
  }
}
forwardGameTab();
window.addEventListener("hashchange", forwardGameTab);
const island = document.querySelector('[data-bw-island]');
if (island && location.hash) {
  const ready = () => window.dispatchEvent(new PopStateEvent('popstate'));
  if (island.hasAttribute('data-bw-hydrated')) ready();
  else {
    const observer = new MutationObserver(() => {
      observer.disconnect();
      ready();
    });
    observer.observe(island, { attributeFilter: ['data-bw-hydrated'] });
  }
}

// Keep links outside the island in sync, including Back/Forward and direct bookmarks.
if (island) {
  const scene = island.querySelector('[data-scene]');
  const sync = () => {
    const mission = scene.dataset.scene;
    for (const link of document.querySelectorAll('.signal a')) {
      if (['/maps/', '/overview/', '/guide/terrain/'].includes(link.pathname)) link.search = '?map=' + mission;
      if (link.pathname === '/gallery/') link.search = '?field=' + mission;
      if (link.pathname === '/guide/' && link.closest('.signal-row')) link.hash = mission;
    }
  };
  sync();
  new MutationObserver(sync).observe(scene, {attributeFilter:['data-scene']});
  document.querySelector('#signal-index').addEventListener('click', e => {
    if (e.target.closest('a')) e.currentTarget.hidePopover();
  });
}
