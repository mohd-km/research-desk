import { bindComposer, callbackControl, hubButton, ideaButton, setComposerText } from './workspace-ui.js';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import {
  TOPIC_CANON,
  checkAttachments,
  extractLeadCharts,
  relativeTime,
  reportScopeKey,
  sectionsOf,
  splitEvidence,
  summaryOf,
  titleOf,
  topicColor,
  topicOf,
  topicsOf,
  visibleReports,
} from './view-model.js';
import './style.css';
import { renderVisualReport, specFromMarkdown, nextView, VISUAL_REPORT_CSS } from './visual-report.js';

const root = document.querySelector('#app');
let reports = [];
let configuredTopics = TOPIC_CANON;
let activeId = null;
let activeAbort = null;
let statusFilter = 'all';
let topicFilter = 'all';
let searchQuery = '';
let sortMode = 'updated';
let theme = localStorage.getItem('theme') || 'light';
document.documentElement.dataset.theme = theme;

function formatOptionALabel(tier, node) {
  const parts = [];
  if (tier === 'fast') parts.push('Fast');
  else if (tier === 'think') parts.push('Think');
  if (node === 'cloud') parts.push('Cloud');
  else if (node === 'pc') parts.push('PC');
  return parts.length ? parts.join(' · ') : 'Auto';
}

function optionAControlHtml(prefix, tier = 'auto', node = 'auto') {
  return `
    <div class="opt-a-wrap" data-opta-wrap="${prefix}">
      <button type="button" class="ie-pill-btn opt-a-trigger" id="${prefix}-opta-btn" aria-expanded="false" aria-haspopup="dialog" title="Routing mode and compute node">${esc(formatOptionALabel(tier, node))}</button>
      <div class="opt-a-popover" id="${prefix}-opta-pop" hidden>
        <div class="opt-a-group">
          <span class="opt-a-label">Mode</span>
          <div class="seg-toggle" role="group" aria-label="Mode">
            <button type="button" data-opta-tier="auto" class="${tier === 'auto' ? 'is-active' : ''}">Auto</button>
            <button type="button" data-opta-tier="fast" class="${tier === 'fast' ? 'is-active' : ''}">Fast</button>
            <button type="button" data-opta-tier="think" class="${tier === 'think' ? 'is-active' : ''}">Think</button>
          </div>
        </div>
        <div class="opt-a-group">
          <span class="opt-a-label">Node</span>
          <div class="seg-toggle" role="group" aria-label="Node">
            <button type="button" data-opta-node="auto" class="${node === 'auto' ? 'is-active' : ''}">Auto</button>
            <button type="button" data-opta-node="cloud" class="${node === 'cloud' ? 'is-active' : ''}">Cloud</button>
            <button type="button" data-opta-node="pc" class="${node === 'pc' ? 'is-active' : ''}">PC</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function bindOptionAControl(container, prefix, state) {
  const btn = container.querySelector(`#${prefix}-opta-btn`);
  const pop = container.querySelector(`#${prefix}-opta-pop`);
  if (!btn || !pop) return;
  const sync = () => {
    btn.textContent = formatOptionALabel(state.tier, state.node);
    btn.classList.toggle('is-opted', state.tier !== 'auto' || state.node !== 'auto');
    pop.querySelectorAll('[data-opta-tier]').forEach(b => b.classList.toggle('is-active', b.dataset.optaTier === state.tier));
    pop.querySelectorAll('[data-opta-node]').forEach(b => b.classList.toggle('is-active', b.dataset.optaNode === state.node));
  };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const opening = pop.hidden;
    document.querySelectorAll('.opt-a-popover').forEach(p => { p.hidden = true; });
    pop.hidden = !opening;
    btn.setAttribute('aria-expanded', String(opening));
  });
  pop.addEventListener('click', (e) => e.stopPropagation());
  pop.querySelectorAll('[data-opta-tier]').forEach(b => b.addEventListener('click', () => {
    state.tier = b.dataset.optaTier;
    sync();
  }));
  pop.querySelectorAll('[data-opta-node]').forEach(b => b.addEventListener('click', () => {
    state.node = b.dataset.optaNode;
    sync();
  }));
  sync();
}

function fitResearchDock() {
  const vv = window.visualViewport;
  const inset = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
  document.documentElement.style.setProperty('--research-keyboard-inset', `${inset}px`);
}
window.visualViewport?.addEventListener('resize', fitResearchDock);
window.visualViewport?.addEventListener('scroll', fitResearchDock);
window.addEventListener('resize', fitResearchDock);
fitResearchDock();

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICONS = {
  plus: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  read: '<svg viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M9 3h6l-1 5 4 4v2H6v-2l4-4zM12 14v7"/></svg>',
  download: '<svg viewBox="0 0 24 24"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M19 12H5m6 6-6-6 6-6"/></svg>',
  clip: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>',
  history: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
};

async function api(url, options = {}) {
  const signal = options.signal || AbortSignal.timeout(130000);
  const r = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    signal,
  });
  if (!r.ok) {
    let d = {};
    try { d = await r.json(); } catch {}
    throw Error(d.error || `Request failed (${r.status})`);
  }
  return r.status === 204 ? null : r.json();
}

function flash(msg) {
  const el = document.querySelector('#notice');
  if (el) el.textContent = typeof msg === 'string' ? msg : (msg?.message || String(msg));
}

