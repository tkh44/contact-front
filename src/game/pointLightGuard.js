// Modify only the isolated battle worker's copy of Three, before any materials
// compile. Keep light slots constant to avoid shader variants during combat.
// A zero-color source or a fragment outside the cutoff has zero irradiance.
// Keep the original shadow, attenuation and material code for all other cases.
export function pointLoop(source) {
  const start=source.indexOf('#if ( NUM_POINT_LIGHTS > 0 )');
  const end=source.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )',start);
  return start<0||end<0?'':source.slice(start,end);
}

export function guardPointLights(chunks) {
  const source=chunks.lights_fragment_begin;
  const loop=pointLoop(source);
  const begin=loop.indexOf('getPointLightInfo( pointLight, geometryPosition, directLight );');
  const end=loop.lastIndexOf('RE_Direct( directLight,');
  const limit=loop.indexOf(';',end)+1;
  // Fall back to stock if Three changes the loop or cutoff semantics.
  if(begin<0||end<=begin||!limit||loop.includes('offsetLight')||
    !chunks.lights_pars_begin.includes('pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) )'))return false;
  const check=`if (any(notEqual(pointLight.color, vec3(0.0)))) {
    vec3 offsetLight = pointLight.position - geometryPosition;
    if (pointLight.distance <= 0.0 || dot(offsetLight,offsetLight) < pointLight.distance*pointLight.distance) {
  `;
  chunks.lights_fragment_begin=source.replace(loop,
    loop.slice(0,begin)+check+loop.slice(begin,limit)+'\n}}'+loop.slice(limit));
  return true;
}
