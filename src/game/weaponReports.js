// The sim calls the disposable shoulder launcher "atgm" on its flash.
// Actual guided missiles have a separate ATGM_LAUNCH event. Shape the
// exhaust in the PCM bank so a launch needs just one voice in a barrage.
export const launchSeconds = Object.freeze({rocket:.64, breach:.83, guided:1.22});

export function launchReport(kind, layer, sweep, ring) {
  if (kind === 'guided') {
    layer(0,.84,375,4700,.009);
    ring(.004,.39,430,.022);
    layer(.003,.54,102,875,.04);
    layer(.075,.71,310,2730,.235,.066);
    layer(.093,.54,90,580,.31,.099);
    layer(.19,.28,1500,6200,.19,.07);
  } else if (kind === 'breach') {
    layer(0,1.05,210,2740,.02);
    sweep(.001,1.13,227,61,.17,.002);
    layer(.01,.85,65,545,.097);
    layer(.053,.34,190,1780,.144,.018);
    ring(.097,.23,304,.033);
  } else {
    layer(0,1.1,950,8800,.007);
    sweep(.001,.79,386,117,.069);
    layer(.001,.74,89,963,.043);
    layer(.025,.47,560,3510,.08,.012);
    ring(.04,.24,747,.019);
  }
}