function downloadMarkdown(report) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([report.body || ''], { type: 'text/markdown' }));
  link.download = `${titleOf(report).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50) || 'report'}.md`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function confirmAction({ title, message, confirmLabel = 'Confirm', danger = false, onConfirm }) {
  const existing = document.getElementById('confirm-action-dialog');
  if (existing) existing.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'confirm-action-dialog';
  dialog.className = 'modal';
  dialog.innerHTML = `
    <div class="modal-head">
      <h2>${esc(title)}</h2>
      <button type="button" class="close-red-btn" data-cancel aria-label="Close">×</button>
    </div>
    <div class="modal-body">
      <p style="margin:0;color:var(--ink-muted)">${esc(message)}</p>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" data-cancel>Cancel</button>
        <button type="button" class="${danger ? 'btn-danger' : 'btn-primary'}" data-confirm>${esc(confirmLabel)}</button>
      </div>
    </div>
  `;
  dialog.querySelectorAll('[data-cancel]').forEach(b => b.addEventListener('click', () => dialog.close()));
  dialog.querySelector('[data-confirm]').addEventListener('click', async () => {
    dialog.close();
    try { await onConfirm(); } catch (err) { flash(err); }
  });
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

function openNewReportModal(draft) {
  const existing = document.getElementById('new-report-dialog');
  if (existing) existing.remove();

  let depth = 'brief';
  let attachments = [];
  const routeState = { tier: 'auto', node: 'auto' };

  const dialog = document.createElement('dialog');
  dialog.id = 'new-report-dialog';
  dialog.setAttribute('aria-labelledby', 'new-report-title');
  dialog.className = 'modal';
  dialog.innerHTML = `
    <div class="modal-head">
      <h2 id="new-report-title">New report</h2>
      <div class="modal-head-btns">
        <button type="button" class="brainstorm-btn" id="new-brainstorm-btn" title="Brainstorm as draft first">Brainstorm</button>
        <button type="button" class="close-red-btn" id="new-close-btn" aria-label="Close">×</button>
      </div>
    </div>
    <form class="modal-body" id="new-report-form">
      <textarea class="modal-textarea" id="new-prompt" required maxlength="10000" placeholder="What would you like to understand? Paste a question, thesis, or brief..."></textarea>
      <div class="ie-attach-row" id="new-attach-row" hidden></div>
      <div class="modal-controls-row">
        <div class="modal-left-controls">
          <input type="file" id="new-file-input" accept=".txt,.md,.csv,.json,text/*" multiple hidden />
          <button type="button" class="sq-btn" id="new-attach-btn" title="Attach reference text files" aria-label="Attach files">${ICONS.clip}</button>
          <div class="seg-toggle" role="group" aria-label="Depth">
            <button type="button" data-depth="brief" class="is-active">Brief</button>
            <button type="button" data-depth="deep">Deep</button>
          </div>
          ${optionAControlHtml('new', routeState.tier, routeState.node)}
          <input id="new-topic" class="modal-select" aria-label="Topic" maxlength="60" list="report-topics" placeholder="Topic">
          <datalist id="report-topics">
            ${[...new Set([...configuredTopics, ...reports.map(topicOf)])].map(t => `<option value="${esc(t)}"></option>`).join('')}
          </datalist>
        </div>
        <button type="submit" class="btn-primary" id="new-generate-btn">Generate</button>
      </div>
    </form>
  `;

  bindOptionAControl(dialog, 'new', routeState);

  const prompt = dialog.querySelector('#new-prompt');
  bindComposer(prompt, dialog.querySelector('#new-report-form'), 'research:new');
  if (typeof draft === 'string') setComposerText(prompt, draft);
  dialog.querySelector('.modal-head-btns').prepend(
    callbackControl('new'),
  );

  function renderAttachments() {
    const row = dialog.querySelector('#new-attach-row');
    row.hidden = !attachments.length;
    row.innerHTML = attachments.map((f, idx) => `
      <span class="ie-attach-chip"><span>${esc(f.name)}</span><button type="button" data-rm="${idx}" aria-label="Remove">×</button></span>
    `).join('');
    row.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => {
      attachments.splice(Number(b.dataset.rm), 1);
      renderAttachments();
    }));
  }

  dialog.querySelector('#new-close-btn').addEventListener('click', () => dialog.close());
  dialog.querySelectorAll('[data-depth]').forEach(btn => btn.addEventListener('click', () => {
    depth = btn.dataset.depth;
    dialog.querySelectorAll('[data-depth]').forEach(b => b.classList.toggle('is-active', b === btn));
  }));
  dialog.querySelector('#new-attach-btn').addEventListener('click', () => dialog.querySelector('#new-file-input').click());
  dialog.querySelector('#new-file-input').addEventListener('change', async (e) => {
    const picked = Array.from(e.target.files || []);
    const err = checkAttachments([...attachments.map(a => ({ name: a.name, size: a.text.length })), ...picked]);
    if (err) { flash(err); e.target.value = ''; return; }
    for (const file of picked) {
      const text = await file.text();
      attachments.push({ name: file.name, text });
    }
    e.target.value = '';
    renderAttachments();
  });

  async function submitNew(asDraft) {
    const prompt = dialog.querySelector('#new-prompt').value.trim();
    if (!prompt) { dialog.querySelector('#new-prompt').focus(); return; }
    const topic = dialog.querySelector('#new-topic').value.trim().toLowerCase();
    const btn = dialog.querySelector('#new-generate-btn');
    btn.disabled = true;
    try {
      const created = await api('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          prompt,
          topic,
          topics: topic ? [topic] : [],
          depth,
          charts: true,
          tier: routeState.tier,
          node: routeState.node,
          draft: asDraft,
          attachments,
        }),
      });
      setComposerText(dialog.querySelector('#new-prompt'), '');
      dialog.close();
      if (asDraft) {
        statusFilter = 'draft';
        await refresh();
        activeId = created.id;
        render();
      } else {
        statusFilter = 'all';
        await refresh();
      }
    } catch (err) {
      flash(err);
      btn.disabled = false;
    }
  }

  dialog.querySelector('#new-brainstorm-btn').addEventListener('click', () => submitNew(true));
  dialog.querySelector('#new-report-form').addEventListener('submit', (e) => {
    e.preventDefault();
    submitNew(false);
  });
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
  dialog.querySelector('#new-prompt').focus();
}

