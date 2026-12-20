const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../calc.js');

const pick = (o, party = 1) => Object.fromEntries(Object.entries(o).map(([k, d]) => [k, { d, party }]));
const HARD = { lotus: 'hard', damien: 'hard', lucid: 'hard', will: 'hard', gloom: 'hard', darknell: 'hard', hilla: 'hard' };
const NORMAL = Object.fromEntries(Object.keys(HARD).map(k => [k, 'normal']));
const state = (o = {}) => ({ ...C.defaultState('2026-12-17'), ...o });

test('파티 분배: 나누고 버린 뒤 3배', () => {
  assert.equal(C.gain(50, 4, false), 12);
  assert.equal(C.gain(50, 4, true), 36);
  assert.equal(C.gain(75, 4, true), 54);
});
test('퀘스트 합계는 6500', () => assert.equal(C.STAGES.reduce((a, s) => a + s.need, 0), 6500));
test('주 시작은 목요일', () => {
  assert.equal(C.weekStart('2026-12-20'), '2026-12-17');
  assert.equal(C.weekStart('2026-12-17'), '2026-12-17');
  assert.equal(C.weekStart('2026-12-23'), '2026-12-17');
});
test('공개된 기간표와 일치', () => {
  const bm = { blackmage: 'hard' };
  const f = (p, passWeek) => C.simulate(state({ passWeek, from: { 1: pick(p) } })).finishWeek;
  assert.equal(f({ ...HARD, ...bm }, 0), 10);
  assert.equal(f({ ...HARD, ...bm }, 1), 3);
  assert.equal(f(HARD, 0), 14);
  assert.equal(f(HARD, 1), 5);
  assert.equal(f(NORMAL, 0), 42);
});
test('공개된 13주 루트와 주차별로 일치', () => {
  const from = {
    2: pick({ lotus: 'normal', damien: 'normal', lucid: 'easy', will: 'easy' }),
    3: pick({ gloom: 'normal', darknell: 'normal' }),
    4: pick({ lucid: 'normal', will: 'normal' }),
    5: pick({ lotus: 'hard', damien: 'hard' }),
    8: pick({ hilla: 'normal' }),
  };
  const only = { 11: pick({ will: 'hard' }, 4), 12: pick({ lucid: 'hard' }, 4), 13: pick({ hilla: 'hard' }, 6) };
  const r = C.simulate(state({ passWeek: 1, from, only }));
  assert.deepEqual(r.weeks.slice(0, 13).map(w => w.gain), [0, 150, 285, 330, 570, 570, 570, 705, 705, 705, 684, 693, 615]);
  assert.equal(r.weeks[12].total, 6582);
  assert.equal(r.finishWeek, 13);
});
test('이미 잡은 보스는 첫 주에만 빠진다', () => {
  const r = C.simulate(state({ from: { 1: pick({ lotus: 'hard', will: 'hard' }) }, cleared: ['lotus'] }));
  assert.equal(r.weeks[0].gain, 75);
  assert.equal(r.weeks[1].gain, 125);
});
test('검은 마법사는 달마다 한 번', () => {
  const from = { 1: pick({ blackmage: 'hard' }) };
  const gains = s => C.simulate(state(s)).weeks.slice(0, 8).map(w => w.gain);
  assert.deepEqual(gains({ from }), [600, 0, 600, 0, 0, 0, 600, 0]);
  assert.deepEqual(gains({ from, cleared: ['blackmage'] }), [0, 0, 600, 0, 0, 0, 600, 0]);
  assert.deepEqual(gains({ from, only: { 3: { blackmage: { d: 'none', party: 1 } } } }), [600, 0, 0, 600, 0, 0, 600, 0]);
});
test('시작일 이전의 달은 세지 않는다', () => {
  const s = { ...C.defaultState('2027-01-03'), from: { 1: pick({ blackmage: 'hard' }) } };
  assert.equal(C.simulate(s).weeks[0].gain, 600);
});
test('패스는 고른 주차부터, 종료일 뒤에는 1배', () => {
  const r = C.simulate(state({ passWeek: 3, from: { 1: pick({ lotus: 'normal' }) } }));
  assert.deepEqual([1, 2, 12, 13].map(i => r.weeks[i].gain), [10, 30, 30, 10]);
});
test('보유 흔적과 남은 흔적은 다음 단계로 이월', () => {
  const r = C.simulate(state({ stage: 2, held: 450, from: { 1: pick({ will: 'hard' }) } }));
  assert.deepEqual([r.weeks[0].stage, r.weeks[0].have, r.weeks[0].need], [3, 25, 1000]);
  assert.deepEqual(r.weeks[0].cleared, [2]);
});
test('이미 충분하거나 보스가 없을 때', () => {
  assert.equal(C.simulate(state({ stage: 7, held: 1000 })).finishWeek, 0);
  assert.equal(C.simulate(state()).finishWeek, null);
});
test('공유 왕복과 깨진 값', () => {
  const s = state({ passWeek: 2, held: 120, from: { 1: pick({ lotus: 'hard' }, 3) } });
  assert.deepEqual(C.decode(C.encode(s)), s);
  assert.equal(C.decode('%%%'), null);
  const bad = C.sanitize({ start: '2026-99-99', stage: 99, held: -5, passWeek: 'x', cleared: ['<b>'], from: { 1: { lotus: { d: 'zzz', party: 99 }, nope: {} } } }, '2026-12-17');
  assert.deepEqual(bad, state());
});
test('확인한 주까지만 게이지에 반영되고, 고치면 다시 계산된다', () => {
  const s = state({ from: { 1: pick(HARD) } }); // 매주 470
  const at = o => C.progress({ ...s, ...o });
  assert.deepEqual(at({ done: 0 }), { stage: 0, have: 0 });
  assert.deepEqual(at({ done: 1 }), { stage: 0, have: 470 });
  assert.deepEqual(at({ done: 2 }), { stage: 1, have: 440 });
  assert.deepEqual(at({ done: 2, only: { 1: pick({ hilla: 'none' }) } }), { stage: 1, have: 350 });
  assert.equal(at({ done: 99 }).stage, 8);
  assert.deepEqual(C.progress(state({ stage: 0, held: 600 })), { stage: 1, have: 100 });
  assert.equal(C.decode(C.encode({ ...s, done: 2 })).done, 2);
  assert.equal(C.sanitize({ done: 'x' }).done, 0);
});
