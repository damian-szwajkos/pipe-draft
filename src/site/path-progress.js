// Learning path progress. Everything is stored per browser, in two keys:
//   pipedraft:guide     { [sectionId]: { read: true, at } }      (written here, by learn.html)
//   pipedraft:progress  { [scenarioId]: { passed, bestScore } }  (written by src/practice.js)
// This module only reads the second, so its format stays owned by the code that writes it.
import { PATH } from './path-content.js';
import { SECTIONS } from './guide-content.js';
import { SCENARIOS } from '../scenarios/index.js';

const GUIDE_KEY = 'pipedraft:guide';
const PROGRESS_KEY = 'pipedraft:progress';
const READ_MINUTES = 4;

const readJSON = (key) => {
  try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { return {}; }
};

export function getGuideRead() { return readJSON(GUIDE_KEY); }
export function setGuideRead(id, on) {
  const all = getGuideRead();
  if (on) all[id] = { read: true, at: Date.now() };
  else delete all[id];
  try { localStorage.setItem(GUIDE_KEY, JSON.stringify(all)); } catch { /* storage unavailable */ }
  return all;
}

export function readState() {
  return { guide: getGuideRead(), scenarios: readJSON(PROGRESS_KEY) };
}

const SECTION = new Map(SECTIONS.map((s) => [s.id, s]));
const SCENARIO = new Map(SCENARIOS.map((s) => [s.id, s]));

// Title, link and size of a step, from the thing it points at.
export function stepInfo(step) {
  if (step.kind === 'read') {
    const s = SECTION.get(step.id);
    return s && { title: s.title, href: `learn.html#${s.id}`, minutes: READ_MINUTES, label: 'Read', sub: s.kind };
  }
  if (step.kind === 'scenario') {
    const s = SCENARIO.get(step.id);
    return s && { title: s.title, href: `play.html?s=${encodeURIComponent(s.id)}`, minutes: Number(s.estMinutes) || 0, label: 'Scenario', sub: s.industry, level: s.difficulty };
  }
  return null;
}

export function isDone(step, state) {
  if (step.kind === 'read') return !!state.guide[step.id]?.read;
  if (step.kind === 'scenario') return !!state.scenarios[step.id]?.passed;
  return false;
}

// Some progress short of done (a scenario attempted), for the "in progress" dot.
export function isStarted(step, state) {
  if (step.kind === 'scenario') return (Number(state.scenarios[step.id]?.attempts) || 0) > 0;
  return false;
}

export function pathStatus(state = readState()) {
  let done = 0, total = 0, minutesLeft = 0, next = null;
  const stages = PATH.map((st, si) => {
    const items = st.steps.map((step) => {
      const info = stepInfo(step);
      const ok = isDone(step, state);
      const item = { ...step, info, done: ok, started: !ok && isStarted(step, state), stage: st.id, stageIndex: si };
      if (!ok && info) minutesLeft += info.minutes;
      if (!ok && !next && info) next = item;
      return item;
    }).filter((i) => i.info);
    const d = items.filter((i) => i.done).length;
    done += d; total += items.length;
    return { ...st, index: si, items, done: d, total: items.length, complete: items.length > 0 && d === items.length };
  });
  return { stages, done, total, minutesLeft, next, complete: total > 0 && done === total };
}

// The step to suggest after finishing `kind`/`id`: the next unfinished one later in the path,
// else the first unfinished one anywhere. null once everything is done.
export function nextAfter(kind, id, state = readState()) {
  const { stages } = pathStatus(state);
  const flat = stages.flatMap((s) => s.items);
  const at = flat.findIndex((i) => i.kind === kind && i.id === id);
  const later = flat.slice(at + 1).find((i) => !i.done);
  return later || flat.find((i) => !i.done && !(i.kind === kind && i.id === id)) || null;
}

// The stage a step belongs to (for "Stage 3 of 6" labels).
export function stageOf(kind, id) {
  const i = PATH.findIndex((s) => s.steps.some((x) => x.kind === kind && x.id === id));
  return i < 0 ? null : { index: i, stage: PATH[i], count: PATH.length };
}

export function resetPath() {
  for (const k of [GUIDE_KEY, PROGRESS_KEY]) {
    try { localStorage.removeItem(k); } catch { /* storage unavailable */ }
  }
}
