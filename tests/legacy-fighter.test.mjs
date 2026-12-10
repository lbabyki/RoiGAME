import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { PuppetDuelist } from '../dist/fighter.js';

const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/legacy-controls.json', import.meta.url), 'utf8'));
assert.equal(fixture.schemaVersion, 1);

const neutral = {
  moveAxis: 0,
  bodyElevation: 0.52,
  torsoLean: 0,
  jump: false,
  kick: false,
  swordTargetRel: null,
  swordAngleWorld: null,
};

function simulate(id) {
  const scenario = fixture.cases.find((item) => item.id === id);
  assert.ok(scenario, `Missing fixture ${id}`);
  const { left, right, groundY } = fixture.arena;
  const player = new PuppetDuelist(true, scenario.startX, groundY);
  const opponent = new PuppetDuelist(false, scenario.opponentX, groundY);
  const input = { ...neutral };
  const history = [];
  let jumpEvents = 0;
  let nextEvent = 0;
  const stepSeconds = fixture.stepMs / 1000;

  for (let frame = 0; frame < Math.ceil(scenario.durationMs / fixture.stepMs); frame++) {
    const atMs = frame * fixture.stepMs;
    while (nextEvent < scenario.events.length && scenario.events[nextEvent].atMs <= atMs) {
      const { atMs: _eventTime, ...changes } = scenario.events[nextEvent];
      Object.assign(input, changes);
      nextEvent++;
    }
    player.update(stepSeconds, opponent, groundY, left, right, input, true, {
      onWhoosh: () => {},
      onJump: () => { jumpEvents++; },
    });
    const blade = player.getBladeSegment(1.15);
    history.push({
      atMs,
      x: player.x,
      y: player.y,
      grounded: player.isGrounded,
      hurtboxHeight: player.getHurtbox().h,
      bladeLength: Math.hypot(blade.tip.x - blade.hilt.x, blade.tip.y - blade.hilt.y),
    });
  }
  return { player, opponent, history, jumpEvents, scenario };
}

test('di chuyển theo hướng yêu cầu và không vượt biên sân', () => {
  const right = simulate('walk-right');
  const left = simulate('walk-left');
  const boundary = simulate('right-boundary');
  assert.ok(right.player.x > right.scenario.startX + 40);
  assert.ok(left.player.x < left.scenario.startX - 40);
  for (const sample of [...right.history, ...left.history, ...boundary.history]) {
    assert.ok(sample.x >= fixture.arena.left - 0.001 && sample.x <= fixture.arena.right + 0.001);
  }
  assert.ok(Math.abs(boundary.player.x - fixture.arena.right) < 0.001);
});

test('cúi thu nhỏ hurtbox rồi trở về khi thả', () => {
  const { player, history } = simulate('crouch-release');
  const initialHeight = new PuppetDuelist(true, 200, fixture.arena.groundY).getHurtbox().h;
  const lowestHeight = Math.min(...history.map((sample) => sample.hurtboxHeight));
  assert.ok(lowestHeight < initialHeight - 20);
  assert.ok(player.getHurtbox().h > lowestHeight + 20);
});

test('xung nhảy một lần, rời đất rồi đáp đất', () => {
  const { history, jumpEvents, player } = simulate('jump-once');
  assert.equal(jumpEvents, 1);
  assert.ok(history.some((sample) => sample.y < fixture.arena.groundY - 30));
  assert.ok(player.isGrounded);
  assert.ok(Math.abs(player.y - fixture.arena.groundY) < 0.001);
});

test('kiếm giữ chiều dài và reset khôi phục trạng thái hiệp', () => {
  const { player, opponent, history } = simulate('walk-right');
  for (const sample of history) assert.ok(Math.abs(sample.bladeLength - player.bladeLength) < 0.001);
  player.applyHit(25, 100, -50, opponent);
  assert.equal(player.hp, 75);
  player.reset(200, fixture.arena.groundY);
  assert.equal(player.hp, 100);
  assert.equal(player.x, 200);
  assert.equal(player.y, fixture.arena.groundY);
  assert.equal(player.isKO, false);
});
