// The trials use the inland movement rules and never read or write saved map preferences.
export const RULESET_VERSION=3, isOrchard=true, isAxle=false, isLaurelGate=false;
export const mapId=fieldKey;
export const mapName=({light:'Orchard Vale',last:'Orchard Vale · Last Post',shift:'Bell Yard · Day',dusk:'Bell Yard · Night',estate:'Fort Veyra Estate',veyra:'Fort Veyra',plain:'Harvest Plain',yard:'Bell Yard',orchard:'Orchard Vale'})[mapId];
if (!mapName) throw Error('Unknown map trial');
