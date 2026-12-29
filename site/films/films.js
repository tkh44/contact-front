// Enhance the native players into a playlist. Each film remains available without JS.
const reels = document.querySelector('.studio-page .reels');
const films = Array.from(reels.querySelectorAll('figure'));
const playlist = document.createElement('div');
playlist.className = 'playlist';
const status = document.createElement('p');
status.setAttribute('role', 'status');
let selected;
let request;
let objectURL;

// The static host may ignore Range. Buffer just the chosen short film so seeking
// works even then. Free its buffer when the viewer selects another film.
async function watch(index) {
  const figure = films[index];
  const video = figure.querySelector('video');
  if (selected !== video) {
    request?.abort();
    if (selected) {
      selected.pause();
      selected.removeAttribute('src');
      selected.load();
    }
    if (objectURL) URL.revokeObjectURL(objectURL);
    selected = video;
    films.forEach((film, i) => {
      film.hidden = i !== index;
      buttons[i].setAttribute('aria-pressed', String(i === index));
    });
    const url = figure.querySelector('a').href;
    request = new AbortController();
    const { signal } = request;
    status.textContent = 'Loading film…';
    try {
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error(response.status);
      const blob = await response.blob();
      if (signal.aborted) return;
      objectURL = URL.createObjectURL(blob);
      video.src = objectURL;
    } catch {
      if (signal.aborted) return;
      video.src = url;
    }
    request = null;
    video.controls = true;
  } else if (request) {
    return;
  }
  status.textContent = '';
  try {
    await video.play();
  } catch (error) {
    if (video !== selected || error.name === 'AbortError') return;
    status.textContent = error.name === 'NotAllowedError'
      ? 'Press play in the video to start.'
      : 'Playback failed. Use the download link below the film.';
  }
}

const buttons = films.map((film, index) => {
  film.hidden = index !== 0;
  const link = film.querySelector('a');
  const button = document.createElement('button');
  button.textContent = link.textContent;
  const duration = document.createElement('span');
  duration.textContent = film.dataset.duration;
  button.append(duration);
  button.setAttribute('aria-pressed', String(index === 0));
  button.addEventListener('click', () => watch(index));
  playlist.append(button);
  const video = film.querySelector('video');
  video.controls = false;
  const play = document.createElement('button');
  play.className = 'start-film';
  play.textContent = 'Play film';
  play.addEventListener('click', () => watch(index));
  video.after(play);
  return button;
});
playlist.append(status);
reels.append(playlist);
document.querySelector('.studio-page .feature a').addEventListener('click', () => watch(0));
document.querySelector('.studio-page').addEventListener('play', event => {
  for (const video of document.querySelectorAll('.studio-page video')) {
    if (video !== event.target) video.pause();
  }
}, true);

// A jump within Studio stays in this document, so dismiss the directory.
document.querySelector('#signal-index')?.addEventListener('click', event => {
  if (event.target.closest('a')) event.currentTarget.hidePopover();
});
