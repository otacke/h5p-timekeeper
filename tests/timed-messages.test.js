import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import Timer from '../src/scripts/services/timer.js';
import TimedMessages from '../src/scripts/services/timed-messages.js';

test('both countdown modes offer timed messages using their existing time widgets', () => {
  const fields = JSON.parse(readFileSync(new URL('../semantics.json', import.meta.url)));
  for (const [name, widget] of [['datetimeGroup', 'datetime'], ['startTimeGroup', 'timecode']]) {
    const group = fields.find((item) => item.name === name);
    const list = group.fields.find((item) => item.name === 'timedMessages');
    assert.equal(list?.type, 'list');
    assert.equal(list.optional, true);
    assert.equal(list.field.fields.find((item) => item.name === 'time').widget, widget);
    assert.equal(list.field.fields.find((item) => item.name === 'text').type, 'text');
  }
});

test('all editor translations include both message lists in the same positions', () => {
  const directory = new URL('../language/', import.meta.url);
  const fields = JSON.parse(readFileSync(new URL('../semantics.json', import.meta.url)));
  for (const filename of readdirSync(directory).filter((name) => name.endsWith('.json'))) {
    const { semantics } = JSON.parse(readFileSync(new URL(filename, directory)));
    fields.forEach((group, index) => {
      const position = group.fields?.findIndex((item) => item.name === 'timedMessages');
      if (position >= 0) {
        const list = semantics[index].fields[position];
        assert.ok(list.label && list.entity && list.field.label, filename);
        assert.ok(list.field.fields[0].description && list.field.fields[1].label, filename);
      }
    });
  }
});

test('a quick pause and resume does not skip the remaining countdown', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100000 });
  const ticks = [];
  const timer = new Timer({ interval: 250 }, { onTick: (time) => ticks.push(time) });
  timer.start(5000);
  timer.pause();
  t.mock.timers.tick(50);
  timer.resume();
  t.mock.timers.tick(250);
  assert.deepEqual(ticks, [4750]);
  timer.stop();
});

test('messages trigger once, in chronological order, even across a delayed tick', () => {
  const messages = new TimedMessages([
    { time: 1, text: 'Last' },
    { time: 5, text: 'Start' },
    { time: 3, text: 'First' },
    { time: '3', text: 'Second' },
  ]);
  messages.start(5000);
  assert.deepEqual(messages.getDue(5000), ['Start']);
  assert.deepEqual(messages.getDue(3001), []);
  assert.deepEqual(messages.getDue(900), ['First', 'Second', 'Last']);
  assert.deepEqual(messages.getDue(800), []);

  messages.start(5000);
  assert.deepEqual(messages.getDue(5000), ['Start']);
});

test('date-based countdowns do not drift when a tick takes time to render', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100000 });
  const ticks = [];
  const timer = new Timer({ interval: 250, targetTimeMs: 105000 }, {
    onTick: (time) => {
      ticks.push(time);
      t.mock.timers.setTime(Date.now() + 20);
    },
  });
  timer.start(5000);
  t.mock.timers.tick(250);
  t.mock.timers.tick(250);
  assert.deepEqual(ticks, [4750, 4480]);
  timer.stop();
});

test('a restored countdown skips past messages and leaves expiry to the finished message', () => {
  const messages = new TimedMessages([
    { time: 20, text: 'Past' },
    { time: 5, text: 'Five seconds left' },
    { time: 1, text: 'One second left' },
  ]);
  messages.start(10000);
  assert.deepEqual(messages.getDue(10000), []);
  assert.deepEqual(messages.getDue(5000), ['Five seconds left']);
  assert.deepEqual(messages.getDue(0), []);
  assert.deepEqual(messages.getDue(-10), []);
});

test('date-based messages respect time zones and the target date', () => {
  const messages = new TimedMessages([
    { time: '2026-01-01T11:00:00Z', text: 'Before opening' },
    { time: '2026-01-01T12:59:30+01:00', text: 'Thirty seconds left' },
    { time: '2026-01-01T12:00:01Z', text: 'Too late' },
    { time: 'invalid', text: 'Invalid' },
  ], Date.parse('2026-01-01T12:00:00Z'));
  messages.start(60000);
  assert.deepEqual(messages.getDue(30001), []);
  assert.deepEqual(messages.getDue(30000), ['Thirty seconds left']);
  assert.deepEqual(messages.getDue(1), []);
});

test('invalid and empty entries are ignored', () => {
  const messages = new TimedMessages([
    null,
    { time: 'invalid', text: 'Unknown' },
    { time: true, text: 'Invalid type' },
    { time: -1, text: 'Negative' },
    { time: 0, text: 'Expired' },
    { time: 5, text: '  ' },
    { time: 5 },
  ]);
  messages.start(10000);
  assert.deepEqual(messages.getDue(1), []);
});
