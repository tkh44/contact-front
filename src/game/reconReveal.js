// Tactical Recon Reveal Veil over the 3D preview canvas.
// Stays completely invisible on fast/warm loads (< 120ms debounce -> zero flash).
// On cold network loads, masks procedural placeholders behind a sleek dark-slate
// tactical survey grid + amber telemetry bar until Tier 0 hero landmarks render,
// then dissolves smoothly over 450ms ease-out without ever blocking briefing controls.

export function formatReconStatus(progress) {
  const total = progress.heroTotal > 0 ? progress.heroTotal : progress.tier0Total;
  const done = progress.heroTotal > 0 ? progress.heroDone : progress.tier0Done;
  if (progress.ready) {
    return progress.timedOut
      ? 'SECTOR RECON · FEED ACTIVE'
      : 'SECTOR RECON · LANDMARKS LOCKED';
  }
  if (total > 0) {
    return `SECTOR RECON · SYNCING LANDMARKS ${Math.min(done, total)}/${total}`;
  }
  return 'SECTOR RECON · ACQUIRING FEED';
}

export function mountReconReveal(hostEl, loader, opts = {}) {
  const debounceMs = opts.debounceMs ?? 120;
  const dissolveMs = opts.dissolveMs ?? 450;
  const enabled = opts.enabled !== false;
  const doc = hostEl?.ownerDocument || (typeof document !== 'undefined' ? document : null);

  if (!hostEl || !loader || !doc) {
    return {
      element: null,
      setBriefingOpen() {},
      isVisible: () => false,
      getState: () => 'ready',
      dispose() {}
    };
  }

  let veilEl = hostEl.querySelector('#recon-reveal-veil');
  if (!veilEl) {
    veilEl = doc.createElement('div');
    veilEl.id = 'recon-reveal-veil';
    veilEl.className = 'recon-reveal-veil';
    veilEl.setAttribute('aria-hidden', 'true');
    veilEl.innerHTML = `
      <div class="recon-reveal-mist" aria-hidden="true"></div>
      <div class="recon-reveal-telemetry" role="status" aria-live="polite">
        <div class="recon-reveal-head">
          <span class="recon-reveal-dot" aria-hidden="true"></span>
          <span class="recon-reveal-label">SECTOR RECON · SYNCING LANDMARKS</span>
        </div>
        <div class="recon-reveal-track" aria-hidden="true">
          <div class="recon-reveal-fill"></div>
        </div>
      </div>
    `;
    hostEl.appendChild(veilEl);
  }

  const labelEl = veilEl.querySelector('.recon-reveal-label');
  veilEl.hidden = true;
  veilEl.dataset.state = 'idle';
  veilEl.dataset.briefing = opts.briefingOpen ? 'open' : 'closed';
  veilEl.style.setProperty('--recon-progress', '0');

  let state = 'idle'; // 'idle' | 'loading' | 'revealing' | 'ready'
  let disposed = false;
  let shown = false;
  let debounceTimer = null;
  let dissolveTimer = null;
  let revealRaf = null;
  let unsubscribe = null;

  const updateDom = (progress) => {
    if (disposed || !veilEl) return;
    const total = progress.heroTotal > 0 ? progress.heroTotal : progress.tier0Total;
    const done = progress.heroTotal > 0 ? progress.heroDone : progress.tier0Done;
    const ratio = progress.ready ? 1 : total > 0 ? Math.min(1, done / total) : 0.08;
    veilEl.style.setProperty('--recon-progress', ratio.toFixed(4));
    veilEl.dataset.tier0Done = String(done);
    veilEl.dataset.tier0Total = String(total);
    if (progress.ready) {
      veilEl.dataset.tier0Ms = String(Math.round(progress.elapsedMs || 0));
    }
    if (labelEl) labelEl.textContent = formatReconStatus(progress);
  };

  const finishReveal = () => {
    if (disposed) return;
    state = 'ready';
    veilEl.dataset.state = 'ready';
    veilEl.hidden = true;
  };

  const startReveal = (progress) => {
    if (disposed || state === 'revealing' || state === 'ready') return;
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    updateDom(progress);

    // Fast/warm load finished before debounce threshold -> zero flash!
    if (!shown) {
      finishReveal();
      return;
    }

    const beginDissolve = () => {
      if (disposed) return;
      state = 'revealing';
      veilEl.dataset.state = 'revealing';
      dissolveTimer = setTimeout(() => {
        dissolveTimer = null;
        finishReveal();
      }, dissolveMs + 30);
      dissolveTimer?.unref?.();
    };

    // Wait 1 animation frame after Tier 0 resolves so the freshly mounted hero
    // landmarks have actually rendered a WebGL frame before lifting the veil.
    if (typeof requestAnimationFrame === 'function' && opts.waitFrameBeforeLift !== false) {
      let lifted = false;
      const liftOnce = () => {
        if (lifted) return;
        lifted = true;
        if (revealRaf !== null && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(revealRaf);
          revealRaf = null;
        }
        beginDissolve();
      };
      revealRaf = requestAnimationFrame(liftOnce);
      const fallback = setTimeout(liftOnce, 32);
      fallback?.unref?.();
    } else {
      beginDissolve();
    }
  };

  const initial = loader.getProgress();
  updateDom(initial);

  if (!enabled || initial.ready) {
    finishReveal();
  } else {
    unsubscribe = loader.subscribe((progress) => {
      updateDom(progress);
      if (progress.ready) startReveal(progress);
    });

    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      if (disposed) return;
      const snap = loader.getProgress();
      updateDom(snap);
      if (snap.ready) {
        finishReveal();
        return;
      }
      shown = true;
      state = 'loading';
      veilEl.dataset.state = 'loading';
      veilEl.hidden = false;
    }, debounceMs);
    debounceTimer?.unref?.();

    loader.whenTier0Ready().then((progress) => {
      if (!disposed) startReveal(progress);
    });
  }

  return {
    element: veilEl,
    setBriefingOpen(open) {
      if (!disposed && veilEl) {
        veilEl.dataset.briefing = open ? 'open' : 'closed';
      }
    },
    isVisible: () => !disposed && !veilEl.hidden && (state === 'loading' || state === 'revealing'),
    wasShown: () => shown,
    getState: () => state,
    dispose() {
      if (disposed) return;
      disposed = true;
      if (debounceTimer !== null) clearTimeout(debounceTimer);
      if (dissolveTimer !== null) clearTimeout(dissolveTimer);
      if (revealRaf !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(revealRaf);
      }
      unsubscribe?.();
      veilEl.hidden = true;
      veilEl.dataset.state = 'ready';
    }
  };
}
