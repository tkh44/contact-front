'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,stepGameState,createReplayRecorder,computeStateHash}=require('./simCore.js');
const {getElevationAt}=require('./mapData.js');

function fixture(role='rifle', side='severia', trench=false, options={}) {
  const state=createGameState({autoStartBattle:true,seed:91,oreliaLoadout:['otf_'+role],severiaLoadout:['sga_'+role],...options});
  const team=state.units.find(u=>u.faction===side);
  for (const u of state.units) u.holdFire=true;
  state.props=[]; state.forests=[];
  const [x,z]=trench ? [31,88] : [0,200];
  Object.assign(team,{x,z,y:getElevationAt(x,z),weaponYaw:0,hullYaw:0,targetFacingYaw:0});
  stepGameState(state);
  return {team,state};
}

function impact({state},x,z,mm=82,faction='orelia') {
  state.pendingStrikes.push({strikeKind:'he',faction,x,z,caliberMm:mm,
    scatter:0,radius:mm===60 ? 12 : mm===82 ? 15 : 22,shellsLeft:1,nextShellTick:state.tick+1});
  stepGameState(state);
}

const hitCount=u=>u.soldiers.filter(s=>s.hp<100).length;
const loss=u=>u.maxHp-u.hp;

for (const side of ['orelia','severia']) {
  test(side+' rifle, MG, ATGM and mortar sections take local wounds from a single burst',()=>{
    const enemy=side==='orelia' ? 'severia' : 'orelia';
    for (const role of ['rifle','support','atgm','mortar_medium']) {
      const ctx=fixture(role,side),{team,state}=ctx;
      const point=team.soldiers[0];
      impact(ctx,point.worldX,point.worldZ,82,enemy);
      assert.equal(point.alive,false,role);
      assert.ok(hitCount(team)>=2 && hitCount(team)<=3,role);
      assert.ok(team.aliveCount>0 && team.suppression>=58,role);
      const deaths=state.events.filter(e=>e.type==='CASUALTY' && e.unitId===team.id);
      assert.equal(deaths.length,team.maxCount-team.aliveCount);
      assert.equal(state.factions[enemy].stats.killsInfantry,deaths.length);
      assert.equal(team.hp,team.soldiers.reduce((n,s)=>n+s.hp,0));
    }
  });
}

test('a nearby burst outside the trench is screened more strongly than a shell in the same bay',()=>{
  const outside=fixture('rifle','severia',true),inside=fixture('rifle','severia',true);
  for (const ctx of [inside,outside]) {
    const {worldX,worldZ}=ctx.team.soldiers[0];
    impact(ctx,worldX,worldZ+(ctx===outside ? 4 : 0));
  }
  assert.ok(loss(inside.team)>loss(outside.team)*2);
  assert.ok(inside.team.suppression>outside.team.suppression);
  assert.ok(inside.team.soldiers.at(-1).hp===100);
});

test('an outer station can be hit outside the squad marker radius, but distant rounds miss every soldier',()=>{
  const ctx=fixture('rifle','severia',true),{team}=ctx;
  const {worldX,worldZ}=team.soldiers[0];
  const dx=Math.sign(worldX-team.x)*9;
  assert.ok(Math.hypot(worldX+dx-team.x,worldZ-team.z)>15);
  impact(ctx,worldX+dx,worldZ);
  assert.ok(team.soldiers[0].hp<100);
  assert.equal(team.soldiers.at(-1).hp,100);
  const far=fixture();
  impact(far,far.team.x,far.team.z+35);
  assert.equal(loss(far.team),0);
  assert.equal(far.team.suppression,0);
});

test('a direct roof strike produces secondary wounds in a house but intact concrete contains spall',()=>{
  function roof(kind) {
    const ctx=fixture(),{state,team}=ctx;
    const b=state.buildings.find(b=>b.kind==='house');
    Object.assign(b,{kind,x:team.x,z:team.z,hp:500,maxHp:500,state:'intact',garrisonIds:[team.id],
      cover:kind==='bunker' ? .9 : .72});
    team.garrisonBuildingId=b.id;
    impact(ctx,b.x,b.z);
    return team;
  }
  const house=roof('house'),bunker=roof('bunker');
  assert.equal(hitCount(house),2);
  assert.equal(hitCount(bunker),1);
  assert.ok(loss(bunker)<loss(house) && loss(house)<100);
  assert.ok(bunker.suppression>0 && bunker.suppression<house.suppression);
});

test('friendly mortar casualties count once and never give a friendly kill credit',()=>{
  const ctx=fixture('support','orelia'),{team,state}=ctx;
  const {worldX,worldZ}=team.soldiers[0];
  impact(ctx,worldX,worldZ,120);
  assert.ok(team.aliveCount<team.maxCount);
  assert.equal(state.factions.orelia.stats.soldiersLost,team.maxCount-team.aliveCount);
  assert.equal(state.factions.orelia.stats.killsInfantry,0);
});

test('legacy rules keep one wound and modern blast results round-trip after a JSON state restore',()=>{
  const opts=createReplayRecorder({seed:91,autoStartBattle:true,oreliaLoadout:['otf_rifle'],severiaLoadout:['sga_rifle']}).initialOpts;
  assert.equal(opts.mortarVersion,2);
  const ctx=fixture('rifle','severia',false,opts);
  delete opts.mortarVersion;
  const earlier=fixture('rifle','severia',false,opts);
  assert.equal(earlier.state.mortarVersion,1);
  const copy={state:JSON.parse(JSON.stringify(ctx.state))};
  const {worldX,worldZ}=ctx.team.soldiers[0];
  for (const c of [ctx,earlier,copy]) impact(c,worldX,worldZ);
  assert.equal(hitCount(earlier.team),1);
  assert.ok(hitCount(ctx.team)>1);
  assert.equal(computeStateHash(ctx.state),computeStateHash(copy.state));
});