function renderMarkdownWithIds(markdown) {
  const sections = sectionsOf(markdown);
  let idx = 0;
  const html = DOMPurify.sanitize(marked.parse(markdown || 'Your report is being prepared.'), {
    USE_PROFILES: { html: true, svg: true, svgFilters: false },
  });
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  tmp.querySelectorAll('h2').forEach(h => {
    if (sections[idx]) h.id = sections[idx].id;
    idx++;
  });
  return tmp.innerHTML;
}

function renderReportsView() {
  const visible = visibleReports(reports, { status: statusFilter, topic: topicFilter, query: searchQuery, sort: sortMode });
  const nonDraftCount = reports.filter(r => !r.draft).length;
  const draftCount = reports.filter(r => r.draft).length;
  const topicCounts = new Map(topicsOf(reports).map(t => [t.name, t.count]));
  const canonTopics = [...new Set([...configuredTopics, ...reports.map(topicOf)])].map(name => ({ name, count: topicCounts.get(name) || 0 }));

  root.innerHTML = `
    <header class="app-topbar">
      <div class="app-topbar-inner">
        <button type="button" class="brand" id="brand-home">
          <span class="brand-mark">✳</span>
          <div><strong>Deep Research Desk</strong><small>Think clearly, go deeper.</small></div>
        </button>
        <div class="topbar-right">
          <span id="workspace-tools"></span>
          <button id="theme" class="theme-btn" type="button" aria-label="Toggle color theme">${theme === 'light' ? 'Dark' : 'Light'}</button>
        </div>
      </div>
    </header>
    <main class="main-wrap">
      <div id="notice" class="notice" role="status"></div>
      <div class="reports-head">
        <div class="reports-title-group">
          <h1>Reports</h1>
          <span class="count-badge" id="reports-count">${statusFilter === 'draft' ? draftCount : nonDraftCount}</span>
        </div>
        <div class="report-actions"><span id="report-ideas"></span>${nonDraftCount >= 2 ? `<button type="button" class="theme-btn" id="open-merge-reports" title="Merge overlapping reports losslessly">Merge</button>` : ''}<button type="button" class="new-report-fab" id="open-new-report" title="New report" aria-label="New report">${ICONS.plus}</button></div>
      </div>

      <div class="toolbar-stack">
        <div class="search-sort-row">
          <input type="search" id="search-input" class="search-box" placeholder="Search reports, summaries, or topics..." value="${esc(searchQuery)}" aria-label="Search reports" />
          <select id="sort-select" class="sort-select" aria-label="Sort reports">
            <option value="updated" ${sortMode === 'updated' ? 'selected' : ''}>latest updated</option>
            <option value="name" ${sortMode === 'name' ? 'selected' : ''}>name a-z</option>
          </select>
        </div>
        <div class="filter-row" role="tablist" aria-label="Filter reports">
          <button type="button" class="glow-pill ${statusFilter === 'all' ? 'is-active' : ''}" data-status="all">
            <span class="glow-dot" style="--dot-color:#10b981"></span>all
          </button>
          <button type="button" class="glow-pill ${statusFilter === 'draft' ? 'is-active' : ''}" data-status="draft">
            <span class="glow-dot" style="--dot-color:#f59e0b"></span>draft${draftCount ? ` (${draftCount})` : ''}
          </button>
          <button type="button" class="glow-pill ${statusFilter === 'pinned' ? 'is-active' : ''}" data-status="pinned">
            <span class="glow-dot" style="--dot-color:#3b82f6"></span>pinned
          </button>
          <select id="topic-filter" class="topic-select-pill" aria-label="Filter by topic">
            <option value="all" ${topicFilter === 'all' ? 'selected' : ''}>all topics</option>
            ${canonTopics.map(t => `<option value="${esc(t.name)}" ${topicFilter === t.name ? 'selected' : ''}>${esc(t.name)}${t.count ? ` (${t.count})` : ''}</option>`).join('')}
          </select>
        </div>
      </div>

      <section class="cards-grid" id="cards-grid">
        ${visible.length ? visible.map(r => {
          const t = topicOf(r);
          const color = topicColor(t);
          return `
            <article class="report-card">
              <div class="card-meta-top">
                <span class="topic-pill"><span class="glow-dot" style="--dot-color:${color}"></span>${esc(t)}</span>
                <span class="updated-pill">Updated ${esc(relativeTime(r.updatedAt))}</span>
              </div>
              <button type="button" class="card-title-btn" data-open="${esc(r.id)}">${esc(titleOf(r))}</button>
              <p class="card-summary">${esc(summaryOf(r))}</p>
              <div class="card-footer">
                <div class="card-icon-row">
                  <button type="button" class="sq-btn" data-open="${esc(r.id)}" title="Read report" aria-label="Read report">${ICONS.read}</button>
                  <button type="button" class="sq-btn ${r.pinned ? 'is-pinned' : ''}" data-pin="${esc(r.id)}" title="${r.pinned ? 'Unpin' : 'Pin'}" aria-label="${r.pinned ? 'Unpin' : 'Pin'}">${ICONS.pin}</button>
                  <button type="button" class="sq-btn" data-dl="${esc(r.id)}" title="Download Markdown" aria-label="Download Markdown">${ICONS.download}</button>
                </div>
                <div class="more-wrap">
                  <button type="button" class="sq-btn" data-more-btn="${esc(r.id)}" title="More actions" aria-label="More actions">${ICONS.more}</button>
                  <div class="more-menu" data-more-menu="${esc(r.id)}" hidden>
                    <button type="button" class="more-item" data-act="promote" data-id="${esc(r.id)}">Promote to project</button>
                    <button type="button" class="more-item" data-act="offline" data-id="${esc(r.id)}">Save offline / PDF</button>
                    <button type="button" class="more-item" data-act="download" data-id="${esc(r.id)}">Download copy (.md)</button>
                    <button type="button" class="more-item" data-act="toggle-draft" data-id="${esc(r.id)}">${r.draft ? 'Publish from draft' : 'Turn into draft'}</button>
                    <button type="button" class="more-item is-danger" data-act="delete" data-id="${esc(r.id)}">Delete report</button>
                  </div>
                </div>
              </div>
            </article>
          `;
        }).join('') : `
          <div class="empty-state">
            <strong>${statusFilter === 'draft' ? 'No drafts yet' : 'No matching reports'}</strong>
            ${statusFilter === 'draft' ? 'Tap + and choose Brainstorm to start a draft brief.' : 'Try another filter or tap + to start a new research report.'}
          </div>
        `}
      </section>
    </main>
  `;

  document.querySelector('#report-ideas').append(ideaButton(openNewReportModal));
  document.querySelector('#workspace-tools').append(hubButton('research', openNewReportModal), callbackControl('reports'));
  document.querySelector('#theme').onclick = () => {
    theme = theme === 'light' ? 'dark' : 'light';
    localStorage.setItem('theme', theme);
    document.documentElement.dataset.theme = theme;
    render();
  };
  document.querySelector('#open-new-report').onclick = openNewReportModal;
  const mergeBtn = document.querySelector('#open-merge-reports');
  if (mergeBtn) mergeBtn.onclick = openMergeModal;
  document.querySelector('#search-input').oninput = (e) => {
    searchQuery = e.target.value;
    renderReportsView();
    const el = document.querySelector('#search-input');
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  };
  document.querySelector('#sort-select').onchange = (e) => { sortMode = e.target.value; render(); };
  document.querySelector('#topic-filter').onchange = (e) => { topicFilter = e.target.value; render(); };
  document.querySelectorAll('[data-status]').forEach(btn => btn.onclick = () => {
    statusFilter = btn.dataset.status;
    render();
  });
  document.querySelectorAll('[data-open]').forEach(btn => btn.onclick = () => {
    activeId = btn.dataset.open;
    render();
  });
  document.querySelectorAll('[data-pin]').forEach(btn => btn.onclick = async () => {
    const r = reports.find(x => x.id === btn.dataset.pin);
    if (!r) return;
    try {
      await api(`/api/reports/${encodeURIComponent(r.id)}`, { method: 'PATCH', body: JSON.stringify({ pinned: !r.pinned }) });
      await refresh();
    } catch (e) { flash(e); }
  });
  document.querySelectorAll('[data-dl]').forEach(btn => btn.onclick = () => {
    const r = reports.find(x => x.id === btn.dataset.dl);
    if (r) downloadMarkdown(r);
  });

  // Monochrome ... menus
  document.querySelectorAll('[data-more-btn]').forEach(btn => btn.onclick = (e) => {
    e.stopPropagation();
    const id = btn.dataset.moreBtn;
    document.querySelectorAll('[data-more-menu]').forEach(m => {
      m.hidden = m.dataset.moreMenu === id ? !m.hidden : true;
    });
  });
  document.querySelectorAll('.more-item').forEach(item => item.onclick = () => {
    const id = item.dataset.id;
    const r = reports.find(x => x.id === id);
    if (!r) return;
    document.querySelectorAll('[data-more-menu]').forEach(m => { m.hidden = true; });
    handleReportAction(item.dataset.act, r);
  });
}

