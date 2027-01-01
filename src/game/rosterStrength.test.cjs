const {test} = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {rosterStrength} = require('./rosterStrength.js');

test('roster counts a wounded scout once and follows treatment and death',()=>{
  const scout = {soldiers:[{alive:true,injured:true},{alive:false,injured:true},{alive:true}]};
  assert.equal(rosterStrength(scout).count,'2/3');
  assert.equal(rosterStrength(scout).marks,'FWD');
  scout.soldiers[0].injured=false;
  assert.equal(rosterStrength(scout).marks,'FFD');
  scout.soldiers[2].alive=false;
  scout.soldiers[2].captured=true;
  assert.equal(rosterStrength(scout).marks,'FDC');
  assert.match(rosterStrength(scout).detail,/1 dead .*1 captured/);
});

test('roster shows a full section, actual split sizes, and vehicle hull instead of crew guesses',()=>{
  const soldiers = Array.from({length:12},()=>({alive:true}));
  assert.equal(rosterStrength({soldiers}).count,'12/12');
  assert.equal(rosterStrength({soldiers:soldiers.slice(6)}).count,'6/6');
  const tank = {isVehicle:true,alive:true,hp:80,maxHp:160};
  assert.equal(rosterStrength(tank).count,'50%');
  tank.alive=false;
  assert.equal(rosterStrength(tank).count,'0%');
});

let JSDOM;
try { ({JSDOM}=require('jsdom')); } catch(e) { if(e.code!=='MODULE_NOT_FOUND') throw e; }
test('missile counts update without rebuilding the crew strip or discarding the role',{skip:!JSDOM},()=>{
  const {updateStrength} = require('./rosterStrength.js');
  const dom=new JSDOM('<button><span class="unit-role"></span><span data-callsign></span><small></small><span class="unit-at"></span><span class="unit-count"></span><span class="unit-strength"></span></button>');
  const button=dom.window.document.querySelector('button');
  const team={name:'Guided missile team',campaignName:'Crow',alive:true,maxAtgmAmmo:4,atgmAmmo:3,soldiers:[{alive:true},{alive:true,injured:true},{alive:false}]};
  updateStrength(button,team,'ATGM','Pinned');
  const first=button.querySelector('[data-state=F]');
  assert.ok(first);
  assert.equal(button.querySelector('.unit-at').textContent,'AT 3');
  team.atgmAmmo=0;
  updateStrength(button,team,'ATGM','Pinned');
  assert.equal(button.querySelector('[data-state=F]'),first);
  assert.equal(button.querySelector('.unit-at').textContent,'AT 0');
  assert.equal(button.querySelector('.unit-role').textContent,'ATGM');
  assert.equal(button.querySelector('[data-callsign]').textContent,'Crow');
  assert.match(button.getAttribute('aria-label'),/1 wounded/);
  dom.window.close();
});
