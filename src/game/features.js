// esbuild sets this flag for hosted releases. Source checkouts retain local rooms.
const solo = typeof __SOLO_BUILD__ !== 'undefined' && __SOLO_BUILD__;
export const multiplayerEnabled = !solo && window.location.protocol !== 'file:';
