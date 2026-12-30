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

// The exposed heavy mount has a slower action with a second mechanical
// knock. A coaxial gun rings inside the mantlet, dulling its belt noise.
export const mountSeconds=Object.freeze({roofMG:.61,coaxMG:.41});
export function mountedGun(kind,variation,layer,sweep,ring) {
  if (kind==='roofMG') {
    layer(0,1.1,880,10300,.004,.00008);
    layer(.001,.84,185,1810,.019);
    sweep(.002,1.04,219+10*variation,64,.12);
    layer(.006,.66,58,213,.042,.002);
    ring(.012,.24,375, .028);
    layer(.037,.39,360,3570,.009);
    layer(.068,.32,233,1470,.008);
    ring(.073,.17,771+11*variation,.014);
    layer(.043,.16,82,610,.11,.01);
  } else {
    layer(0,1.02,1130,7150,.006,.0001);
    sweep(.001,.74,266+16*variation,101,.073);
    layer(.001,.66,117,942,.017);
    ring(.006,.37,434+21*variation,.026);
    ring(.009,.25,813,.012);
    layer(.022,.2,1600,4300,.006);
    layer(.045,.3,486,2500,.006);
    layer(.02,.21,108,635,.07,.007);
  }
}
