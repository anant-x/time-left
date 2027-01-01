import assert from 'node:assert/strict';
import test from 'node:test';
import { Board } from '../site/js/board.js';
import { DEADLINES } from '../site/js/deadlines.js';

const NOW = Date.parse('2027-01-02T00:00:00Z');
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const make = (more = {}) => new Board({ now: () => NOW, zone: 'Asia/Kolkata', storage: memory(), ...more });

test('every deadline has a real time, a secure source and a check date', () => {
  for (const d of DEADLINES) {
    assert.ok(Number.isFinite(Date.parse(d.closesAt)), d.id);
    assert.equal(new URL(d.source).protocol, 'https:');
    assert.match(d.checkedOn, /^\d{4}-\d\d-\d\d$/);
  }
  assert.equal(new Set(DEADLINES.map((d) => d.id)).size, DEADLINES.length);
});

test('shows a deadline in the visitor’s zone', () => {
  const at = (zone) => make({ zone }).state().deadlines.find((d) => d.id === 'future-agi').closesForVisitor;
  assert.match(at('Asia/Kolkata'), /15 Jan 2027.*23:59/);
  assert.match(at('America/Los_Angeles'), /15 Jan 2027.*10:29/);
  assert.match(at('Asia/Tokyo'), /16 Jan 2027.*03:29/);
});

test('a plan that fits, and one that fails on a later deadline', () => {
  const b = make();
  b.addOwn('Essay', '2027-01-04T05:30', 4); // two days away in Kolkata
  b.addOwn('Project', '2027-01-06T05:30', 8); // four days away
  assert.equal(b.check(3).fits, true); // 12 hours of work, 12 hours to do it in
  const tight = b.check(2);
  assert.equal(tight.fits, false);
  assert.equal(tight.firstProblem.name, 'Project');
  assert.equal(tight.firstProblem.hoursShort, 4);
});

test('the check agrees with working hour by hour, on 2,000 random plans', () => {
  let seed = 7;
  const random = (n) => ((seed = (seed * 48271) % 2147483647) % n) + 1;
  for (let i = 0; i < 2000; i++) {
    const b = make();
    const items = Array.from({ length: random(6) }, (_, j) => ({ days: random(20), hours: random(30), name: `t${j}` }));
    for (const t of items) b.addOwn(t.name, new Date(NOW + t.days * 864e5 + 5.5 * 36e5).toISOString().slice(0, 16), t.hours);
    const perDay = random(12);
    // Spend each day's hours on whatever closes first. Everything must be finished on time.
    const todo = items.map((t) => ({ ...t })).sort((x, y) => x.days - y.days);
    let late = false;
    for (let day = 1; todo.some((t) => t.hours > 0); day++) {
      let free = perDay;
      for (const t of todo) { const use = Math.min(free, t.hours); if (use > 0 && day > t.days) late = true; t.hours -= use; free -= use; }
    }
    assert.equal(b.check(perDay).fits, !late, JSON.stringify({ items, perDay }));
  }
});

test('refuses bad input and changes nothing', () => {
  const b = make();
  const bad = [
    b.add('no-such', 5), b.add('future-agi', 0), b.add('future-agi', 501), b.add('future-agi', NaN), b.addOwn(' ', '2027-01-20T10:00', 1),
    b.addOwn('x', '2027-02-30T10:00', 1), b.addOwn('x', 'tomorrow', 1), b.addOwn('x', '2026-12-01T10:00', 1), b.remove('nothing'), b.check(3), b.check(0), b.check(25),
  ];
  for (const r of bad) { assert.equal(r.ok, false); assert.ok(r.reason); }
  assert.deepEqual(b.state().plan, []);
});

test('refuses a time the clocks skip, and takes one on either side', () => {
  const b = make({ zone: 'America/New_York' });
  assert.equal(b.addOwn('x', '2027-03-14T02:30', 1).ok, false);
  b.addOwn('before', '2027-03-14T01:30', 1);
  b.addOwn('after', '2027-03-14T03:30', 1);
  assert.deepEqual(b.state().plan.map((p) => p.closesAt), ['2027-03-14T06:30:00.000Z', '2027-03-14T07:30:00.000Z']);
});

test('adding again changes the hours, and the plan survives a reload', () => {
  const storage = memory();
  const b = make({ storage });
  b.add('future-agi', 10);
  b.add('future-agi', 20);
  assert.deepEqual(make({ storage }).state().plan.map((p) => [p.id, p.hoursNeeded]), [['future-agi', 20]]);
});

test('a damaged saved plan is ignored', () => {
  for (const saved of ['{', '5', '[null,{"id":1}]', '[{"id":"a","name":"b","closesAt":"x","hoursNeeded":1}]']) {
    assert.deepEqual(make({ storage: { getItem: () => saved, setItem() {} } }).state().plan, []);
  }
});

test('a closed deadline cannot be added', () => {
  const b = make({ now: () => Date.parse('2028-01-01T00:00:00Z') });
  assert.equal(b.add('future-agi', 5).ok, false);
  assert.ok(b.state().deadlines.every((d) => d.closed && d.hoursLeft === 0));
});
