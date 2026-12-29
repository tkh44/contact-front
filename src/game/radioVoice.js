// Nine short local recordings. Fetch the player's side once, never the
// trailer. The mixer keeps its synthesized radio key when decoding is
// unavailable or the relevant clip hasn't arrived yet.
const clips = {
  orelia: {
    FIRST_CONTACT_ARMOR:'contact_armor', PINNED_SMOKE:'pinned_smoke',
    VEHICLE_DESTROYED_ENEMY:'target_destroyed', INCOMING_BARRAGE:'incoming_barrage',
    ENEMY_WITHDRAW_SMOKE:'overwatch_smoke', ENTER_BUILDING:'enter_building'
  },
  severia: {
    COUNTERATTACK:'counterattack', PINNED_SMOKE:'pinned_smoke',
    VEHICLE_LOST_FRIENDLY:'armor_lost'
  }
};

export class RadioVoice {
  constructor(ctx, output, fetchFile = (...args) => fetch(...args)) {
    this.ctx = ctx;
    this.output = output;
    this.fetchFile = fetchFile;
    this.loaded = new Map();
    this.recent = new Map();
    this.next = 0;
  }

  prepare(side) {
    if (this.side === side || !Object.hasOwn(clips,side)) return;
    this.dispose();
    this.side = side;
    this.controller = new AbortController();
    const {signal} = this.controller;
    const opus = document.createElement('audio').canPlayType('audio/ogg; codecs="opus"');
    return Promise.all(Object.entries(clips[side]).map(async ([category,id])=>{
      for (const ext of opus ? ['ogg','m4a'] : ['m4a','ogg']) {
        if (signal.aborted) return;
        try {
          const response = await this.fetchFile('./assets/audio/radio/'+side+'_'+id+'.'+ext, {signal});
          if (!response.ok) continue;
          const audio = await this.ctx.decodeAudioData(await response.arrayBuffer());
          if (!signal.aborted) this.loaded.set(category,audio);
          return;
        } catch { /* Try the other encoded version or keep the radio key. */ }
      }
    }));
  }

  transmit(message, context) {
    const now = this.ctx.currentTime;
    const buffer = this.loaded.get(message.category);
    if (!buffer || !context?.speak || context.side !== this.side ||
        now < (this.recent.get(message.category) ?? 0)) return 0;
    const urgent = message.urgency === 'urgent';
    // Warnings can interrupt routine calls. Drop anything stale rather
    // than queueing a second order behind the current engagement.
    if (!urgent && now < this.next) return 0;
    if (this.active && now < this.active.end) {
      if (!urgent || this.active.urgent) return 0;
      this.stop();
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = urgent ? .54 : .46;
    source.connect(gain);
    gain.connect(this.output);
    const start = now + .07;
    const end = start + buffer.duration;
    this.active = {source,gain,end,urgent};
    source.onended = () => {
      if (this.active?.source === source) this.active = null;
    };
    source.start(start);
    this.next = end + 3;
    this.recent.set(message.category,now + 32);
    return end - now;
  }

  stop() {
    if (!this.active) return;
    const {gain,source} = this.active;
    const now = this.ctx.currentTime;
    gain.gain.setTargetAtTime(0,now,.006);
    source.stop(now+.03);
    this.active = null;
  }

  dispose() {
    this.controller?.abort();
    this.stop();
    this.loaded.clear();
    this.recent.clear();
    this.next = 0;
    this.side = null;
  }
}
