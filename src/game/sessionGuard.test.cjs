'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {sessionGuard} = require('./sessionGuard.js');

function fixture(protocol='https:') {
  const win = new EventTarget();
  const stack = [{map:'orchard'}];
  win.location = {protocol};
  win.history = {
    get state() { return stack.at(-1); },
    pushState(entry) { stack.push(entry); },
    back() { stack.pop(); win.dispatchEvent(new Event('popstate')); }
  };
  let menus = 0;
  let live = true;
  const guard = sessionGuard(win, () => live, () => menus++);
  return {win, stack, guard, menus:()=>menus, finish:()=>live=false,
    warned:()=>!win.dispatchEvent(new Event('beforeunload', {cancelable:true}))};
}

test('Back pauses once, resuming re-arms and an explicit exit consumes only the game entry', () => {
  const {win,stack,guard,menus,warned,finish} = fixture();
  guard.arm();
  guard.arm();
  assert.equal(stack.length,2);
  assert.equal(win.history.state.map,'orchard');
  win.history.back();
  assert.equal(menus(),1);
  assert.equal(stack.length,1);
  assert.ok(warned());
  guard.arm();
  finish();
  assert.ok(!warned());
  guard.release();
  assert.equal(stack.length,1);
  assert.equal(menus(),1);
});

test('A second Back is allowed and leaving from the menu never pops an extra page', () => {
  const {win,stack,guard,menus,warned} = fixture();
  guard.arm();
  win.history.back();
  win.history.back();
  guard.release();
  assert.equal(menus(),1);
  assert.equal(stack.length,0);
  assert.ok(!warned());
});

test('Offline and restricted browsers can play with only the native warning', () => {
  for (const protocol of ['file:', 'https:']) {
    const {win,stack,guard,warned} = fixture(protocol);
    win.history.pushState = () => { throw new Error('Denied'); };
    guard.arm();
    assert.ok(warned());
    guard.release();
    assert.equal(stack.length,1);
    assert.ok(!warned());
  }
});
