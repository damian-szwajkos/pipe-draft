// Practice scenarios: a brief, a starter Jenkinsfile and a set of checks.
// "Check my setup" simulates the learner's Jenkinsfile for every build in the
// scenario's test (a push, a PR, a tag, a failing test, ...) and runs each check
// against the analysis and those builds. The same shape as KubeDraft's scenarios.
//
// Scenario = {
//   id, title, tagline, industry, difficulty: 'beginner'|'intermediate'|'advanced', estMinutes, accent,
//   concepts: [conceptId], story, facts: [{label, value}], goals: [string], constraints: [string], hints: [string],
//   starter: Jenkinsfile, jobs?: [{ name, source }] (other pipeline jobs the test can start; read-only),
//   test: { project?, contexts: [context (see engine/contexts.js) + { note }] },
//   checks: [{ id, title, category: 'core'|'bonus'|'antipattern', why, hint, concepts?, test(ctx) -> boolean | {pass, detail} }],
//   reference: { source, walkthrough: [string] },
// }
// For an 'antipattern' check, pass = the anti-pattern is absent.

import { analyze, simulate, flattenView, fmtDur } from './engine/engine.js';
import { normalizeContext } from './engine/contexts.js';
import { makeJobResolver, chainRuns } from './engine/jobs.js';

const PROGRESS_KEY = 'pipedraft:progress';

// ---------------------------------------------------------------- the test

/** The scenario's builds, as run contexts with stable ids (so the UI and the checks agree). */
export function testContexts(scenario) {
  const project = scenario.test?.project || 'shop-api';
  return (scenario.test?.contexts || []).map((c, i) => normalizeContext({ job: project, ...c, id: `t${i}-${scenario.id}` }));
}

/** Analyse the Jenkinsfile and simulate every build of the test. */
export function runTest(scenario, source) {
  const analysis = analyze(source);
  const errors = analysis.diagnostics.filter((d) => d.severity === 'error');
  const broken = !analysis.ok || !analysis.model || errors.length > 0;
  const contexts = testContexts(scenario);
  const runs = new Map();
  if (!broken) {
    const jobs = (scenario.jobs || []).map((j, i) => ({ id: `job-${i}`, name: j.name, analysis: analyze(j.source) }));
    for (const c of contexts) {
      const resolveJob = makeJobResolver({ project: c.job, main: analysis, jobs });
      runs.set(c.name, simulate(analysis, c, { resolveJob }));
    }
  }
  return { analysis, errors, broken, contexts, runs };
}

// ---------------------------------------------------------------- what checks see

