// Radio & Audio Showcase Tab (#audio)
// Lazy-initialized on first visit to #audio; every <audio> uses preload="none"
// so zero audio bytes are fetched until the user clicks Play.

const MANIFEST_URL = './assets/audio/radio/manifest.json';

const FILTER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'Orelia', label: 'Orelia' },
  { id: 'Severia', label: 'Severia' },
  { id: 'Trailer', label: 'Trailer' }
];

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function filterAudioSamples(samples, filter) {
  if (!Array.isArray(samples)) return [];
  if (!filter || filter === 'all') return samples;
  return samples.filter((s) => s.faction === filter);
}

export function computeAudioSummary(manifest) {
  const samples = Array.isArray(manifest?.samples) ? manifest.samples : [];
  const radioSamples = samples.filter((s) => s.is_radio);
  const sumKb = (list) => {
    const hasBytes = list.length > 0 && list.every((s) => Number.isFinite(Number(s.opus_bytes)));
    if (hasBytes) {
      return Number((list.reduce((sum, s) => sum + Number(s.opus_bytes), 0) / 1024).toFixed(1));
    }
    return Number(list.reduce((sum, s) => sum + (Number(s.opus_kb) || 0), 0).toFixed(1));
  };
  const totalOpusKb = sumKb(samples);
  const radioOpusKb = sumKb(radioSamples);
  const counts = {
    all: samples.length,
    Orelia: samples.filter((s) => s.faction === 'Orelia').length,
    Severia: samples.filter((s) => s.faction === 'Severia').length,
    Trailer: samples.filter((s) => s.faction === 'Trailer').length
  };
  return {
    totalClips: samples.length,
    radioClips: radioSamples.length,
    totalOpusKb,
    radioOpusKb,
    counts
  };
}

function factionBadgeClass(faction) {
  if (faction === 'Orelia') return 'badge-orelia';
  if (faction === 'Severia') return 'badge-severia';
  return 'badge-trailer';
}

function urgencyBadgeMeta(urgency) {
  switch (urgency) {
    case 'urgent':
      return { cls: 'badge-urgency-urgent', label: 'URGENT' };
    case 'good':
      return { cls: 'badge-urgency-good', label: 'KILL' };
    case 'cinematic':
      return { cls: 'badge-urgency-cinematic', label: 'CINEMATIC' };
    default:
      return { cls: 'badge-urgency-normal', label: 'ROUTINE' };
  }
}

function formatDuration(sec) {
  const n = Number(sec);
  return Number.isFinite(n) ? `${n.toFixed(2)}s` : '—';
}

function formatKb(kb) {
  const n = Number(kb);
  return Number.isFinite(n) ? `${n.toFixed(1)} KB` : '—';
}

