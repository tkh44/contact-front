import { FramePressure } from './resolution.js';

// Battle-only scenery LOD. Actual camera, terrain, unit rigs, picking and HUD
// never inherit this distance. Sampling replaces neither VSync nor sim timing.
export class ModelQuality {
  constructor(gl) {
    this.gl = gl;
    this.cadence = new FramePressure();
    this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.tier = 0;
    this.samples = [];
    this.next = 0;
    this.streak = 0;
    this.recovery = 0;
    this.promoted = false;
  }

  sample(ms) {
    if (!(ms > 0 && ms < 500)) return;
    this.samples.push(ms);
    if (this.samples.length < 10) return;
    // Median of ~2 seconds. A shader compile or a short salvo should not
    // change the scene. Need two slow windows or five healthy ones.
    const sorted = this.samples.sort((a,b) => a-b);
    const median = (sorted[4]+sorted[5])/2;
    this.samples.length = 0;
    if (median > (this.timer ? 15 : 19) && this.tier < 2) {
      this.streak = Math.max(0, this.streak) + 1;
      if (this.streak >= 2) {
        // If a promotion overloaded this device again, back off further probes.
        if (this.promoted) this.recovery = Math.min(25, this.recovery + 5);
        this.tier++;
        this.promoted = false;
        this.streak = 0;
      }
    } else if (median < (this.timer ? 11 : 17.5) && this.tier > 0) {
      this.streak = Math.min(0, this.streak) - 1;
      if (this.streak <= -5 - this.recovery) {
        this.tier--;
        this.promoted = true;
        this.streak = 0;
      }
    } else this.streak = 0;
  }

  // At most one query in flight, checked asynchronously. Browsers withholding
  // timer queries use unthrottled frame cadence as a conservative proxy.
  begin(now, delta, active) {
    this.cadence.observe(delta, active);
    const {gl, timer} = this;
    if (!active || !(delta > 0 && delta < 500)) {
      this.dispose();
      this.samples.length = this.streak = 0;
      this.next = now + 500;
      return false;
    }
    if (now < this.next) return false;
    this.next = now + 200;
    if (timer) {
      if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
        this.dispose();
        this.samples.length = this.streak = 0;
        return false;
      }
      if (this.pending) {
        if (!gl.getQueryParameter(this.pending, gl.QUERY_RESULT_AVAILABLE)) return false;
        this.sample(gl.getQueryParameter(this.pending, gl.QUERY_RESULT) / 1e6);
        this.dispose();
      }
      if (gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) return false;
      this.pending = gl.createQuery();
      if (this.pending) {
        gl.beginQuery(timer.TIME_ELAPSED_EXT, this.pending);
        return true;
      }
    } else this.sample(delta);
    return false;
  }

  end() { this.gl.endQuery(this.timer.TIME_ELAPSED_EXT); }

  dispose() {
    if (this.pending) this.gl.deleteQuery(this.pending);
    this.pending = null;
  }
}

const LOD_BIAS = [1, 1.25, 1.6];

export function liveScenery(view) {
  return !view.inMenu && !view.exploring && !view.replayMode && view.timeScale > 0 &&
    view._latestState?.phase === 'battle' && !view._latestState.done;
}

export function sceneryHeight(view) {
  const quality = view._modelQuality;
  return quality && liveScenery(view) && view.camHeight > 120
    ? view.camHeight * LOD_BIAS[Math.max(quality.tier, quality.cadence?.tier || 0)]
    : view.camHeight;
}