/** Source without comments, so a check never passes on a commented-out line. */
export function stripComments(src) {
  let out = '';
  let i = 0;
  let quote = null;
  while (i < src.length) {
    const c = src[i];
    if (quote) {
      out += c;
      if (c === '\\') { out += src[i + 1] ?? ''; i += 2; continue; }
      if (src.startsWith(quote, i)) { out += quote.slice(1); i += quote.length; quote = null; continue; }
      i++;
      continue;
    }
    if (src.startsWith("'''", i) || src.startsWith('"""', i)) { quote = src.slice(i, i + 3); out += quote; i += 3; continue; }
    if (c === "'" || c === '"') { quote = c; out += c; i++; continue; }
    if (src.startsWith('//', i)) { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (src.startsWith('/*', i)) { const end = src.indexOf('*/', i + 2); i = end < 0 ? src.length : end + 2; continue; }
    out += c;
    i++;
  }
  return out;
}

const STARTED = new Set(['success', 'failure', 'unstable', 'aborted']);

/**
 * The object every check receives.
 *   ctx.result('Pull request')            -> 'SUCCESS' | 'FAILURE' | ...
 *   ctx.stage('Pull request', 'Deploy')   -> the stage's result ({ status, reason, ... }) or null
 *   ctx.ran('Pull request', 'Deploy')     -> true when the stage started (it may have failed)
 *   ctx.steps('Tag v2.4.0', 'Release')    -> steps that ran, optionally only in one stage
 *   ctx.ranCommand(ctxName, /helm/)       -> sh/bat commands (and other step labels) that match
 *   ctx.code / ctx.has(/re/)              -> the Jenkinsfile without comments
 *   ctx.stageCode('Deploy')               -> the source of one stage (declarative or scripted)
 *   ctx.diag(/re/)                        -> static diagnostics whose message matches
 *   ctx.warned(ctxName, /re/)             -> runtime warnings of one build
 *   ctx.log(ctxName)                      -> the console log as text
 */
export function makeContext(run) {
  const { analysis, runs } = run;
  const code = stripComments(analysis.text || '');
  const nodes = analysis.viewTree ? flattenView(analysis.viewTree).map((x) => x.node) : [];
  const get = (ctxName) => {
    const r = runs.get(ctxName);
    if (!r) throw new Error(`No build named "${ctxName}" in this scenario's test`);
    return r;
  };
  const stageOf = (r, name) => Object.values(r.stages || {}).find((s) => s && s.name === name) || null;
  // view ids of a stage and every stage nested in it (parallel branches, sequential stages, matrix cells)
  const subtreeIds = (name) => {
    const ids = new Set();
    const walk = (n) => {
      ids.add(n.id);
      for (const it of n.children?.items || []) (it.kind === 'par' ? it.items : [it]).forEach(walk);
    };
    nodes.filter((n) => n.name === name).forEach(walk);
    return ids;
  };
  const steps = (ctxName, stageName) => {
    const r = get(ctxName);
    if (!stageName) return r.steps;
    const ids = subtreeIds(stageName);
    // simulated ids may carry a suffix for repeated or matrix stages ("s3@1", "s3#linux")
    return r.steps.filter((st) => st.stage != null && (ids.has(st.stage) || [...ids].some((id) => String(st.stage).startsWith(id) && /^\W/.test(String(st.stage).slice(id.length)))));
  };
  const text = (st) => `${st.command || ''}\n${st.label || ''}`;
  const node = (name) => nodes.find((n) => n.name === name) || null;
  return {
    source: analysis.text,
    code,
    analysis,
    model: analysis.model,
    runs,
    contexts: run.contexts,
    errors: run.errors,
    has: (re) => re.test(code),
    node,
    stageCode(name) {
      const n = node(name);
      return n && n.s != null && n.e != null ? stripComments(analysis.text.slice(n.s, n.e)) : '';
    },
    diag: (re) => analysis.diagnostics.filter((d) => re.test(d.message)),
    run: get,
    result: (ctxName) => get(ctxName).result,
    stage: (ctxName, name) => stageOf(get(ctxName), name),
    ran(ctxName, name) {
      const s = stageOf(get(ctxName), name);
      return !!s && STARTED.has(s.status);
    },
    status: (ctxName, name) => stageOf(get(ctxName), name)?.status ?? 'missing',
    steps,
    ranCommand: (ctxName, re, stageName) => steps(ctxName, stageName).filter((st) => st.status !== 'not-run' && re.test(text(st))),
    warned: (ctxName, re) => get(ctxName).warnings.filter((w) => re.test(w.message)),
    log: (ctxName) => get(ctxName).log.map((l) => l.text).join('\n'),
    downstream: (ctxName) => chainRuns(get(ctxName)).slice(1),
    duration: (ctxName) => get(ctxName).duration,
    fmtDur,
  };
}

// ---------------------------------------------------------------- evaluate

export function evaluate(scenario, source) {
  const run = runTest(scenario, source);
  const ctx = makeContext(run);
  const results = scenario.checks.map((c) => {
    let pass = false;
    let detail = '';
    if (run.broken) {
      detail = run.errors.length ? `The Jenkinsfile does not compile yet: ${run.errors[0].message}` : 'The Jenkinsfile does not compile yet.';
    } else {
      try {
        const r = c.test(ctx);
        if (r && typeof r === 'object') { pass = !!r.pass; detail = r.detail || ''; } else pass = !!r;
      } catch (e) {
        pass = false;
        detail = 'This check could not run on your Jenkinsfile.';
      }
    }
    return { id: c.id, title: c.title, category: c.category, why: c.why, hint: c.hint, concepts: c.concepts || [], pass, detail };
  });
  const core = results.filter((r) => r.category === 'core');
  const bonus = results.filter((r) => r.category === 'bonus');
  const anti = results.filter((r) => r.category === 'antipattern');
  const max = core.length * 3 + bonus.length;
  const got = core.filter((r) => r.pass).length * 3 + bonus.filter((r) => r.pass).length;
  const penalty = anti.filter((r) => !r.pass).length * 10;
  const score = Math.max(0, Math.round((max ? (got / max) * 100 : 100) - penalty));
  const passed = !run.broken && core.every((r) => r.pass) && anti.every((r) => r.pass);
  return { score, passed, results, run, evaluatedAt: Date.now() };
}

// ---------------------------------------------------------------- progress (this browser only)

export function getProgress() {
  try { return JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}') || {}; } catch { return {}; }
}

export function saveProgress(id, patch) {
  const all = getProgress();
  all[id] = { ...(all[id] || {}), ...patch };
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(all)); } catch { /* storage unavailable */ }
  return all[id];
}

export function recordAttempt(id, ev, source) {
  const cur = getProgress()[id] || { attempts: 0, bestScore: 0, passed: false };
  return saveProgress(id, { attempts: cur.attempts + 1, bestScore: Math.max(cur.bestScore || 0, ev.score), passed: cur.passed || ev.passed, source, lastScore: ev.score });
}
