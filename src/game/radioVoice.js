import { flightClips } from './flightCalls.js';
import { contactClips } from './contactCalls.js';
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

  // One compact audio sprite per side. Fetch it only once per active bank.
  prepareContact(side) { return this.prepareBank(side,'contact'); }
  prepareFlight(side) { return this.prepareBank(side,'flight'); }

  async prepareBank(side,name) {
    if (!this.controller || this.side !== side || this[name+'Requested']) return;
    this[name+'Requested'] = true;
    const {signal} = this.controller;
    const opus = document.createElement('audio').canPlayType('audio/ogg; codecs="opus"');
    for (const ext of opus ? ['ogg','m4a'] : ['m4a','ogg']) {
      if (signal.aborted) return;
      try {
        // The cue offsets ship in the JS bundle. Revalidate the shared
        // contact URL once per bank so a cached older edit cannot shift calls.
        const options = name==='contact' ? {signal, cache:'no-cache'} : {signal};
        const response = await this.fetchFile('./assets/audio/'+name+'/'+side+'.'+ext,options);
        if (!response.ok) continue;
        const bank = await this.ctx.decodeAudioData(await response.arrayBuffer());
        if (!signal.aborted) this[name] = bank;
        return;
      } catch { /* The visual call remains available on a silent client. */ }
    }
  }

  transmit(message, context, pan=0) {
    const now = this.ctx.currentTime;
    const contact = message.category === 'CONTACT_DIRECTION';
    const bank = contact && contactClips[this.side];
    const flight = flightClips[this.side]?.[message.category];
    const clip = flight || (bank && bank[message.direction]);
    const buffer = flight ? this.flight : contact ? clip && this.contact : this.loaded.get(message.category);
    if (!buffer || !context?.speak || context.side !== this.side ||
        now < (this.recent.get(message.category) ?? 0)) return 0;
    const urgent = message.urgency === 'urgent';
    // Warnings can interrupt routine calls. Drop anything stale rather
    // than queueing a second order behind the current engagement.
    if (!urgent && now < this.next) return 0;
    if (this.active && now < this.active.end) {
      if (!urgent || (this.active.urgent && now < this.active.urgentUntil)) return 0;
      this.stop();
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = urgent ? .54 : .46;
    // Only the initial voice is in the field. The follow-up radio traffic
    // shares this interruptible gain but bypasses the stereo panner.
    if (contact && pan && this.ctx.createStereoPanner) {
      const local=this.ctx.createStereoPanner();
      local.pan.value=pan;
      source.connect(local);
      local.connect(gain);
    } else source.connect(gain);
    gain.connect(this.output);
    const start = now + .07;
    let end = start + (clip ? clip[1] : buffer.duration);
    const active = this.active = {source,gain,end,urgent,urgentUntil:end,extras:[]};
    source.onended = () => {
      if (this.active === active && !active.extras.length) this.active = null;
    };
    if (clip) {
      source.start(start,...clip);
      // The team shouts immediately. A quieter narrowband exchange follows
      // on occasional reports. Higher-priority warnings can cut the exchange.
      const report = contact && bank[message.checkIn];
      if (report) {
        for (const part of [report,bank.ack]) {
          const radio = this.ctx.createBufferSource();
          radio.buffer = buffer;
          radio.connect(gain);
          radio.start(end + .18,...part);
          end += .18 + part[1];
          active.extras.push(radio);
        }
        active.end = end;
        active.extras.at(-1).onended = () => { if (this.active === active) this.active = null; };
      }
    } else source.start(start);
    this.next = end + 3;
    this.recent.set(message.category,now + (flight ? 5 : contact ? 7 : 32));
    return end - now;
  }

  stop() {
    if (!this.active) return;
    const {gain,source} = this.active;
    const now = this.ctx.currentTime;
    gain.gain.setTargetAtTime(0,now,.006);
    source.stop(now+.03);
    for (const radio of this.active.extras) radio.stop(now+.03);
    this.active = null;
  }

  resetTiming() {
    this.stop();
    this.recent.clear();
    this.next = 0;
  }

  dispose() {
    this.controller?.abort();
    this.contactRequested = false;
    this.contact = null;
    this.flightRequested = false;
    this.flight = null;
    this.resetTiming();
    this.loaded.clear();
    this.side = null;
  }
}
