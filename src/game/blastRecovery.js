// Field bus only. Keep the front of the blast and radio acknowledgements
// intact. A later impact may lengthen recovery but can't stack filter nodes.
export function blastRecovery(context, fieldGain, compressor) {
  if (!context.createBiquadFilter) {
    fieldGain.connect(compressor);
    return null;
  }
  const filter = context.createBiquadFilter();
  const open = Math.min(20000, (context.sampleRate || 44100) * .46);
  filter.type = 'lowpass';
  filter.Q.value = -3;
  filter.frequency.value = open;
  fieldGain.connect(filter);
  filter.connect(compressor);
  const hz = filter.frequency;
  return {
    hit(now, strength) {
      const at = now + .035;
      hz.cancelScheduledValues(at);
      hz.setTargetAtTime(4700 - strength * 2700, at, .014);
      hz.setTargetAtTime(open, at + .065 + .10 * strength, .11);
    },
    reset(now) {
      hz.cancelScheduledValues(now);
      hz.setTargetAtTime(open, now, .008);
    }
  };
}
