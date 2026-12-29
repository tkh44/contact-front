// Measure display cadence independently from GPU queries. A busy CPU can
// miss its vsync even when the GPU finishes in a few milliseconds.
export class FramePressure {
  constructor() {
    this.tier = 0;
    this.reset();
  }

  reset() {
    this.elapsed = this.count = this.late = this.direction = 0;
  }

  observe(delta, active) {
    if (!active || !(delta > 0 && delta < 200)) {
      this.reset();
      return;
    }
    this.elapsed += delta;
    this.count++;
    if (delta > 18.5) this.late++;
    if (this.elapsed < 750) return;
    // A few shader compiles or GC pauses shouldn't change detail. Use the
    // fraction of late frames as well as average cadence for both decisions.
    const avg = this.elapsed / this.count;
    const fraction = this.late / this.count;
    this.elapsed = this.count = this.late = 0;
    if (avg > 18 && fraction > .18) {
      this.direction = Math.max(0, this.direction) + 1;
      if (this.direction >= 2) {
        this.tier = Math.min(2, this.tier + 1);
        this.direction = 0;
      }
    } else if (avg < 17.2 && fraction < .08) {
      this.direction = Math.min(0, this.direction) - 1;
      if (this.direction <= -8) {
        this.tier = Math.max(0, this.tier - 1);
        this.direction = 0;
      }
    } else this.direction = 0;
  }
}

// Reduce only the 3D buffer on sustained GPU pressure. A full-size DOM and
// separate HUD canvas keep text and picking independent of this choice.
export function worldScale(view) {
  const q = view._modelQuality;
  if (!q || !q.timer || view.renderStyle === 'cc2' || view.camHeight <= 130 ||
      view.inMenu || view.replayMode || view.exploring ||
      view._latestState?.phase !== 'battle' || view._latestState.done) return 1;
  if (view.camHeight < 155 && !(view._worldScale < 1)) return 1;
  if (!q.tier || !q.cadence.tier) return 1;
  return q.tier === 2 && q.cadence.tier === 2 ? .8 : .9;
}