async function loadManifest() {
  const embedded = typeof __AUDIO_MANIFEST__ !== 'undefined' ? __AUDIO_MANIFEST__ : null;
  if (embedded && typeof window !== 'undefined' && window.location?.protocol === 'file:') {
    return embedded;
  }
  try {
    const res = await fetch(MANIFEST_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    if (embedded) return embedded;
    throw err;
  }
}

export function initAudioShowcase(root) {
  if (!root) return { stop() {} };

  let manifest = null;
  let activeFilter = 'all';
  let sequenceToken = 0;
  // Reuse one player for successive transmissions after the user's tap.
  const sequencePlayer = new Audio();
  let finishTransmission = null;
  const useOpus = !!sequencePlayer.canPlayType('audio/ogg; codecs="opus"');
  function clipSource(clip) {
    return useOpus ? clip.url : clip.url.replace(/[.]ogg$/, '.m4a');
  }
  function cancelSequence() {
    sequenceToken += 1;
    finishTransmission?.(false);
    sequencePlayer.pause();
    if (sequencePlayer.hasAttribute('src')) {
      sequencePlayer.removeAttribute('src');
      sequencePlayer.load();
    }
  }

  root.innerHTML = `
    <div class="section-header">
      <div>
        <p class="eyebrow">Field manual &nbsp; / &nbsp; 07</p>
        <h2>Radio &amp; Audio</h2>
      </div>
      <p class="muted audio-header-lead">
        Hear both sides of the battle, or select Trailer for the voiceover.
      </p>
    </div>

    <details class="panel-card audio-pipeline-card">
      <summary>How the voices were made</summary>
      <div class="card-meta">
        <div>
          <p class="eyebrow">VoiceDesign + VHF DSP Pipeline</p>
          <h3>Local battlefield radio &amp; trailer voiceover</h3>
        </div>
        <span class="badge badge-accent" id="audio-footprint-pill">Loading manifest…</span>
      </div>
      <p class="muted audio-pipeline-note" id="audio-dsp-note">
        Warm VHF 280–2450 Hz post-mix bandpass + pink noise floor, encoded to web-ready Ogg Opus.
        Every clip uses <code>preload="none"</code> so 0 KB of audio is fetched until you press Play.
      </p>
      <ul class="pill-list" id="audio-meta-pills" aria-label="Pipeline telemetry">
        <li>Model: Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign</li>
        <li>License: Apache-2.0</li>
        <li>DSP: 280–2450 Hz VHF Bandpass</li>
        <li>Lazy Load: 0 KB until Play</li>
      </ul>
    </details>

    <div class="audio-controls-stack">
      <div class="vfx-bar audio-toolbar" role="region" aria-label="Audio playback and faction filters">
        <div class="chip-row" id="audio-filter-row" role="group" aria-label="Filter clips by faction">
          ${FILTER_OPTIONS.map(
            (opt) => `
            <button
              type="button"
              class="chip ${opt.id === activeFilter ? 'is-active' : ''}"
              data-audio-filter="${opt.id}"
              aria-pressed="${opt.id === activeFilter}"
            >
              ${opt.label}
            </button>`
          ).join('')}
        </div>
        <div class="audio-toolbar-actions">
          <button type="button" class="btn btn-primary" id="audio-play-seq" disabled>
            Play radio sequence
          </button>
          <button type="button" class="btn" id="audio-stop-all">
            Stop
          </button>
        </div>
      </div>

      <div class="audio-status-bar" id="audio-status" role="status" aria-live="polite">
        Select any clip below or run the battle radio sequence.
      </div>
    </div>

    <div class="audio-grid" id="audio-cards-grid" aria-label="Radio and voiceover clips"></div>
  `;

  const footprintPillEl = root.querySelector('#audio-footprint-pill');
  const dspNoteEl = root.querySelector('#audio-dsp-note');
  const metaPillsEl = root.querySelector('#audio-meta-pills');
  const filterRowEl = root.querySelector('#audio-filter-row');
  const playSeqBtn = root.querySelector('#audio-play-seq');
  const stopAllBtn = root.querySelector('#audio-stop-all');
  const statusEl = root.querySelector('#audio-status');
  const gridEl = root.querySelector('#audio-cards-grid');

  function clearPlayingHighlight() {
    gridEl.querySelectorAll('.audio-card.is-playing').forEach((card) => {
      card.classList.remove('is-playing');
    });
  }

  function highlightCard(clipId) {
    clearPlayingHighlight();
    if (!clipId) return;
    const card = gridEl.querySelector(`.audio-card[data-audio-id="${clipId}"]`);
    if (card) card.classList.add('is-playing');
  }

  function stop({ silent = false } = {}) {
    cancelSequence();
    gridEl.querySelectorAll('audio').forEach((audioEl) => {
      try {
        audioEl.pause();
        audioEl.currentTime = 0;
      } catch {
        // ignore
      }
    });
    clearPlayingHighlight();
    if (!silent) {
      statusEl.textContent = 'Playback stopped. Ready.';
    }
  }

  function syncFilterButtons(summary) {
    filterRowEl.querySelectorAll('[data-audio-filter]').forEach((btn) => {
      const id = btn.dataset.audioFilter;
      const isActive = id === activeFilter;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
      if (summary) {
        const opt = FILTER_OPTIONS.find((o) => o.id === id);
        const count = summary.counts[id] ?? 0;
        btn.textContent = `${opt ? opt.label : id} (${count})`;
      }
    });
  }

  function renderCards() {
    if (!manifest) return;
    const clips = filterAudioSamples(manifest.samples, activeFilter);
    gridEl.innerHTML = clips
      .map((clip) => {
        const facCls = factionBadgeClass(clip.faction);
        const urg = urgencyBadgeMeta(clip.urgency);
        const bitrate = clip.bitrate_kbps ?? (clip.is_radio ? 18 : 48);
        const processing = clip.is_radio ? 'VHF 280–2450 Hz' : 'Studio Master';
        const src = clipSource(clip);
        return `
        <article
          class="panel-card audio-card audio-faction-${escapeHtml(clip.faction.toLowerCase())}"
          data-audio-id="${escapeHtml(clip.id)}"
          data-faction="${escapeHtml(clip.faction)}"
        >
          <div class="card-meta">
            <div class="audio-badge-group">
              <span class="badge ${facCls}">${escapeHtml(clip.faction)}</span>
              <span class="badge ${urg.cls}">${urg.label}</span>
            </div>
            <span class="audio-category" title="radioChatter.js category">${escapeHtml(clip.category)}</span>
          </div>

          <h3 class="audio-callsign">${escapeHtml(clip.callsign)}</h3>

          <blockquote class="audio-quote">“${escapeHtml(clip.text)}”</blockquote>

          <p class="audio-prompt">
            <span class="audio-prompt-label">VoiceDesign prompt:</span>
            ${escapeHtml(clip.instruct)}
          </p>

          <div class="audio-player-wrap">
            <audio
              class="audio-player"
              controls
              preload="none"
              src="${escapeHtml(src)}"
              aria-label="${escapeHtml(`${clip.faction} ${clip.callsign}: ${clip.text}`)}"
            ></audio>
          </div>

          <dl class="audio-stats" aria-label="Clip specifications">
            <div><dt>Duration</dt><dd>${formatDuration(clip.duration_sec)}</dd></div>
            <div><dt>Opus Size</dt><dd>${formatKb(clip.opus_kb)}</dd></div>
            <div><dt>Codec</dt><dd>${bitrate} kbps · ${(Number(clip.sample_rate || 24000) / 1000).toFixed(0)} kHz</dd></div>
            <div><dt>Chain</dt><dd>${processing}</dd></div>
          </dl>
        </article>`;
      })
      .join('');

    gridEl.querySelectorAll('audio').forEach((audioEl) => {
      const card = audioEl.closest('.audio-card');
      const clipId = card?.dataset.audioId;
      const clip = manifest.samples.find((s) => s.id === clipId);

      audioEl.addEventListener('play', () => {
        // Cancel any automated sequence and pause sibling players
        cancelSequence();
        gridEl.querySelectorAll('audio').forEach((other) => {
          if (other !== audioEl && !other.paused) {
            other.pause();
          }
        });
        highlightCard(clipId);
        if (clip) {
          statusEl.textContent = `Playing [${clip.faction} / ${clip.callsign}]: “${clip.text}”`;
        }
      });

      audioEl.addEventListener('pause', () => {
        if (!audioEl.ended && card?.classList.contains('is-playing')) {
          card.classList.remove('is-playing');
          statusEl.textContent = 'Paused. Press play to resume.';
        }
      });
      audioEl.addEventListener('ended', () => {
        if (card?.classList.contains('is-playing')) {
          card.classList.remove('is-playing');
          statusEl.textContent = 'Clip finished. Select another clip or play the battle sequence.';
        }
      });
    });
  }

  async function playRadioBattleSequence() {
    if (!manifest) return;
    stop({ silent: true });
    if (activeFilter !== 'all') {
      activeFilter = 'all';
      syncFilterButtons(computeAudioSummary(manifest));
      renderCards();
    }
    const token = ++sequenceToken;
    const radioClips = manifest.samples.filter((s) => s.is_radio);
    if (!radioClips.length) return;

    statusEl.textContent = `Starting radio battle sequence (${radioClips.length} transmissions)…`;

    for (let i = 0; i < radioClips.length; i += 1) {
      if (token !== sequenceToken) return;
      const clip = radioClips[i];
      highlightCard(clip.id);
      statusEl.textContent = `Transmitting ${i + 1}/${radioClips.length} [${clip.faction} / ${clip.callsign}]: “${clip.text}”`;

      const played = await new Promise((resolve) => {
        // A source change fires abort for the preceding clip, even after it ended.
        const finish = (ok) => {
          if (finishTransmission !== finish) return;
          finishTransmission = null;
          sequencePlayer.onended = sequencePlayer.onerror = null;
          resolve(ok);
        };
        finishTransmission = finish;
        sequencePlayer.onended = () => finish(true);
        sequencePlayer.onerror = () => finish(false);
        sequencePlayer.src = clipSource(clip);
        sequencePlayer.play().catch(() => finish(false));
      });

      if (token !== sequenceToken) return;
      if (!played) {
        clearPlayingHighlight();
        statusEl.textContent = 'Playback interrupted. Tap a clip to listen individually.';
        return;
      }
      if (i < radioClips.length - 1) {
        await new Promise((r) => setTimeout(r, 550));
      }
    }

    if (token === sequenceToken) {
      clearPlayingHighlight();
      statusEl.textContent = `Radio battle sequence complete (${radioClips.length} clips transmitted).`;
    }
  }

  filterRowEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-audio-filter]');
    if (!btn || !manifest) return;
    const nextFilter = btn.dataset.audioFilter;
    if (nextFilter === activeFilter) return;
    stop({ silent: true });
    activeFilter = nextFilter;
    syncFilterButtons(computeAudioSummary(manifest));
    renderCards();
    statusEl.textContent = `Showing ${filterAudioSamples(manifest.samples, activeFilter).length} clip(s).`;
  });

  playSeqBtn.addEventListener('click', () => {
    playRadioBattleSequence();
  });

  stopAllBtn.addEventListener('click', () => {
    stop();
  });

  loadManifest()
    .then((data) => {
      manifest = data;
      const summary = computeAudioSummary(manifest);
      footprintPillEl.textContent = `${summary.totalClips} Opus Clips · ${summary.totalOpusKb} KB Total`;
      if (manifest.dsp) {
        dspNoteEl.innerHTML = `${escapeHtml(manifest.dsp)}. Every clip uses <code>preload="none"</code> so 0 KB of audio is fetched until you press Play.`;
      }
      metaPillsEl.innerHTML = `
        <li>Model: ${escapeHtml(manifest.model || 'Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign')}</li>
        <li>License: ${escapeHtml(manifest.license || 'Apache-2.0')}</li>
        <li>Pass: ${escapeHtml(manifest.version || 'v2.1')}</li>
        <li>${summary.radioClips} Radio Opus: ${summary.radioOpusKb} KB</li>
        <li>Opus total: ${summary.totalOpusKb} KB</li>
        <li>Playback format: ${useOpus ? 'Ogg Opus' : 'AAC'}</li>
      `;
      playSeqBtn.disabled = summary.radioClips === 0;
      syncFilterButtons(summary);
      renderCards();
    })
    .catch((err) => {
      console.error('[CONTACT FRONT Audio Showcase load error]', err);
      footprintPillEl.textContent = 'Manifest Unavailable';
      statusEl.textContent = `Unable to load radio audio manifest: ${err?.message || err}`;
    });

  return { stop };
}
