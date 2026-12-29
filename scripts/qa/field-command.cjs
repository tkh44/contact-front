'use strict';
// Run from a game worktree. Keep each map in a separate process because
// its navigation and elevation tables are immutable once loaded.
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
if (!process.argv[2]) {
  for (const map of ['siversk','axle','orchard','laurelgate']) {
    execFileSync(process.execPath,[__filename,map],{stdio:'inherit'});
  }
} else {
  const mapId=process.env.CONTACT_FRONT_MAP=process.argv[2];
  const game=process.cwd()+'/src/game/';
  require(game+'runSimCli.js');
  const {computeAiCommands}=require(game+'aiCommander.js');
  const {createGameState,computeStateHash,createReplayRecorder,stepReplayPlayback,
    stepGameState,PRESET_LOADOUTS}=require(game+'simCore.js');
  const rules=process.env.FIELD_VERSION ?
    {battlefieldVersion:Number(process.env.FIELD_VERSION),movementVersion:2} :
    require(game+'soloRules.js').soloRules(mapId);
  for (const seed of [2026,2027]) {
    const options={...rules,seed,mapId,playerFaction:'orelia',
      autoStartBattle:true,oreliaLoadout:PRESET_LOADOUTS.orelia,severiaLoadout:PRESET_LOADOUTS.severia};
    const state=createGameState(options), recorder=createReplayRecorder(options);
    assert.equal(state.battlefieldVersion,rules.battlefieldVersion);
    let roof=0,contacts=0,rounds=0;
    while (!state.done && state.tick<state.maxTicks) {
      const orders=[...computeAiCommands(state,'orelia'),...computeAiCommands(state,'severia')];
      if (orders.length) recorder.record(state.tick+1,orders);
      stepGameState(state,orders);
      for (const event of state.events) {
        if (event.type==='CONTACT_DIRECTION') contacts++;
        if (event.type==='TRACER' && event.roof) roof++;
        if (event.type==='TRACER' && event.caliberMm===30) rounds++;
      }
      assert.ok(state.units.every(u=>Number.isFinite(u.x+u.z+u.hp) && u.ammo>=0 && (u.roofAmmo??0)>=0));
    }
    const tape=JSON.parse(JSON.stringify(recorder.finalize(state)));
    const end=stepReplayPlayback(tape,state.tick);
    assert.equal(computeStateHash(end),computeStateHash(state));
    console.log(mapId,seed,state.tick,state.winner,computeStateHash(end),{roof,contacts,rounds});
  }
}
