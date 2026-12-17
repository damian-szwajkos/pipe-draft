// Practice mode in the playground (play.html?s=<id>): the Brief and Review tabs,
// hints, "Check my setup", the reference solution and progress.

import { evaluate, getProgress, saveProgress, recordAttempt, testContexts } from '../practice.js';
import { SCENARIOS } from '../scenarios/index.js';
import { CONCEPTS } from '../concepts.js';
import { GUIDE_FOR_CONCEPT } from '../site/guide-content.js';
import { nextAfter } from '../site/path-progress.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// `code` in brief text
const rich = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
const svg = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const ICON = {
  pass: svg('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.8 2.8L16.5 9.5"/>'),
  fail: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>'),
  anti: svg('<path d="M12 3.5l9 16H3z"/><path d="M12 10v4M12 17h.01"/>'),
  chev: svg('<path d="M7 10l5 5 5-5"/>'),
  ext: svg('<path d="M14 5h5v5M19 5l-8 8M18 14v5H5V6h5"/>'),
  bulb: svg('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V17h5v-1.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
};
const LEVEL = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };

/**
 * api: { scenario, getSource(), setSource(text), toast(msg), showTab(name), run() }
 * Returns { check(), onSource(text) }.
 */
export function mountPractice(api) {
  const S = api.scenario;
  const brief = document.getElementById('brief');
  const review = document.getElementById('review');
  const badge = document.getElementById('review-badge');
  const dlg = document.getElementById('ref-dialog');
  let hints = 0;
  let last = null;
  let openConcept = null;

  // ---------------------------------------------------------------- brief
  function renderBrief() {
    const p = getProgress()[S.id] || {};
    const tests = testContexts(S);
    const noteOf = (i) => S.test.contexts[i]?.note || '';
    brief.innerHTML = `
      <div class="b-meta">
        <span class="diff d-${esc(S.difficulty)}">${LEVEL[S.difficulty] || ''}</span>
        <span>${esc(S.industry)}</span><span>~${Number(S.estMinutes) || 15} min</span>
        ${p.passed ? `<span class="b-done">${ICON.check}Passed · best ${Math.round(p.bestScore || 0)}</span>` : p.attempts ? `<span>${p.attempts} attempt${p.attempts === 1 ? '' : 's'} · best ${Math.round(p.bestScore || 0)}</span>` : ''}
      </div>
      <h2>${esc(S.title)}</h2>
      <p class="b-story">${rich(S.story)}</p>
      ${S.facts?.length ? `<div class="facts">${S.facts.map((f) => `<div class="fact"><span>${esc(f.label)}</span><b>${rich(f.value)}</b></div>`).join('')}</div>` : ''}
      <section><h3>Goals</h3><ul class="blist">${S.goals.map((g) => `<li>${rich(g)}</li>`).join('')}</ul></section>
      ${S.constraints?.length ? `<section><h3>Constraints</h3><ul class="blist amber">${S.constraints.map((g) => `<li>${rich(g)}</li>`).join('')}</ul></section>` : ''}
      <section><h3>The test <span class="mono">${tests.length} builds</span></h3>
        <p class="b-note">"Check my setup" simulates your Jenkinsfile for each of these builds. They are also the run contexts above, so you can run them yourself.</p>
        <ol class="plan">${tests.map((c, i) => `<li><span class="mono">${esc(kindLabel(c))}</span><span><b>${esc(c.name)}</b>${noteOf(i) ? ` · ${esc(noteOf(i))}` : ''}</span></li>`).join('')}</ol>
        ${S.jobs?.length ? `<p class="b-note">Other jobs in this test: ${S.jobs.map((j) => `<code>${esc(j.name)}</code>`).join(', ')} (open its tab above the editor; the check always uses the original).</p>` : ''}
      </section>
      ${S.concepts?.length ? `<section><h3>Concepts in play</h3><div class="cchips">${S.concepts.map((id) => `<button type="button" class="cchip${openConcept === id ? ' on' : ''}" data-concept="${esc(id)}">${esc(CONCEPTS[id]?.title || id)}</button>`).join('')}</div>${conceptPop(openConcept)}</section>` : ''}
      <section><h3>Hints <span class="mono">${hints}/${S.hints.length}</span></h3>
        ${hints ? `<ol class="hints">${S.hints.slice(0, hints).map((h, i) => `<li><span class="mono">${i + 1}</span><span>${rich(h)}</span></li>`).join('')}</ol>` : ''}
        ${hints < S.hints.length ? `<button type="button" class="btn small" data-hint>${ICON.bulb}${hints ? 'Next hint' : 'Reveal a hint'}</button>` : ''}
      </section>
      <div class="b-actions">
        <button type="button" class="btn primary" data-check>Check my setup</button>
        <button type="button" class="btn" data-run>Run the test builds</button>
        <button type="button" class="btn ghost" data-reset>Reset to starter</button>
        <button type="button" class="btn ghost" data-ref>Show reference</button>
      </div>`;
  }

  function conceptPop(id) {
    const c = id && CONCEPTS[id];
    if (!c) return '';
    const guide = GUIDE_FOR_CONCEPT[id];
    return `<div class="cpop"><b>${esc(c.title)}</b><p>${rich(c.summary)}</p><span class="cpop-links">${guide ? `<a href="learn.html#${esc(guide)}" target="_blank" rel="noopener">Basics guide ${ICON.ext}</a>` : ''}<a href="${esc(c.docs)}" target="_blank" rel="noopener">Jenkins docs ${ICON.ext}</a></span></div>`;
  }

  function kindLabel(c) {
    if (c.kind === 'pr') return `PR-${c.pr.id}`;
    if (c.kind === 'tag') return 'tag';
    return c.cause === 'user' ? 'manual' : c.branch;
  }

  // ---------------------------------------------------------------- review
  function renderReview() {
    if (!last) {
      const p = getProgress()[S.id] || {};
      review.innerHTML = `<div class="rv-empty">
        <span class="rv-icon">${ICON.check}</span>
        <b>Not checked yet</b>
        <p>"Check my setup" simulates your Jenkinsfile for every build in the test and runs the scenario's checks against them.</p>
        <button type="button" class="btn primary" data-check>Check my setup</button>
        ${p.attempts ? `<p class="muted">${p.attempts} attempt${p.attempts === 1 ? '' : 's'} so far · best ${Math.round(p.bestScore || 0)}</p>` : ''}
      </div>`;
      return;
    }
    const ev = last;
    const p = getProgress()[S.id] || {};
    const core = ev.results.filter((r) => r.category === 'core');
    const anti = ev.results.filter((r) => r.category === 'antipattern');
    const coreOk = core.filter((r) => r.pass).length;
    const antiBad = anti.filter((r) => !r.pass).length;
    const verdict = ev.run.broken ? 'The Jenkinsfile does not compile yet'
      : ev.passed ? (ev.score >= 95 ? 'Outstanding: every check passes' : 'Passed: all requirements met')
        : antiBad && coreOk === core.length ? `${antiBad} anti-pattern${antiBad === 1 ? '' : 's'} to remove`
          : `${core.length - coreOk} requirement${core.length - coreOk === 1 ? '' : 's'} not met yet`;
    const tone = ev.passed ? 'ok' : ev.score >= 50 ? 'mid' : 'low';
    const C = 2 * Math.PI * 36;
    const group = (title, list) => (list.length ? `<section><h3>${title}</h3>${list.map(row).join('')}</section>` : '');
    // after a pass: the next step on the learning path (a topic or a scenario), else the next unpassed scenario
    const onPath = ev.passed ? nextAfter('scenario', S.id) : null;
    const idx = SCENARIOS.findIndex((x) => x.id === S.id);
    const nextSc = SCENARIOS.slice(idx + 1).concat(SCENARIOS.slice(0, idx)).find((x) => !getProgress()[x.id]?.passed);
    const next = onPath ? { label: `Next on the learning path · ${onPath.info.label}`, title: onPath.info.title, href: onPath.info.href }
      : nextSc ? { label: 'Next scenario', title: nextSc.title, href: `play.html?s=${encodeURIComponent(nextSc.id)}` } : null;
    review.innerHTML = `
      <div class="rv-head">
        <div class="ring ${tone}"><svg viewBox="0 0 84 84"><circle class="ring-bg" cx="42" cy="42" r="36"/><circle class="ring-fg" cx="42" cy="42" r="36" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - ev.score / 100)}"/></svg><div><b>${ev.score}</b><span>score</span></div></div>
        <div class="rv-sum">
          <div class="verdict ${ev.passed ? 'ok' : ''}">${verdict}</div>
          <div class="rv-sub">${coreOk}/${core.length} requirements · attempt ${p.attempts || 1} · best ${Math.round(p.bestScore || ev.score)}</div>
          <div class="rv-btns"><button type="button" class="btn small" data-check>Re-check</button><button type="button" class="btn small" data-run>Run the test builds</button></div>
        </div>
      </div>
      ${ev.passed && next ? `<div class="rv-next"><span>${esc(next.label)}</span><a href="${esc(next.href)}">${esc(next.title)} →</a></div>` : ''}
      ${group('Requirements', core)}
      ${group('Bonus', ev.results.filter((r) => r.category === 'bonus'))}
      ${group('Anti-patterns', anti)}
      <div class="rv-ref"><span>Stuck, or curious how someone else solved it?</span><button type="button" class="btn small" data-ref>Show reference solution</button></div>`;
  }

  function row(r) {
    const anti = r.category === 'antipattern';
    const cls = r.pass ? 'pass' : anti ? 'anti' : r.category === 'bonus' ? 'miss' : 'fail';
    const title = anti && r.pass ? `No issue: ${r.title}` : r.title;
    return `<details class="chk ${cls}"${!r.pass && r.category !== 'bonus' ? ' open' : ''}>
      <summary>${r.pass ? ICON.pass : anti ? ICON.anti : ICON.fail}<span class="ct"><b>${rich(title)}</b>${r.detail ? `<span>${rich(r.detail)}</span>` : ''}</span>${ICON.chev}</summary>
      <div class="cbody">
        <p><b>Why it matters.</b> ${rich(r.why)}</p>
        ${!r.pass ? `<p class="try"><b>Try:</b> ${rich(r.hint)}</p>` : ''}
        ${r.concepts?.length ? `<div class="cchips">${r.concepts.map((id) => `<a class="cchip" href="${GUIDE_FOR_CONCEPT[id] ? `learn.html#${esc(GUIDE_FOR_CONCEPT[id])}` : esc(CONCEPTS[id]?.docs || '#')}" target="_blank" rel="noopener" title="${GUIDE_FOR_CONCEPT[id] ? 'Open in the Basics guide' : 'Jenkins docs'}">${esc(CONCEPTS[id]?.title || id)}</a>`).join('')}</div>` : ''}
      </div>
    </details>`;
  }

  function renderBadge() {
    if (!last) { badge.textContent = ''; badge.className = 'rbadge'; return; }
    badge.textContent = String(last.score);
    badge.className = `rbadge ${last.passed ? 'ok' : last.score >= 50 ? 'mid' : 'low'}`;
  }

  // ---------------------------------------------------------------- actions
  function check() {
    const t0 = performance.now();
    const src = api.getSource();
    last = evaluate(S, src);
    recordAttempt(S.id, last, src);
    renderReview();
    renderBadge();
    renderBrief();
    api.showTab('review');
    const ms = Math.round(performance.now() - t0);
    const todo = last.results.filter((r) => !r.pass && r.category !== 'bonus').length;
    api.toast(last.passed ? `Passed with ${last.score}. Nice work.` : `Score ${last.score} · ${todo} to go (${ms} ms)`);
  }

  function showReference() {
    dlg.innerHTML = `<div class="m-card">
      <div class="m-head"><div><span class="eyebrow">Reference solution</span><h2>${esc(S.title)}</h2></div><button type="button" class="x-btn" data-close aria-label="Close">×</button></div>
      <div class="m-body">
        <ol class="walk">${S.reference.walkthrough.map((w) => `<li>${rich(w)}</li>`).join('')}</ol>
        <pre class="m-code">${esc(S.reference.source)}</pre>
      </div>
      <div class="m-foot"><span class="grow muted">One way to pass every check. Yours may differ and still pass.</span>
        <button type="button" class="btn" data-copy>Copy</button>
        <button type="button" class="btn primary" data-load>Load into editor</button></div>
    </div>`;
    dlg.showModal();
  }

  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('[data-close]')) dlg.close();
    else if (e.target.closest('[data-copy]')) {
      navigator.clipboard?.writeText(S.reference.source).then(() => api.toast('Copied'), () => api.toast('Could not copy'));
    } else if (e.target.closest('[data-load]')) {
      if (!confirm('Replace your Jenkinsfile with the reference solution?')) return;
      api.setSource(S.reference.source);
      dlg.close();
      api.toast('Reference loaded. Press "Check my setup" to see it pass.');
    }
  });

  const onClick = (e) => {
    const t = e.target.closest('button, [data-concept]');
    if (!t) return;
    if (t.matches('[data-check]')) check();
    else if (t.matches('[data-run]')) { api.run(); api.showTab('pipeline'); }
    else if (t.matches('[data-ref]')) showReference();
    else if (t.matches('[data-hint]')) { hints = Math.min(S.hints.length, hints + 1); renderBrief(); }
    else if (t.matches('[data-reset]')) {
      if (!confirm('Reset the Jenkinsfile to the starter? Your changes are lost.')) return;
      api.setSource(S.starter);
      api.toast('Back to the starter Jenkinsfile');
    } else if (t.matches('[data-concept]')) {
      openConcept = openConcept === t.dataset.concept ? null : t.dataset.concept;
      renderBrief();
    }
  };
  brief.addEventListener('click', onClick);
  review.addEventListener('click', onClick);

  renderBrief();
  renderReview();
  renderBadge();

  return {
    check,
    onSource(text) { saveProgress(S.id, { source: text }); },
  };
}

/** The Jenkinsfile to start from: the learner's saved work, else the starter. */
export function practiceSource(scenario) {
  return getProgress()[scenario.id]?.source || scenario.starter;
}
