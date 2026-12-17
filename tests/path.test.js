import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PATH } from '../src/site/path-content.js';
import { SECTIONS, GROUPS, GUIDE_FOR_CONCEPT } from '../src/site/guide-content.js';
import { pathStatus, nextAfter, stepInfo, stageOf } from '../src/site/path-progress.js';
import { SCENARIOS } from '../src/scenarios/index.js';
import { CONCEPTS } from '../src/concepts.js';
import { EXAMPLES } from '../src/examples.js';

const steps = PATH.flatMap((st) => st.steps.map((s) => ({ ...s, stage: st })));
const LEVEL = { beginner: 0, intermediate: 1, advanced: 2 };

test('every path step points at something that exists', () => {
  for (const s of steps) assert.ok(stepInfo(s), `${s.kind}:${s.id} does not exist`);
});

test('every guide section and every scenario is on the path exactly once', () => {
  const count = (kind, id) => steps.filter((s) => s.kind === kind && s.id === id).length;
  for (const s of SECTIONS) assert.equal(count('read', s.id), 1, `guide section ${s.id}`);
  for (const s of SCENARIOS) assert.equal(count('scenario', s.id), 1, `scenario ${s.id}`);
});

test('advanced scenarios sit only in advanced stages, and difficulty never drops two levels', () => {
  let max = 0;
  for (const s of steps.filter((x) => x.kind === 'scenario')) {
    const sc = SCENARIOS.find((x) => x.id === s.id);
    const lvl = LEVEL[sc.difficulty];
    if (sc.difficulty === 'advanced') assert.equal(s.stage.level, 'advanced', `${s.id} is advanced but stage ${s.stage.id} is not`);
    assert.ok(lvl >= max - 1, `${s.id} (${sc.difficulty}) comes after a harder scenario`);
    max = Math.max(max, lvl);
  }
});

test('a scenario comes after the topics it relies on are read', () => {
  // every concept of a scenario that has a guide section is read before (or in the same stage as) the scenario
  const order = new Map(steps.map((s, i) => [`${s.kind}:${s.id}`, i]));
  for (const sc of SCENARIOS) {
    const at = order.get(`scenario:${sc.id}`);
    for (const c of sc.concepts) {
      const sec = GUIDE_FOR_CONCEPT[c];
      if (!sec) continue;
      const readAt = order.get(`read:${sec}`);
      const sameStage = steps[readAt].stage.id === steps[at].stage.id;
      assert.ok(readAt < at || sameStage || stageOf('read', sec).index <= stageOf('scenario', sc.id).index + 1,
        `${sc.id} uses "${c}", taught in ${sec}, which comes much later`);
    }
  }
});

test('every concept is explained in a guide section', () => {
  for (const id of Object.keys(CONCEPTS)) assert.ok(GUIDE_FOR_CONCEPT[id], `concept ${id} has no Basics section`);
  for (const s of SECTIONS) for (const c of s.concepts || []) assert.ok(CONCEPTS[c], `section ${s.id}: unknown concept ${c}`);
});

test('guide sections are well formed and their links resolve', () => {
  const ids = SECTIONS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, 'section ids are unique');
  const groups = new Set(GROUPS.map((g) => g.id));
  for (const s of SECTIONS) {
    assert.ok(groups.has(s.group), `${s.id}: unknown group ${s.group}`);
    assert.ok(s.title && s.lead && s.docs, `${s.id}: needs title, lead and docs`);
    for (const t of s.tryIt || []) {
      const ex = t.href.match(/example=([\w-]+)/)?.[1];
      const sc = t.href.match(/\?s=([\w-]+)/)?.[1];
      if (ex) assert.ok(EXAMPLES.some((e) => e.id === ex), `${s.id}: no example ${ex}`);
      else if (sc) assert.ok(SCENARIOS.some((x) => x.id === sc), `${s.id}: no scenario ${sc}`);
      else assert.fail(`${s.id}: try-it link ${t.href} is neither an example nor a scenario`);
    }
  }
});

test('pathStatus counts progress and finds the next step', () => {
  const empty = pathStatus({ guide: {}, scenarios: {} });
  assert.equal(empty.done, 0);
  assert.equal(empty.total, steps.length);
  assert.deepEqual([empty.next.kind, empty.next.id], [steps[0].kind, steps[0].id]);
  assert.ok(empty.minutesLeft > 0);

  const first = PATH[0];
  const guide = Object.fromEntries(first.steps.map((s) => [s.id, { read: true }]));
  const st = pathStatus({ guide, scenarios: { 'pr-deploys': { attempts: 2, passed: false } } });
  assert.equal(st.stages[0].complete, true);
  assert.equal(st.done, first.steps.length);
  assert.equal(st.next.stage, PATH[1].id);
  assert.equal(st.stages[1].items.find((i) => i.id === 'pr-deploys').started, true);

  const all = pathStatus({
    guide: Object.fromEntries(SECTIONS.map((s) => [s.id, { read: true }])),
    scenarios: Object.fromEntries(SCENARIOS.map((s) => [s.id, { passed: true }])),
  });
  assert.equal(all.complete, true);
  assert.equal(all.next, null);
});

test('nextAfter suggests the next unfinished step after a scenario', () => {
  const state = { guide: {}, scenarios: { 'pr-deploys': { passed: true } } };
  const n = nextAfter('scenario', 'pr-deploys', state);
  const i = steps.findIndex((s) => s.kind === 'scenario' && s.id === 'pr-deploys');
  assert.deepEqual([n.kind, n.id], [steps[i + 1].kind, steps[i + 1].id]);
  // the last step: wraps to the first unfinished one
  const last = steps[steps.length - 1];
  const w = nextAfter(last.kind, last.id, { guide: {}, scenarios: {} });
  assert.deepEqual([w.kind, w.id], [steps[0].kind, steps[0].id]);
});
