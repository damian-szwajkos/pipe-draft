// Learning path page (path.html): stages from path-content.js with progress read from the browser.
// Same page as KubeDraft's learning path, without the exam tracks.
import { pathStatus, resetPath } from './path-progress.js';
import './catalog.js'; // sticky nav (runs on import)

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svg = (body, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const I = {
  read: svg('<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5z"/>'),
  scenario: svg('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  chev: svg('<path d="M7 10l5 5 5-5"/>'),
  flag: svg('<path d="M5 21V4.5M5 4.5h11.5l-2 4 2 4H5"/>'),
};

const dur = (m) => (m < 60 ? `${Math.max(1, Math.round(m))} min` : `${Math.floor(m / 60)} h${m % 60 >= 10 ? ` ${Math.round(m % 60 / 5) * 5} min` : ''}`);
const pct = (d, t) => (t ? Math.round((d / t) * 100) : 0);

function ring(p) {
  const r = 26, c = 2 * Math.PI * r;
  return `<svg class="p-ring" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="${r}" class="trk"/><circle cx="32" cy="32" r="${r}" class="val" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p / 100)}"/></svg>`;
}

function stepHTML(it, nextKey) {
  const key = `${it.kind}:${it.id}`;
  const state = it.done ? 'done' : key === nextKey ? 'next' : it.started ? 'started' : 'todo';
  const tag = state === 'done' ? `<span class="p-state done">${I.check}<span class="sr-only">Done</span></span>`
    : state === 'next' ? '<span class="p-state next">Up next</span>'
      : state === 'started' ? '<span class="p-state started"><i></i>In progress</span>'
        : '<span class="p-state todo" aria-hidden="true"></span>';
  const meta = [it.info.label, it.info.sub, dur(it.info.minutes)].filter(Boolean).map(esc).join(' · ');
  return `<li><a class="p-step ${state}" href="${esc(it.info.href)}">
    <span class="p-kind k-${it.kind}">${I[it.kind]}</span>
    <span class="p-step-t"><b>${esc(it.info.title)}</b><span>${meta}</span></span>
    ${tag}
  </a></li>`;
}

function stageHTML(st, status) {
  const nextKey = status.next ? `${status.next.kind}:${status.next.id}` : '';
  const current = status.next && status.next.stage === st.id;
  const left = st.items.filter((i) => !i.done).reduce((a, i) => a + i.info.minutes, 0);
  const n = String(st.index + 1).padStart(2, '0');
  const meta = [`Stage ${st.index + 1} of ${status.stages.length}`, `${st.total} steps`, st.complete ? 'Complete' : `about ${dur(left)}${st.done ? ' left' : ''}`];
  const open = !st.complete || current;
  const reached = st.milestone && status.stages.slice(0, st.index + 1).every((s) => s.complete);
  return `<li class="p-stage${st.complete ? ' complete' : ''}${current ? ' current' : ''}" id="stage-${esc(st.id)}">
    <details${open ? ' open' : ''}>
      <summary>
        <span class="p-st-n">${st.complete ? I.check : n}</span>
        <span class="p-st-t">
          <span class="p-st-meta">${meta.map(esc).join(' · ')}${st.level === 'advanced' ? ' <span class="lvl advanced">Advanced</span>' : ''}</span>
          <span class="p-st-h">${esc(st.title)}</span>
          <span class="p-st-sum">${esc(st.summary)}</span>
        </span>
        <span class="p-st-prog">
          <span class="mono">${st.done}/${st.total}</span>
          <span class="bar" role="progressbar" aria-label="${esc(st.title)} progress" aria-valuemin="0" aria-valuemax="${st.total}" aria-valuenow="${st.done}"><i style="width:${pct(st.done, st.total)}%"></i></span>
        </span>
        <span class="p-chev">${I.chev}</span>
      </summary>
      <ul class="p-steps">${st.items.map((it) => stepHTML(it, nextKey)).join('')}</ul>
    </details>
  </li>${st.milestone ? `<li class="p-mile${reached ? ' reached' : ''}" aria-label="Milestone">
    <span class="p-mile-ico">${I.flag}</span>
    <div><b>${esc(st.milestone.title)}</b>${reached ? `<span class="status pass">${I.check}Reached</span>` : ''}<p>${esc(st.milestone.text)}</p></div>
  </li>` : ''}`;
}

function nextHTML(status) {
  if (status.complete) {
    return `<div class="p-next-card done"><span class="p-kind k-done">${I.check}</span><div class="p-next-t">
      <span class="eyebrow">All done</span><h2>You finished the learning path</h2>
      <p>Every topic and scenario is complete. Paste your own Jenkinsfile into the playground, or retake a scenario and aim for a perfect score.</p></div>
      <a class="btn primary" href="play.html">Open the playground</a></div>`;
  }
  const it = status.next;
  if (!it) return '';
  const st = status.stages[it.stageIndex];
  const first = status.done === 0;
  return `<a class="p-next-card" href="${esc(it.info.href)}">
    <span class="p-kind k-${it.kind}">${I[it.kind]}</span>
    <div class="p-next-t">
      <span class="eyebrow">${first ? 'Start here' : 'Up next'} · Stage ${it.stageIndex + 1}: ${esc(st.title)}</span>
      <h2>${esc(it.info.title)}</h2>
      <p>${esc([it.info.label, it.info.sub, dur(it.info.minutes)].filter(Boolean).join(' · '))}</p>
    </div>
    <span class="btn primary">${first ? 'Start the path' : 'Continue'}${I.arrow.replace('class="ico"', 'class="ico arr"')}</span>
  </a>`;
}

const $ = (id) => document.getElementById(id);

function render() {
  const status = pathStatus();
  const p = pct(status.done, status.total);
  $('pTotal').innerHTML = `${ring(p)}<div><div class="p-total-n mono">${p}%</div>
    <div class="p-total-s">${status.done} of ${status.total} steps${status.complete ? '' : ` · about ${dur(status.minutesLeft)} left`}</div></div>`;
  $('pNext').innerHTML = nextHTML(status);
  // Keep the user's own open/closed choices across re-renders (e.g. coming back from the playground).
  const was = new Map([...document.querySelectorAll('.p-stage')].map((el) => [el.id, el.querySelector('details').open]));
  $('pStages').innerHTML = status.stages.map((st) => stageHTML(st, status)).join('');
  for (const [id, open] of was) { const d = document.querySelector(`#${id} details`); if (d) d.open = open; }
}

$('pReset').addEventListener('click', () => {
  if (!confirm('Reset all progress? This clears the topics you marked as read, and your scenario scores and saved Jenkinsfiles in this browser. It cannot be undone.')) return;
  resetPath();
  document.querySelectorAll('.p-stage').forEach((el) => el.remove());
  render();
});
// Re-read progress when coming back from the playground or another tab.
addEventListener('pageshow', (e) => { if (e.persisted) render(); });
addEventListener('storage', (e) => { if (!e.key || e.key.startsWith('pipedraft:')) render(); });

render();
