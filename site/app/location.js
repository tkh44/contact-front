// Fragments never reach the server. The runtime subscribes to popstate during
// hydration, so forward the initial fragment once when the island is ready.
if (location.pathname === "/" && /^#(play|overview|studio3d|gallery|textures|maps|engine)$/.test(location.hash)) {
  location.replace("/play/" + location.hash);
}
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
