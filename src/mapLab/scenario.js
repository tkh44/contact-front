// The trials use the inland movement rules and never read or write saved map preferences.
export const RULESET_VERSION=3, isLaurelGate=['gate','right'].includes(fieldKey), isAxle=fieldKey==='anne', isOrchard=fieldKey!=='siversk'&&!isAxle&&!isLaurelGate;
export const mapId=fieldKey;
export const mapName=({siversk:'Siversk',right:'Laurel Gate · Dawn',gate:'Laurel Gate',anne:'Saint Anne',light:'Orchard Vale',last:'Orchard Vale · Last Post',shift:'Bell Yard · Day',dusk:'Bell Yard · Night',estate:'Fort Veyra Estate',veyra:'Fort Veyra',plain:'Harvest Plain',yard:'Bell Yard',orchard:'Orchard Vale'})[mapId];
if (!mapName) throw Error('Unknown map trial');
