// Scenario catalog (scenarios.html) plus the pieces the landing page shares with it:
// the scenario card, industry icons and progress. Same look and behaviour as KubeDraft's catalog.
import { SCENARIOS } from '../scenarios/index.js';
import { CONCEPTS } from '../concepts.js';
import { pathStatus } from './path-progress.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svg = (body, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

export const UI = {
  clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
  pipe: svg('<circle cx="4.5" cy="12" r="2.2"/><circle cx="19.5" cy="6.5" r="2.2"/><circle cx="19.5" cy="17.5" r="2.2"/><path d="M6.7 12h4.3M11 12c2.4 0 2.6-5.5 6.3-5.5M11 12c2.4 0 2.6 5.5 6.3 5.5"/>'),
};

// Industry -> icon (24px stroke icons, as in KubeDraft).
const INDUSTRY_ICONS = [
  [/commerce|retail|shop|store/i, '<path d="M5.5 7.5h13l-1 12.5h-11z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/>'],
  [/bank|fin|pay|insur/i, '<path d="M3.5 9.5L12 4l8.5 5.5"/><path d="M5.5 10v7.5M10 10v7.5M14 10v7.5M18.5 10v7.5M3.5 20h17"/>'],
  [/health|medic|hospital|pharma/i, '<path d="M19.5 13.2c1-1.1 1.5-2.4 1.5-3.8a4.9 4.9 0 0 0-9-2.7 4.9 4.9 0 0 0-9 2.7c0 4.9 6.3 9.4 9 11.1 1.2-.8 3-2 4.6-3.5"/><path d="M3 12h4.5l1.5-2.5 3 5 2-3.5H21"/>'],
  [/media|stream|video|music|entertain|gam/i, '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.2v5.6l4.8-2.8z"/>'],
  [/saas|cloud|software|platform|b2b|dev/i, '<path d="M7 18.5a4.5 4.5 0 0 1-.7-8.95 6 6 0 0 1 11.5 1.2A3.9 3.9 0 0 1 17.5 18.5z"/>'],
  [/logist|ship|deliver|transport|freight|travel/i, '<path d="M14 16.5V6H3v10.5h1.5"/><path d="M14 9.5h3.8l3.2 3.6v3.4h-1.5"/><path d="M9.5 16.5h5"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>'],
];
const FALLBACK_ICON = '<rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="7" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/>';
export function industryIcon(industry) {
  const hit = INDUSTRY_ICONS.find(([re]) => re.test(industry || ''));
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${hit ? hit[1] : FALLBACK_ICON}</svg>`;
}

const LEVELS = ['beginner', 'intermediate', 'advanced'];
const levelLabel = (l) => (LEVELS.includes(l) ? l[0].toUpperCase() + l.slice(1) : 'All levels');
const isHex = (c) => /^#[0-9a-f]{3,8}$/i.test(c || '');
const conceptTitles = (s) => (Array.isArray(s.concepts) ? s.concepts : []).map((id) => CONCEPTS[id]?.title || id);

// ---------------------------------------------------------------- progress (same key as src/practice.js)
export function loadProgress() {
  try { return JSON.parse(localStorage.getItem('pipedraft:progress') || '{}') || {}; } catch { return {}; }
}

function statusHTML(p) {
  if (!p || !p.attempts) return '';
  const score = Number.isFinite(p.bestScore) ? Math.round(p.bestScore) : 0;
  if (p.passed) return `<span class="status pass">${UI.check}Passed · ${score}</span>`;
  if (score > 0) return `<span class="status best">Best ${score}</span>`;
  return '<span class="status prog"><i></i>In progress</span>';
}

// ---------------------------------------------------------------- cards
export function cardHTML(s, progress = {}) {
  const concepts = conceptTitles(s);
  const lvl = LEVELS.includes(s.difficulty) ? s.difficulty : '';
  const hue = isHex(s.accent) ? ` style="--hue:${s.accent}"` : '';
  const mins = Number(s.estMinutes) || 0;
  return `<a class="sc" href="play.html?s=${encodeURIComponent(s.id)}" data-id="${esc(s.id)}" aria-labelledby="t-${esc(s.id)}" aria-describedby="d-${esc(s.id)}">
    <div class="sc-top">
      <span class="tile"${hue}>${industryIcon(s.industry)}</span>
      <span class="status-slot" data-status>${statusHTML(progress[s.id])}</span>
    </div>
    <div class="sc-ind">${esc(s.industry || 'Practice')}</div>
    <h3 id="t-${esc(s.id)}">${esc(s.title)}</h3>
    <p>${esc(s.tagline)}</p>
    <div class="sc-foot" id="d-${esc(s.id)}">
      ${lvl ? `<span class="lvl ${lvl}">${levelLabel(lvl)}</span>` : ''}
      ${mins ? `<span class="meta">${UI.clock}${mins} min</span>` : ''}
      ${concepts.length ? `<span class="meta" title="${esc(concepts.join(', '))}">${concepts.length} concept${concepts.length === 1 ? '' : 's'}</span>` : ''}
      <span class="go" aria-hidden="true">${UI.arrow}</span>
    </div>
  </a>`;
}

export function sandboxCardHTML() {
  return `<a class="sc sandbox" href="play.html" aria-labelledby="t-sandbox" aria-describedby="d-sandbox">
    <div class="sc-top"><span class="tile">${UI.pipe.replace('class="ico"', '')}</span></div>
    <div class="sc-ind">Sandbox</div>
    <h3 id="t-sandbox">Free playground</h3>
    <p>No brief, no score. Start from an example Jenkinsfile and change whatever you like.</p>
    <div class="sc-foot" id="d-sandbox"><span class="meta">No time limit</span><span class="go" aria-hidden="true">${UI.arrow}</span></div>
  </a>`;
}

export function applyStatuses(root, progress) {
  root.querySelectorAll('.sc[data-id]').forEach((el) => {
    const slot = el.querySelector('[data-status]');
    if (slot) slot.innerHTML = statusHTML(progress[el.dataset.id]);
  });
}

// ---------------------------------------------------------------- page chrome
function initChrome() {
  const nav = document.querySelector('.nav');
  if (nav) {
    const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 4);
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });
  }
}

// ---------------------------------------------------------------- catalog page
function initCatalog(grid) {
  const $ = (sel) => document.querySelector(sel);
  const q = $('#q'), level = $('#levels'), ind = $('#industry');
  let progress = loadProgress();

  const industries = [...new Set(SCENARIOS.map((s) => s.industry).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  ind.innerHTML = '<option value="">All industries</option>' + industries.map((i) => `<option value="${esc(i)}">${esc(i)}</option>`).join('');

  // search text: title, tagline, story, goals, industry, level, concept titles and ids
  const haystack = new Map(SCENARIOS.map((s) => [s.id, [s.title, s.tagline, s.story, ...(s.goals || []), s.industry, s.difficulty, ...conceptTitles(s), ...(s.concepts || [])].join(' ').toLowerCase()]));

  const state = { q: '', level: '', industry: '' };
  const params = new URLSearchParams(location.search);
  state.q = params.get('q') || '';
  state.level = LEVELS.includes(params.get('level')) ? params.get('level') : '';
  state.industry = industries.find((i) => i.toLowerCase() === (params.get('industry') || '').toLowerCase()) || '';
  q.value = state.q;
  ind.value = state.industry;

  function syncUrl() {
    const p = new URLSearchParams();
    if (state.q.trim()) p.set('q', state.q.trim());
    if (state.level) p.set('level', state.level);
    if (state.industry) p.set('industry', state.industry);
    const qs = p.toString();
    history.replaceState(null, '', location.pathname + (qs ? `?${qs}` : '') + location.hash);
  }

  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  function render() {
    level.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.level === state.level)));
    const terms = state.q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = SCENARIOS.filter((s) => (!state.level || s.difficulty === state.level)
      && (!state.industry || s.industry === state.industry)
      && terms.every((t) => haystack.get(s.id).includes(t)));
    const filtered = !!(state.q.trim() || state.level || state.industry);
    $('#count').textContent = filtered ? `${list.length} of ${plural(SCENARIOS.length, 'scenario')}` : plural(SCENARIOS.length, 'scenario');
    grid.innerHTML = (list.length ? list.map((s) => cardHTML(s, progress)).join('') : `<div class="empty" role="status">
        <span class="tile">${UI.search.replace('class="ico"', '')}</span>
        <h3>No scenarios match</h3>
        <p>Try another word, or clear the filters to see everything.</p>
        <button class="btn sm" type="button" data-clear>Clear filters</button>
      </div>`) + sandboxCardHTML();
  }
  const update = () => { syncUrl(); render(); };

  let t;
  q.addEventListener('input', () => { state.q = q.value; clearTimeout(t); t = setTimeout(update, 80); });
  q.addEventListener('keydown', (e) => { if (e.key === 'Escape' && q.value) { e.preventDefault(); q.value = ''; state.q = ''; update(); } });
  level.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-level]');
    if (!b) return;
    state.level = b.dataset.level;
    update();
  });
  ind.addEventListener('change', () => { state.industry = ind.value; update(); });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-clear]')) return;
    Object.assign(state, { q: '', level: '', industry: '' });
    q.value = '';
    ind.value = '';
    update();
    q.focus();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    e.preventDefault();
    q.focus();
  });

  const statN = $('#statN'), statBar = $('#statBar');
  function renderStat() {
    const done = SCENARIOS.filter((s) => progress[s.id]?.passed).length;
    statN.innerHTML = `${done}<span>/${SCENARIOS.length}</span>`;
    statBar.style.setProperty('--p', `${SCENARIOS.length ? (done / SCENARIOS.length) * 100 : 0}%`);
    statBar.parentElement.setAttribute('aria-valuenow', String(done));
    statBar.parentElement.setAttribute('aria-valuemax', String(SCENARIOS.length));
  }
  function renderPathStrip() {
    const el = $('#catPath');
    if (!el) return;
    const st = pathStatus();
    const pct = st.total ? Math.round((st.done / st.total) * 100) : 0;
    el.innerHTML = `<span class="eyebrow">Learning path</span><span class="bar" aria-hidden="true"><i style="width:${pct}%"></i></span><span class="grow">${st.done
      ? `<b>${st.done}/${st.total}</b> steps done${st.next ? ` · next: ${esc(st.next.info.title)}` : ''}`
      : 'Not sure where to start? Follow the topics and scenarios in order.'}</span><span class="link">${st.done ? 'Continue' : 'See the path'}${UI.arrow.replace('class="ico"', 'class="ico arr"')}</span>`;
    el.hidden = false;
  }
  const refresh = () => { progress = loadProgress(); applyStatuses(grid, progress); renderStat(); renderPathStrip(); };

  render();
  renderStat();
  renderPathStrip();
  // coming back from a scenario (bfcache), or progress changed in another tab
  addEventListener('pageshow', (e) => { if (e.persisted) refresh(); });
  addEventListener('storage', (e) => { if (e.key === 'pipedraft:progress') refresh(); });
}

initChrome();
const catalog = document.getElementById('catalog');
if (catalog) initCatalog(catalog);
