// The atlas owns its selected mission. Follow it when the visitor changes charts.
const atlas = document.querySelector('[data-bw-island="atlas"]');
function syncAtlasLinks() {
  const options = [...atlas.querySelectorAll('.missions button')];
  const mission = ['orchard','axle','siversk','laurelgate'][options.findIndex(button => button.matches('[aria-pressed=true]'))];
  if (!mission) return;
  for (const link of document.querySelectorAll('.signal a,main header a')) {
    if (link.pathname === '/guide/' && !link.closest('#signal-index')) link.hash = mission;
    if (link.pathname === '/maps/' || link.pathname === '/overview/') link.search = '?map=' + mission;
  }
}
new MutationObserver(syncAtlasLinks).observe(atlas, {subtree:true,childList:true,attributeFilter:['aria-pressed']});
syncAtlasLinks();