// Reader view: 'report' (default) and 'pdf' use the Visual Report Spec renderer; 'classic' keeps the original reader.
let readerView = (() => { try { return localStorage.getItem('desk.readerView') || 'report'; } catch { return 'report'; } })();
function setReaderView(view) {
  readerView = view;
  try { localStorage.setItem('desk.readerView', view); } catch {}
  render();
}

function openMergeModal() {
  const existing = document.getElementById('merge-reports-dialog');
  if (existing) existing.remove();
  const candidates = reports.filter(r => !r.draft && r.status === 'ready');
  const dialog = document.createElement('dialog');
  dialog.id = 'merge-reports-dialog';
  dialog.className = 'modal';
  dialog.setAttribute('aria-labelledby', 'merge-reports-title');
  dialog.innerHTML = `
    <div class="modal-head">
      <h2 id="merge-reports-title">Merge reports</h2>
      <button type="button" class="close-red-btn" id="merge-close-btn" aria-label="Close">×</button>
    </div>
    <form class="modal-body" id="merge-reports-form">
      <p style="margin:0 0 8px;font-size:14px;color:var(--muted)">Select two to ten reports to combine losslessly. Originals stay untouched.</p>
      <div style="display:flex;flex-direction:column;gap:6px;max-height:220px;overflow:auto;margin-bottom:10px">
        ${candidates.map(r => `<label style="display:flex;align-items:center;gap:8px;font-size:14px"><input type="checkbox" name="merge-id" value="${esc(r.id)}"><span>${esc(titleOf(r))}</span></label>`).join('')}
      </div>
      <input id="merge-title" class="modal-select" maxlength="90" placeholder="Optional merged title" style="width:100%;margin-bottom:10px" />
      <div class="modal-controls-row">
        <span></span>
        <button type="submit" class="btn-primary" id="merge-submit-btn">Merge selected</button>
      </div>
    </form>
  `;
  dialog.querySelector('#merge-close-btn').onclick = () => dialog.close();
  dialog.querySelector('#merge-reports-form').onsubmit = async (e) => {
    e.preventDefault();
    const ids = Array.from(dialog.querySelectorAll('input[name="merge-id"]:checked')).map(i => i.value);
    if (ids.length < 2) { flash(new Error('Choose at least two reports to merge.')); return; }
    const title = dialog.querySelector('#merge-title').value.trim();
    const btn = dialog.querySelector('#merge-submit-btn');
    btn.disabled = true;
    try {
      const res = await api('/api/reports/merge', {
        method: 'POST',
        body: JSON.stringify({ ids, ...(title ? { title } : {}) }),
      });
      dialog.close();
      await refresh();
      if (res?.report?.id) {
        activeId = res.report.id;
        render();
      }
    } catch (err) {
      flash(err);
      btn.disabled = false;
    }
  };
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
function visualReportHtml(report) {
  if (!document.getElementById('visual-report-css')) {
    const style = document.createElement('style');
    style.id = 'visual-report-css';
    style.textContent = VISUAL_REPORT_CSS;
    document.head.append(style);
  }
  const html = renderVisualReport(specFromMarkdown(report.body, { title: titleOf(report) }), {
    view: readerView === 'pdf' ? 'pdf' : 'report',
    markdown: md => DOMPurify.sanitize(marked.parse(md)),
    svg: markup => DOMPurify.sanitize(markup, { USE_PROFILES: { svg: true, svgFilters: false } }),
  });
  return DOMPurify.sanitize(html, { ADD_ATTR: ['data-action', 'data-view', 'data-tex', 'aria-pressed', 'loading', 'decoding'] });
}

function handleReportAction(act, report) {
  if (act === 'visual') {
    setReaderView(readerView === 'classic' ? 'report' : 'classic');
    return;
  }
  if (act === 'promote') {
    confirmAction({
      title: 'Promote to project?',
      message: `Turn "${titleOf(report)}" into a build project? The report stays as it is.`,
      confirmLabel: 'Promote',
      onConfirm: async () => {
        const result = await api(`/api/reports/${encodeURIComponent(report.id)}/promote`, { method: 'POST', body: '{}' });
        const where = { 'build-pipeline': 'Sent to Build Pipeline.', 'local-hub': 'Added to the Local Hub build queue.', simulated: 'Demo only: the project brief is ready.', none: 'Project brief ready. Set BUILD_PIPELINE_URL or LOCAL_HUB_DIR to send it on.' }[result.delivered] || 'Project brief ready.';
        const note = document.getElementById('notice');
        if (note) note.textContent = where;
      },
    });
    return;
  }
  if (act === 'download') {
    downloadMarkdown(report);
    return;
  }
  if (act === 'offline') {
    confirmAction({
      title: 'Save offline copy?',
      message: `Open print / save PDF view for "${titleOf(report)}"?`,
      confirmLabel: 'Save offline',
      onConfirm: () => {
        activeId = report.id;
        render();
        setTimeout(() => window.print(), 150);
      },
    });
    return;
  }
  if (act === 'toggle-draft') {
    const nextDraft = !report.draft;
    confirmAction({
      title: nextDraft ? 'Turn into draft?' : 'Publish from draft?',
      message: nextDraft
        ? `Move "${titleOf(report)}" into Drafts? It will stay hidden until you select the draft pill.`
        : `Publish "${titleOf(report)}" back to the main Reports list?`,
      confirmLabel: nextDraft ? 'Turn into draft' : 'Publish',
      onConfirm: async () => {
        await api(`/api/reports/${encodeURIComponent(report.id)}`, { method: 'PATCH', body: JSON.stringify({ draft: nextDraft }) });
        await refresh();
      },
    });
    return;
  }
  if (act === 'delete') {
    confirmAction({
      title: 'Delete report?',
      message: `Delete "${titleOf(report)}"? This cannot be undone.`,
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: async () => {
        await api(`/api/reports/${encodeURIComponent(report.id)}`, { method: 'DELETE' });
        if (activeId === report.id) activeId = null;
        await refresh();
      },
    });
  }
}

function renderReaderView() {
  let report = reports.find(x => x.id === activeId);
  if (!report) { activeId = null; render(); return; }

  const ready = report.status === 'ready';
  const scopeKey = reportScopeKey(report.id);
  const { body: rawBody, evidence } = splitEvidence(report.body);
  const { charts: leadCharts, body } = extractLeadCharts(rawBody);
  const sections = sectionsOf(body);
  const routeState = { tier: 'auto', node: 'auto' };

  root.innerHTML = `
    <div class="reader-shell">
      <header class="reader-sticky-head">
        <div class="reader-sticky-inner">
          <div class="reader-top-row">
            <div class="reader-top-left">
              <button type="button" class="sq-btn" id="reader-back" title="Back to Reports" aria-label="Back to Reports">${ICONS.back}</button>
              <h1 class="reader-title">${esc(titleOf(report))}</h1>
            </div>
            <div class="reader-top-right">
              <span class="updated-pill" id="reader-updated">Updated ${esc(relativeTime(report.updatedAt))}</span>
              <div class="more-wrap">
                <button type="button" class="sq-btn" id="reader-more-btn" title="Report actions" aria-label="Report actions">${ICONS.more}</button>
                <div class="more-menu drop-down" id="reader-more-menu" hidden>
                  <button type="button" class="more-item" data-ract="visual">${readerView === 'classic' ? 'Visual report view' : 'Classic reader view'}</button>
                  <button type="button" class="more-item" data-ract="promote">Promote to project</button>
                  <button type="button" class="more-item" data-ract="offline">Save offline / PDF</button>
                  <button type="button" class="more-item" data-ract="download">Share / Download copy</button>
                  <button type="button" class="more-item" data-ract="toggle-draft">${report.draft ? 'Publish from draft' : 'Turn into draft'}</button>
                  <button type="button" class="more-item is-danger" data-ract="delete">Delete report</button>
                </div>
              </div>
            </div>
          </div>
          ${sections.length && readerView === 'classic' ? `
            <nav class="toc-sticky" aria-label="Report sections">
              ${sections.map(s => `<a class="toc-chip" href="#${esc(s.id)}">${esc(s.title)}</a>`).join('')}
              ${evidence ? `<a class="toc-chip" href="#sources-evidence">Sources &amp; evidence</a>` : ''}
            </nav>
          ` : ''}
        </div>
      </header>

      <main class="reader-article">
        <div id="notice" class="notice" role="status"></div>
        <article class="report-paper">
          ${leadCharts.length && readerView === 'classic' ? `
            <section class="lead-charts-block" id="lead-charts" aria-label="Key visual charts">
              <div class="lead-charts-head">
                <span class="evidence-badge">Key visuals</span>
              </div>
              <div class="lead-charts-grid">${leadCharts.map(svg => `<figure class="lead-chart-fig">${DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: false } })}</figure>`).join('')}</div>
            </section>
          ` : ''}
          ${readerView === 'classic' ? '' : `<div class="visual-report-host" id="visual-report-host">${visualReportHtml(report)}</div>`}
          <div class="markdown" id="report-body" ${readerView === 'classic' ? '' : 'hidden'}>${renderMarkdownWithIds(body)}</div>
          <section class="evidence-box" id="sources-evidence" aria-label="Sources and evidence" ${readerView === 'classic' ? '' : 'hidden'}>
            <div class="evidence-head">
              <h3>Sources &amp; evidence</h3>
              <span class="evidence-badge">Verified boundary</span>
            </div>
            <div class="markdown">${evidence ? renderMarkdownWithIds(evidence) : '<p style="margin:0;color:var(--ink-muted)">No external sources listed in this report. Verify key claims against primary sources before acting.</p>'}</div>
          </section>
        </article>
      </main>

      <section class="reader-dock" id="report-dock" aria-label="Input Engine">
        <div class="dock-inner" id="dock-form-wrap">
          <div class="mode-toggle-wrap">
            <div class="ask-modify-toggle" role="group" aria-label="Input mode">
              <button type="button" data-ie-mode="ask" class="is-active">Ask</button>
              <button type="button" data-ie-mode="modify">Modify</button>
            </div>
          </div>
          <div id="ie-context-banner" class="ie-context-banner" hidden>
            <span id="ie-context-text"></span>
            <button type="button" id="ie-context-cancel" style="border:0;background:none;cursor:pointer;font-size:16px" aria-label="Cancel">×</button>
          </div>
          <div id="ie-attach-row" class="ie-attach-row" hidden></div>
          <form id="thread-form" class="ie-input-row">
            <textarea id="ie-input" class="ie-textarea" rows="1" maxlength="10000" placeholder="Ask a question about this report..." ${ready ? '' : 'disabled'}></textarea>
            <div class="ie-toolbar">
              <div class="ie-toolbar-left">
                <input type="file" id="ie-file-input" accept=".txt,.md,.csv,.json,text/*" multiple hidden />
                <button type="button" class="sq-btn" id="ie-attach-btn" title="Attach text files" aria-label="Attach files" ${ready ? '' : 'disabled'}>${ICONS.clip}</button>
                ${optionAControlHtml('dock', routeState.tier, routeState.node)}
                <button type="button" class="ie-pill-btn" id="open-history">
                  ${ICONS.history}<span>History</span>
                  <span class="ie-count" id="history-count" ${(report.thread?.length || 0) ? '' : 'hidden'}>${(report.thread?.length || 0) * 2}</span>
                </button>
                <p id="thread-status" class="ie-status" role="status"></p>
              </div>
              <div class="ie-toolbar-right">
                <button type="button" class="btn-stop" id="ie-stop-btn" hidden>Stop</button>
                <button type="submit" class="btn-primary" id="ie-send-btn" ${ready ? '' : 'disabled'}>Send</button>
              </div>
            </div>
          </form>
        </div>
      </section>

      <dialog id="history-dialog" class="history-dialog" aria-labelledby="history-title">
        <div class="history-head">
          <h2 id="history-title">Conversation History</h2>
          <div class="history-head-actions">
            <button type="button" class="ie-pill-btn" id="clear-history">Clear</button>
            <button type="button" class="close-red-btn" id="close-history" aria-label="Close">×</button>
          </div>
        </div>
        <div id="history-messages" class="history-messages" role="log" aria-label="Report conversation"></div>
        <div id="history-dock-slot" class="history-dock-slot"></div>
      </dialog>
    </div>
  `;

  let mode = 'ask';
  let replyTo = null;
  let editingEntryId = null;
  let attachments = [];
  let busy = false;
  let messageMap = new Map();

  const $ = s => document.querySelector(s);
  const input = $('#ie-input');
  const sendBtn = $('#ie-send-btn');
  const stopBtn = $('#ie-stop-btn');
  const statusEl = $('#thread-status');
  const historyDialog = $('#history-dialog');
  const historyList = $('#history-messages');
  const clearBtn = $('#clear-history');
  const dockWrap = $('#dock-form-wrap');

  bindOptionAControl(dockWrap, 'dock', routeState);

  function fitInput() {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 110)}px`;
  }
  bindComposer(input, $('#thread-form'), scopeKey);
  input.addEventListener('input', fitInput);
  fitInput();

  $('.reader-top-right').prepend(callbackControl('report', report.id));
  $('#reader-back').onclick = () => {
    if (activeAbort) { activeAbort.abort(); activeAbort = null; }
    activeId = null;
    render();
  };
  $('#reader-more-btn').onclick = (e) => {
    e.stopPropagation();
    const menu = $('#reader-more-menu');
    menu.hidden = !menu.hidden;
  };
  $('#visual-report-host')?.addEventListener('click', event => {
    if (event.target.closest('[data-action="toggle-report-view"]')) setReaderView(nextView(readerView === 'pdf' ? 'pdf' : 'report'));
  });
  document.querySelectorAll('[data-ract]').forEach(btn => btn.onclick = () => {
    $('#reader-more-menu').hidden = true;
    handleReportAction(btn.dataset.ract, report);
  });

  document.querySelectorAll('[data-ie-mode]').forEach(btn => btn.onclick = () => {
    mode = btn.dataset.ieMode;
    document.querySelectorAll('[data-ie-mode]').forEach(b => b.classList.toggle('is-active', b === btn));
    input.placeholder = mode === 'modify' ? 'Describe how to revise this report in place...' : 'Ask a question about this report...';
  });

  function syncBanner() {
    const banner = $('#ie-context-banner');
    const text = $('#ie-context-text');
    if (editingEntryId) {
      banner.hidden = false;
      banner.classList.add('is-edit');
      text.textContent = 'Editing latest message';
      sendBtn.textContent = 'Update';
    } else if (replyTo && messageMap.has(replyTo)) {
      const target = messageMap.get(replyTo);
      banner.hidden = false;
      banner.classList.remove('is-edit');
      text.textContent = `Replying to ${target.speaker}: ${target.text.slice(0, 80)}`;
      sendBtn.textContent = 'Send';
    } else {
      banner.hidden = true;
      banner.classList.remove('is-edit');
      sendBtn.textContent = 'Send';
    }
  }

  function syncAttachments() {
    const row = $('#ie-attach-row');
    row.hidden = !attachments.length;
    row.innerHTML = attachments.map((f, idx) => `
      <span class="ie-attach-chip"><span>${esc(f.name)}</span><button type="button" data-rm-file="${idx}" aria-label="Remove">×</button></span>
    `).join('');
    row.querySelectorAll('[data-rm-file]').forEach(b => b.onclick = () => {
      attachments.splice(Number(b.dataset.rmFile), 1);
      syncAttachments();
    });
  }

  $('#ie-context-cancel').onclick = () => { replyTo = null; editingEntryId = null; syncBanner(); };
  $('#ie-attach-btn').onclick = () => $('#ie-file-input').click();
  $('#ie-file-input').onchange = async (e) => {
    const picked = Array.from(e.target.files || []);
    const err = checkAttachments([...attachments.map(a => ({ name: a.name, size: a.text.length })), ...picked]);
    if (err) { statusEl.textContent = err; e.target.value = ''; return; }
    for (const file of picked) attachments.push({ name: file.name, text: await file.text() });
    e.target.value = '';
    syncAttachments();
  };

  function renderHistory() {
    messageMap = new Map();
    const entries = report.thread ?? [];
    const lastId = entries.at(-1)?.id;
    for (const [index, entry] of entries.entries()) {
      const id = entry.id ?? `legacy-${index}`;
      messageMap.set(`${id}:user`, {
        entryId: id,
        isLatest: id === lastId,
        speaker: 'You',
        label: entry.mode === 'modify' ? 'You · Modify' : 'You',
        text: entry.message,
        quote: entry.replyTo,
        attachments: entry.attachments || [],
        editedAt: entry.editedAt,
      });
      messageMap.set(`${id}:assistant`, {
        entryId: id,
        speaker: 'Desk',
        label: 'Desk',
        text: entry.answer,
      });
    }

    const countEl = $('#history-count');
    if (countEl) {
      countEl.textContent = String(messageMap.size);
      countEl.hidden = messageMap.size === 0;
    }

    historyList.innerHTML = messageMap.size ? [...messageMap].map(([id, m]) => {
      const quote = m.quote ? messageMap.get(m.quote) : null;
      const isUser = m.speaker === 'You';
      return `
        <article class="bubble ${isUser ? 'bubble-user' : 'bubble-assistant'}" data-msg-id="${esc(id)}">
          ${quote ? `<blockquote><strong>${esc(quote.speaker)}</strong> ${esc(quote.text.slice(0, 120))}</blockquote>` : ''}
          ${m.attachments?.length ? `<div style="font-size:11.5px;opacity:0.85">Attached: ${m.attachments.map(a => esc(a.name)).join(', ')}</div>` : ''}
          <div>${isUser ? esc(m.text) : renderMarkdownWithIds(m.text)}</div>
          <div class="bubble-meta">
            <span>${esc(m.label)}</span>
            ${isUser ? '<span class="ie-tick ie-tick-read" title="Answered">✓✓</span>' : ''}
            ${m.editedAt ? '<em>edited</em>' : ''}
            <button type="button" class="bubble-act" data-reply="${esc(id)}">Reply</button>
            ${isUser && m.isLatest ? `<button type="button" class="bubble-act" data-edit="${esc(m.entryId)}">Edit</button><button type="button" class="bubble-act" data-retry="${esc(m.entryId)}">Retry</button>` : ''}
          </div>
        </article>
      `;
    }).join('') : '<p style="margin:auto;color:var(--ink-muted)">No messages yet. Ask a question or switch to Modify below.</p>';

    historyList.querySelectorAll('[data-reply]').forEach(b => b.onclick = () => {
      editingEntryId = null;
      replyTo = b.dataset.reply;
      syncBanner();
      input.focus();
    });
    historyList.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => {
      const entry = (report.thread ?? []).find(x => x.id === b.dataset.edit);
      if (!entry) return;
      replyTo = null;
      editingEntryId = entry.id;
      input.value = entry.message;
      syncBanner();
      input.focus();
    });
    historyList.querySelectorAll('[data-retry]').forEach(b => b.onclick = async () => {
      if (busy) return;
      const controller = new AbortController();
      activeAbort = controller;
      setBusy(true, 'Retrying...');
      try {
        const updated = await api(`/api/reports/${encodeURIComponent(report.id)}/thread/${encodeURIComponent(b.dataset.retry)}/retry`, {
          method: 'POST',
          body: JSON.stringify({ scopeKey, tier: routeState.tier, node: routeState.node }),
          signal: controller.signal,
        });
        applyUpdatedReport(updated);
        statusEl.textContent = 'Retried';
      } catch (err) {
        statusEl.textContent = err.name === 'AbortError' ? 'Stopped' : err.message;
      } finally {
        if (activeAbort === controller) activeAbort = null;
        setBusy(false);
      }
    });
    // Swipe right on any bubble to quote-reply
    historyList.querySelectorAll('[data-msg-id]').forEach(el => {
      let sx = 0, sy = 0, swiping = false;
      el.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; sx = e.clientX; sy = e.clientY; swiping = true; });
      el.addEventListener('pointermove', e => {
        if (!swiping) return;
        const dx = e.clientX - sx, dy = Math.abs(e.clientY - sy);
        if (dy > 32) { swiping = false; el.style.transform = ''; return; }
        if (dx > 8) el.style.transform = `translateX(${Math.min(dx * 0.5, 40)}px)`;
      });
      const done = e => {
        if (!swiping) return;
        const dx = e.clientX - sx;
        swiping = false;
        el.style.transform = '';
        if (dx > 48) { editingEntryId = null; replyTo = el.dataset.msgId; syncBanner(); input.focus(); }
      };
      el.addEventListener('pointerup', done);
      el.addEventListener('pointercancel', () => { swiping = false; el.style.transform = ''; });
    });

    clearBtn.disabled = busy || !messageMap.size;
    historyList.scrollTop = historyList.scrollHeight;
  }

  function applyUpdatedReport(updated) {
    reports = reports.map(x => x.id === updated.id ? updated : x);
    if (report.body !== updated.body) {
      const split = splitEvidence(updated.body);
      const { body: nextBody } = extractLeadCharts(split.body);
      $('#report-body').innerHTML = renderMarkdownWithIds(nextBody);
    }
    report = updated;
    $('#reader-updated').textContent = `Updated ${relativeTime(report.updatedAt)}`;
    renderHistory();
  }

  function setBusy(state, msg = '') {
    busy = state;
    sendBtn.disabled = !ready || state;
    sendBtn.hidden = state;
    stopBtn.hidden = !state;
    input.readOnly = state;
    clearBtn.disabled = state || !messageMap.size;
    if (msg) statusEl.textContent = msg;
  }

  stopBtn.onclick = async () => {
    if (activeAbort) {
      activeAbort.abort();
      activeAbort = null;
    }
    try {
      await api(`/api/reports/${encodeURIComponent(report.id)}/thread/stop`, {
        method: 'POST',
        body: JSON.stringify({ scopeKey }),
      });
    } catch {}
    setBusy(false, 'Stopped');
  };

  $('#open-history').onclick = () => {
    $('#history-dock-slot').append(dockWrap);
    historyDialog.showModal();
    renderHistory();
  };
  $('#close-history').onclick = () => historyDialog.close();
  historyDialog.addEventListener('close', () => {
    if (dockWrap.isConnected) $('#report-dock').append(dockWrap);
  });

  clearBtn.onclick = () => {
    confirmAction({
      title: 'Clear conversation history?',
      message: 'Remove all messages in this report thread? Your report and applied edits will stay intact.',
      confirmLabel: 'Clear history',
      danger: true,
      onConfirm: async () => {
        setBusy(true, 'Clearing...');
        try {
          const updated = await api(`/api/reports/${encodeURIComponent(report.id)}/thread`, { method: 'DELETE' });
          replyTo = null;
          editingEntryId = null;
          syncBanner();
          applyUpdatedReport(updated);
          statusEl.textContent = 'History cleared';
        } catch (err) { statusEl.textContent = err.message; }
        finally { setBusy(false); }
      },
    });
  };

  $('#thread-form').onsubmit = async (e) => {
    e.preventDefault();
    const message = input.value.trim();
    if ((!message && !attachments.length) || busy) return;
    const currentEdit = editingEntryId;
    const currentReply = replyTo;
    const currentFiles = [...attachments];
    const controller = new AbortController();
    activeAbort = controller;

    setBusy(true, currentEdit ? 'Updating...' : (mode === 'modify' ? 'Revising report...' : 'Answering...'));
    try {
      const updated = currentEdit
        ? await api(`/api/reports/${encodeURIComponent(report.id)}/thread/${encodeURIComponent(currentEdit)}`, {
            method: 'PATCH',
            body: JSON.stringify({ message, scopeKey, tier: routeState.tier, node: routeState.node }),
            signal: controller.signal,
          })
        : await api(`/api/reports/${encodeURIComponent(report.id)}/thread`, {
            method: 'POST',
            body: JSON.stringify({ message, mode, replyTo: currentReply, attachments: currentFiles, scopeKey, tier: routeState.tier, node: routeState.node }),
            signal: controller.signal,
          });
      setComposerText(input, '');
      replyTo = null;
      editingEntryId = null;
      attachments = [];
      syncBanner();
      syncAttachments();
      applyUpdatedReport(updated);
      statusEl.textContent = mode === 'modify' ? 'Report updated ✓✓' : 'Answered ✓✓';
    } catch (err) {
      statusEl.textContent = err.name === 'AbortError' ? 'Stopped' : err.message;
    } finally {
      if (activeAbort === controller) activeAbort = null;
      setBusy(false);
    }
  };

  renderHistory();
}

document.addEventListener('click', () => {
  document.querySelectorAll('.more-menu').forEach(m => { m.hidden = true; });
  document.querySelectorAll('.opt-a-popover').forEach(p => { p.hidden = true; });
});

function render() {
  if (activeId) renderReaderView();
  else renderReportsView();
}

async function refresh() {
  [reports, configuredTopics] = await Promise.all([
    api('/api/reports'), api('/api/topics').catch(() => TOPIC_CANON),
  ]);
  render();
}

refresh().catch(flash);
setInterval(() => {
  if (reports.some(r => r.status === 'researching')) refresh().catch(() => {});
}, 4000);
