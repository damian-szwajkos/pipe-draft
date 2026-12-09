import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS } from '../src/scenarios/index.js';
import { evaluate, testContexts } from '../src/practice.js';
import { CONCEPTS } from '../src/concepts.js';

const show = (ev) => ev.results.map((r) => `  ${r.pass ? '✓' : '✗'} [${r.category}] ${r.title}${r.detail ? ` — ${r.detail}` : ''}`).join('\n');

for (const s of SCENARIOS) {
  test(`${s.id}: the starter does not pass`, () => {
    const ev = evaluate(s, s.starter);
    assert.equal(ev.run.broken, false, `the starter should compile:\n${ev.run.errors.map((e) => e.message).join('\n')}`);
    assert.equal(ev.passed, false, `the starter passes:\n${show(ev)}`);
  });

  test(`${s.id}: the reference passes every core and anti-pattern check`, () => {
    const ev = evaluate(s, s.reference.source);
    const bad = ev.results.filter((r) => !r.pass && r.category !== 'bonus');
    assert.deepEqual(bad.map((r) => r.id), [], `failing:\n${show(ev)}`);
    assert.equal(ev.passed, true);
  });

  test(`${s.id}: the reference passes the bonus checks too`, () => {
    const ev = evaluate(s, s.reference.source);
    assert.deepEqual(ev.results.filter((r) => !r.pass).map((r) => r.id), [], show(ev));
  });

  test(`${s.id}: is well formed`, () => {
    for (const k of ['id', 'title', 'tagline', 'industry', 'story', 'starter']) assert.ok(s[k], `missing ${k}`);
    assert.ok(['beginner', 'intermediate', 'advanced'].includes(s.difficulty));
    assert.ok(s.goals.length && s.hints.length && s.reference.walkthrough.length);
    for (const c of s.concepts) assert.ok(CONCEPTS[c], `unknown concept ${c}`);
    for (const c of s.checks) {
      assert.ok(['core', 'bonus', 'antipattern'].includes(c.category), c.id);
      assert.ok(c.title && c.why && c.hint, `check ${c.id} needs title, why and hint`);
      for (const k of c.concepts || []) assert.ok(CONCEPTS[k], `unknown concept ${k} in ${c.id}`);
    }
    const names = testContexts(s).map((c) => c.name);
    assert.equal(new Set(names).size, names.length, 'test build names must be unique');
    assert.ok(s.checks.some((c) => c.category === 'core'));
  });

  for (const alt of s.alternatives || []) {
    test(`${s.id}: ${alt.name}`, () => {
      const ev = evaluate(s, alt.source);
      assert.equal(ev.passed, alt.pass, `${alt.pass ? 'should pass' : 'should not pass'}:\n${show(ev)}`);
    });
  }
}

test('scenario ids are unique', () => {
  const ids = SCENARIOS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
});
