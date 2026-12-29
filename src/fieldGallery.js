import { FIELD_PHOTOS } from './fieldPhotos.js';

const maps = [
  ['orchard', 'Orchard Vale', 'windmill', 'Windmill'],
  ['axle', 'Broken Axle', 'fuel_truck', 'Convoy tanker'],
  ['siversk', 'Siversk', 'bridge', 'Steel bridge'],
  ['laurelgate', 'Laurel Gate', 'gristmill', 'Watermill']
];
const filters = [['all', 'All maps'], ...maps, ['art', 'Concept art']];
const nameFor = id => maps.find(([map]) => id === map)?.[1];

// The manual, terrain lab and gallery share one dialog. The navigation set
// belongs to the opener so a terrain plate never advances into another tab.
export function createPhotoViewer(dialog) {
  const image = dialog.querySelector('#lightbox-img');
  const tag = dialog.querySelector('#lightbox-tag');
  const title = dialog.querySelector('#lightbox-title');
  const note = dialog.querySelector('#lightbox-caption');
  const nav = dialog.querySelector('.photo-nav');
  const original = dialog.querySelector('.photo-original');
  const position = dialog.querySelector('.photo-position');
  let album = [], current = 0;
  function show(index) {
    current = (index + album.length) % album.length;
    const item = album[current];
    title.textContent = item.title;
    tag.textContent = nameFor(item.mapId) || item.tag;
    note.textContent = item.notes;
    image.src = original.href = item.src;
    image.alt = item.title;
    position.textContent = (current + 1) + ' / ' + album.length;
    nav.hidden = album.length === 1;
  }
  nav.querySelector('[data-prev]').onclick = () => show(current - 1);
  nav.querySelector('[data-next]').onclick = () => show(current + 1);
  dialog.querySelector('#lightbox-close').onclick = () => dialog.close();
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('keydown', e => {
    if (album.length < 2 || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    show(current + (e.key === 'ArrowLeft' ? -1 : 1));
  });
  let start;
  image.addEventListener('touchstart', e => { start = e.touches.length === 1 ? e.touches[0] : null; }, { passive:true });
  image.addEventListener('touchend', e => {
    if (!start || album.length < 2) return;
    const dx = start.clientX - e.changedTouches[0].clientX;
    const dy = start.clientY - e.changedTouches[0].clientY;
    if (Math.abs(dx) > Math.max(48, 2 * Math.abs(dy))) show(current + Math.sign(dx));
    start = null;
  }, { passive:true });
  return (item, collection = [item]) => {
    album = collection;
    show(album.indexOf(item));
    dialog.showModal();
  };
}

export function initFieldGallery(root, art, enlarge, hosted) {
  const url = new URL(location.href);
  const initial = url.searchParams.get('field');
  root.innerHTML = `
    <div class="section-header">
      <div><p class="eyebrow">Studio &nbsp; / &nbsp; 03</p><h2>Gallery</h2></div>
      <div class="photo-filter" role="group" aria-label="Filter gallery">
        ${filters.map(([key, label]) => `<button type="button" data-collection="${key}">${label}</button>`).join('')}
      </div>
    </div>
    <div class="photo-album"></div>`;
  const buttons = root.querySelectorAll('[data-collection]');
  const album = root.querySelector('.photo-album');
  function render(key) {
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.collection === key)));
    if (hosted && maps.some(([id]) => id === key)) {
      document.querySelectorAll('.signal a[href^="/guide/#"]').forEach(link => {
        if (link.closest('.signal-row')) link.hash = key;
      });
      for (const link of document.querySelectorAll('.signal a[href^="/maps/"]')) link.search = '?map=' + key;
    }
    const concept = key === 'art';
    const photos = concept ? art : FIELD_PHOTOS.filter(photo => key === 'all' || key === photo.mapId);
    function group([map, name, id, model]) {
      const rows = concept ? photos : photos.filter(photo => photo.mapId === map);
      // Use the site's permanent URLs when hosted. The offline build keeps
      // a single entry point, with the tab in its fragment.
      const entry = hosted ? '/studio3d/' : location.pathname;
      const modelHref = entry + '?model=' + id + (hosted ? '' : '#studio3d');
      return `
        <section class="photo-set">
          <header>
            <h3>${name}</h3>
            ${concept ? '<span>Early art studies</span>' : `<div class="field-actions">
              ${hosted ? `<a href="/maps/?map=${map}">Tactical map</a><a href="/play/?map=${map}">Play this map</a>` : ''}
              <a href="${modelHref}">${model} in 3D</a>
            </div>`}
          </header>
          <div class="gallery-grid">
            ${rows.map(photo => `
              <article class="gallery-card">
                <button type="button" class="gallery-thumb-btn" data-lightbox-idx="${photos.indexOf(photo)}">
                  <img src="${photo.thumb ?? photo.src}" loading="lazy" decoding="async" alt="${photo.title}" width="1920" height="1080">
                </button>
                <div class="gallery-body">
                  <span class="eyebrow">${concept ? photo.tag : 'In game'}</span>
                  <h4>${photo.title}</h4>
                </div>
              </article>`).join('')}
          </div>
        </section>`;
    }
    album.innerHTML = concept ? group(['art', 'Concept art']) :
      maps.filter(([map]) => key === 'all' || key === map).map(group).join('');
    album.querySelectorAll('[data-lightbox-idx]').forEach(btn => {
      btn.onclick = () => enlarge(photos[Number(btn.dataset.lightboxIdx)], photos);
    });
  }
  buttons.forEach(btn => {
    btn.onclick = () => {
      const key = btn.dataset.collection;
      render(key);
      if (location.protocol !== 'file:') {
        const query = new URL(location.href);
        if (key === 'all') query.searchParams.delete('field');
        else query.searchParams.set('field', key);
        history.replaceState(history.state, '', query);
      }
    };
  });
  render(filters.some(([key]) => key === initial) ? initial : 'all');
}
