// Keep sand bars rooted to bed coordinates. Two current speeds carry
// broken lines of white water over a stationary, shallower pressure ridge.
export const riverShore = `
  float shallows = isFord*shoal*smoothstep(-.22,-.13,vDepth);
  float innerBank = (1.-smoothstep(.25,1.35,vDepth))*(1.-isFord);
  float bankGlint = smoothstep(.48,.94,.54*chop+.61*crest+.12*gust);
  float wash = vDepth+.12*(crest-.5)+.065*(gravel-.5);
  float strand = 1.-smoothstep(.025,.14,abs(wash-.165));
  float outer = 1.-smoothstep(.02,.09,abs(wash-.38-.08*h2));
  float shear = smoothstep(.56,.86,.43*h2+.41*crest+.36*chop);
  float riffle = (.33+.49*gust)*shear;
  float fordFoam = shallows*riffle;
  float foam = (strand+.36*outer)*(.18+.62*bankGlint)*innerBank
    * smoothstep(.30,.63,ripple+.15*h2) + fordFoam;
  // Shaded eddies below the bank transition to a green middle channel.
  // The reflected sky is pinched and stretched by the moving surface normal.
  float reflectionReach = innerBank*smoothstep(.29,.86,bar+.23*cloud+.26*bakedN.y);
  col *= mix(vec3(1.),vec3(.58,.74,.64),reflectionReach);
  col = mix(col,vec3(.025,.082,.077),depthT*(.17+.12*ripple));
  col += vec3(.018,.024,.029)*smoothstep(.35,.85,cloud+.21*gust)
    * (.27+.73*depthT)*bankGlint;
  col = mix(col,vec3(.57,.61,.56),min(.78,foam)*(.34+.48*detail));
`;
