const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {enemyCommander} = require('./commanderProfiles.js');

test('three recurring commanders keep their doctrine on return, with different mission clues', () => {
  const profiles = [0,1,2,3,4].map(enemyCommander);
  assert.deepEqual(profiles.map(p => p.style),
    ['Cautious','Opportunistic','Aggressive','Cautious','Aggressive']);
  assert.equal(new Set(profiles.map(p => p.name)).size,3);
  assert.equal(new Set(profiles.map(p => p.brief)).size,5);
  assert.equal(profiles[0].name,profiles[3].name);
  assert.equal(profiles[2].name,profiles[4].name);
  for (const key of ['counterDelay','counterCooldown','shiftCooldown']) {
    assert.ok(profiles[0][key] > profiles[1][key] && profiles[1][key] > profiles[2][key]);
  }
  assert.ok(profiles.every(Object.isFrozen));
  for (const invalid of [undefined,null,5,-1,'0']) assert.equal(enemyCommander(invalid),undefined);
});
