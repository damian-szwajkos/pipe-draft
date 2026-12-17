// Jenkins pipeline basics (learn.html): renders src/site/guide-content.js into a docs-style page with a
// grouped sidebar, scroll-spy, copyable Jenkinsfile snippets and "try it" links into the playground.
// Same page as KubeDraft's Basics guide.
import { GROUPS, SECTIONS } from './guide-content.js';
import { getGuideRead, setGuideRead, pathStatus } from './path-progress.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// `code` and **bold** in prose
const md = (t) => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
const svg = (body) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const I = {
  copy: svg('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  warn: svg('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.2v.1"/>'),
  bulb: svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>'),
  play: svg('<path d="M8 5.5v13l10.5-6.5z"/>'),
  ext: svg('<path d="M14 5h5v5M19 5l-8 8"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>'),
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
};
const readInner = (on) => `${on ? I.check : '<span class="g-read-o" aria-hidden="true"></span>'}<span>${on ? 'Read' : 'Mark as read'}</span>`;
const readBtn = (id, on) => `<button type="button" class="g-read${on ? ' on' : ''}" data-read="${id}" aria-pressed="${on}">${readInner(on)}</button>`;

// Minimal Groovy highlighting: comments, strings, DSL words and numbers (the classes KubeDraft uses for YAML).
const DSL = /\b(pipeline|agent|any|none|stages|stage|steps|post|when|environment|parameters|options|parallel|matrix|input|script|always|success|failure|unstable|fixed|regression|cleanup|def|if|else|return|true|false|null)\b/g;
function highlight(src) {
  const out = [];
  const re = /(\/\/[^\n]*)|('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*")|([^'"/]+|\/)/g;
  for (const m of src.matchAll(re)) {
    if (m[1]) out.push(`<span class="y-c">${esc(m[1])}</span>`);
    else if (m[2]) out.push(`<span class="y-s">${esc(m[2])}</span>`);
    else out.push(esc(m[3]).replace(DSL, '<span class="y-k">$1</span>').replace(/\b(\d+)\b/g, '<span class="y-n">$1</span>'));
  }
  return out.join('');
}

function section(s, i, read) {
  const n = String(i + 1).padStart(2, '0');
  return `<section class="g-sec" id="${s.id}" aria-labelledby="h-${s.id}">
    <div class="g-meta"><span class="g-n">${n}</span><span class="g-kind">${esc(s.kind)}</span></div>
    <h2 id="h-${s.id}"><a href="#${s.id}">${esc(s.title)}</a></h2>
    <p class="g-lead">${md(s.lead)}</p>
    ${(s.body || []).map((p) => `<p>${md(p)}</p>`).join('')}
    ${s.analogy ? `<div class="g-note">${I.bulb}<p><b>Think of it as</b> ${md(s.analogy.replace(/^./, (c) => c.toLowerCase()))}</p></div>` : ''}
    ${s.code ? `<figure class="g-code"><figcaption><span>Jenkinsfile</span><button type="button" class="g-copy" data-copy="${i}" aria-label="Copy the example">${I.copy}<span>Copy</span></button></figcaption><pre><code>${highlight(s.code)}</code></pre></figure>` : ''}
    ${s.fields?.length ? `<dl class="g-fields">${s.fields.map(([k, v]) => `<div><dt><code>${esc(k)}</code></dt><dd>${md(v)}</dd></div>`).join('')}</dl>` : ''}
    ${s.mistakes?.length ? `<div class="g-mist"><h3>${I.warn}Common mistakes</h3><ul>${s.mistakes.map((m) => `<li>${md(m)}</li>`).join('')}</ul></div>` : ''}
    <div class="g-try">${(s.tryIt || []).map((t) => `<a class="g-chip" href="${esc(t.href)}">${I.play}${esc(t.label)}</a>`).join('')}<a class="g-docs" href="${esc(s.docs)}" target="_blank" rel="noopener">Jenkins docs ${I.ext}</a>${readBtn(s.id, !!read[s.id]?.read)}</div>
  </section>`;
}

function render() {
  const read = getGuideRead();
  document.getElementById('gNav').innerHTML = GROUPS.map((g) => {
    const items = SECTIONS.filter((s) => s.group === g.id);
    return `<div class="g-grp"><div class="g-grp-t">${esc(g.title)}</div>${items.map((s) => `<a href="#${s.id}" data-id="${s.id}"${read[s.id]?.read ? ' class="read"' : ''}>${esc(s.title)}</a>`).join('')}</div>`;
  }).join('');
  document.getElementById('gJump').innerHTML = SECTIONS.map((s) => `<a href="#${s.id}" data-id="${s.id}">${esc(s.title.split(':')[0])}</a>`).join('');
  let i = 0;
  const order = [];
  document.getElementById('gBody').innerHTML = GROUPS.map((g) => {
    const items = SECTIONS.filter((s) => s.group === g.id);
    return `<div class="g-group" id="g-${g.id}"><div class="eyebrow g-gt">${esc(g.title)}</div>${items.map((s) => { order.push(s); return section(s, i++, read); }).join('')}</div>`;
  }).join('');
  return order;
}

function wire(order) {
  document.addEventListener('click', (e) => {
    const r = e.target.closest('.g-read');
    if (!r) return;
    const id = r.dataset.read;
    const on = !r.classList.contains('on');
    setGuideRead(id, on);
    r.classList.toggle('on', on);
    r.setAttribute('aria-pressed', String(on));
    r.innerHTML = readInner(on); // in place, so keyboard focus stays on the button
    document.querySelector(`#gNav a[data-id="${id}"]`)?.classList.toggle('read', on);
    renderStrip();
  });
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('.g-copy');
    if (!b) return;
    const s = order[Number(b.dataset.copy)];
    try { await navigator.clipboard.writeText(s.code); } catch { /* clipboard blocked */ }
    b.classList.add('done');
    b.querySelector('span').textContent = 'Copied';
    b.firstElementChild.outerHTML = I.check;
    setTimeout(() => { b.classList.remove('done'); b.querySelector('span').textContent = 'Copy'; b.firstElementChild.outerHTML = I.copy; }, 1600);
  });

  // Scroll-spy: highlight the section nearest the top in both navs.
  const links = [...document.querySelectorAll('#gNav a, #gJump a')];
  const set = (id) => {
    for (const a of links) a.toggleAttribute('aria-current', a.dataset.id === id);
    const j = document.querySelector(`#gJump a[data-id="${id}"]`);
    if (j) j.parentElement.scrollTo({ left: j.offsetLeft - 16, behavior: 'smooth' });
  };
  const io = new IntersectionObserver((entries) => {
    const vis = entries.filter((x) => x.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
    if (vis[0]) set(vis[0].target.id);
  }, { rootMargin: '-80px 0px -65% 0px' });
  document.querySelectorAll('.g-sec').forEach((s) => io.observe(s));
  // Re-jump to the #section once fonts have loaded, since text reflow moves it.
  const jump = () => { if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView(); };
  jump();
  document.fonts?.ready.then(jump);

  const nav = document.querySelector('.nav');
  const onScroll = () => nav && nav.classList.toggle('scrolled', window.scrollY > 4);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

// "Learning path" strip under the page intro: progress and the next step on the path.
function renderStrip() {
  const el = document.getElementById('gPath');
  if (!el) return;
  const st = pathStatus();
  const n = st.next;
  const pct = st.total ? Math.round((st.done / st.total) * 100) : 0;
  el.innerHTML = `<span class="eyebrow">Learning path</span><span class="bar" aria-hidden="true"><i style="width:${pct}%"></i></span><span class="grow">${st.done ? `<b>${st.done}/${st.total}</b> steps done${n ? ` · next: ${esc(n.info.title)}` : ''}` : 'These topics are part of a step-by-step path with practice scenarios.'}</span><a class="link" href="path.html">${st.done ? 'Open the path' : 'See the path'}${I.arrow.replace('class="ico"', 'class="ico arr"')}</a>`;
}

wire(render());
renderStrip();
