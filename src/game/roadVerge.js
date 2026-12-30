// A graded cross section in lane half-widths. The signed slope of a virtual
// roadbed supplies relief to the PBR normal. No vertex displacement, second
// road survey or changes to the ground under tracks and infantry.
export const roadVerge = `{
  float roadMargin = street + .095*wear + .045*(nrMud.z-.5);
  float rural = (1.-urban*.92) * smoothstep(.97,1.47,roadDist.z)
    * smoothstep(.28,.72,network.a) * (1.-smoothstep(.07,.22,1.-vNormalY));
  float flank = smoothstep(.9,1.03,roadMargin) * (1.-smoothstep(1.08,1.29,roadMargin));
  float channelAt = 1.39 + .29*(macroN-.5) + .078*(midN-.5);
  float trenchD = abs(street-channelAt+.028*wear);
  float catchment = rural * smoothstep(.32,.72,macroN+.12*midN);
  float swaleFloor = catchment * (1.-smoothstep(.025,.156,trenchD));
  float runoff = swaleFloor * smoothstep(.42,.75,midN+.22*macroN+.14*microN);
  float fines = smoothstep(.16,.84,.56*microN+.44*nrMud.z+.24*wear);
  float brokenRim = flank * smoothstep(.65,.98,roadDist.z) * (1.-urban*.8);
  vec3 pebbles = mix(texMud*.76,vec3(.158,.134,.101)*grain,fines*.62);
  blended = mix(blended,pebbles,brokenRim*(.24+.37*fines)*(.55+.71*midN));
  blended = mix(blended,mix(texMud*.5,vec3(.036,.044,.037),runoff),swaleFloor*.64);
  blended *= 1.+ .09*flank*rural - .16*swaleFloor;
  pbrRoughness = mix(pbrRoughness,.39,runoff);
  // A shallow crown falls into a gravel shelf. Cut a broad V beyond it,
  // then bank the displaced earth on the field side. Correct for perspective
  // using the map-to-screen Jacobian. Only low frequencies shape the slope.
  float bedHeight = rural * (.14*(1.-smoothstep(.7,1.15,street))
    + .10*(1.-smoothstep(1.04,1.28,street))
    - .38*(1.-smoothstep(.015,.207,abs(street-channelAt)))*catchment
    + .105*(1.-smoothstep(.0,.17,abs(street-channelAt-.23))));
  vec2 ddx = dFdx(wp), ddy = dFdy(wp);
  float detXZ = ddx.x*ddy.y-ddx.y*ddy.x;
  vec2 crownSlope = (dFdx(bedHeight)*vec2(ddy.y,-ddy.x)
               + dFdy(bedHeight)*vec2(-ddx.y,ddx.x))*sign(detXZ)/max(abs(detXZ),.00001);
  pbrNormalXZ += clamp(vec2(-crownSlope.x,crownSlope.y),vec2(-.49),vec2(.49));
}`;
