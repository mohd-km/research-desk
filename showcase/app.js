import { openIdeas as showIdeas } from "./recommendations.js";
(() => {
  const host = document.getElementById('desk-app-body');
  const shell = document.getElementById('desk-app-shell');
  if (!host || !shell) return;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TOPIC_CANON = ['tools', 'computing & ai', 'physics & energy', 'economics', 'psychology', 'biology', 'math & logic', 'industry', 'history'];
  const PALETTE = {
    'tools': '#4b6357',
    'computing & ai': '#3b82f6',
    'physics & energy': '#f59e0b',
    'economics': '#10b981',
    'psychology': '#a855f7',
    'biology': '#14b8a6',
    'math & logic': '#818cf8',
    'industry': '#f97316',
    'history': '#f43f5e',
  };
  const colorFor = t => PALETTE[t] || '#4b6357';
  const optionALabel = ({ mode = 'auto', node = 'auto' } = {}) => {
    const m = mode === 'fast' ? 'Fast' : mode === 'think' ? 'Think' : '';
    const n = node === 'pc' ? 'PC' : node === 'cloud' ? 'Cloud' : '';
    return m && n ? `${m} · ${n}` : (m || n || 'Auto');
  };

  const SAMPLE_CHART = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 175" style="width:100%;height:auto;border-radius:10px;display:block;margin:10px 0" role="img" aria-label="Illustrative benchmark chart"><rect width="560" height="175" fill="#f4f6f2"/><g fill="#0f766e"><rect x="125" y="42" width="160" height="28" rx="4"/><rect x="125" y="96" width="290" height="28" rx="4"/></g><g fill="#18251f" font-size="13" font-family="Inter,sans-serif"><text x="20" y="60">Baseline</text><text x="20" y="114">Optimized</text><text x="295" y="60">45</text><text x="425" y="114">80</text></g></svg>`;

  const state = {
    tasks: [], seenIdeas: [], ideaBatch: [],
    reports: [
      {
        id: 'rep-solar',
        title: 'Community solar: a practical overview',
        topic: 'physics & energy',
        draft: false,
        pinned: true,
        updated: '12 min ago',
        summary: 'Community solar lets several households share one installation. Allocation rules, maintenance, and bill credits shape outcomes.',
        sections: [
          { id: 'sec-idea', title: 'The idea', html: '<p>Community solar lets several households share the benefits of a solar installation. Program design matters as much as equipment: allocation, maintenance, and billing all shape the outcome.</p>' },
          { id: 'sec-cap', title: 'Illustrative capacity', html: `<p>Fictional example comparing baseline vs shared allocation capacity:</p>${SAMPLE_CHART}` },
          { id: 'sec-next', title: 'What to investigate', html: '<ul><li>Local eligibility and grid interconnection rules.</li><li>Upfront costs, ownership, and maintenance duties.</li><li>Bill credits across seasonal usage scenarios.</li></ul>' },
        ],
        evidence: 'Fictional demonstration fixture. Verify local utility tariffs and subscription terms from primary provider documents before committing.',
        thread: [],
      },
      {
        id: 'rep-library',
        title: 'Designing a calmer digital library',
        topic: 'tools',
        draft: false,
        pinned: false,
        updated: '1 hr ago',
        summary: 'A small, searchable collection works better when capture, review, and retrieval have distinct purposes instead of elaborate folders.',
        sections: [
          { id: 'sec-find', title: 'Key finding', html: '<p>A small, searchable collection is easier to revisit when capture, review, and retrieval have distinct jobs.</p>' },
          { id: 'sec-app', title: 'Suggested approach', html: '<ol><li>Capture useful items with a one-line reason.</li><li>Review the collection on a calm weekly rhythm.</li><li>Keep a few meaningful topics instead of deep folder trees.</li></ol>' },
        ],
        evidence: 'Fictional demonstration fixture. Test retrieval speed with real readers rather than inferring effects from sample copy.',
        thread: [],
      },
      {
        id: 'rep-agents',
        title: 'Local coding agents for offline research',
        topic: 'computing & ai',
        draft: true,
        pinned: false,
        updated: 'just now',
        summary: 'Draft brief exploring how local coding CLIs synthesize Markdown notes while keeping verified citations separate from inference.',
        sections: [
          { id: 'sec-q', title: 'Working question', html: '<p>How reliably can local coding CLIs synthesize long Markdown notes with deterministic source boundaries?</p>' },
          { id: 'sec-ang', title: 'Open angles', html: '<ul><li>Latency vs depth trade-offs across brief and deep tiers.</li><li>Separating verified citations from model inference.</li></ul>' },
        ],
        evidence: 'Draft in progress. Use Ask below to sharpen scope before finalizing.',
        thread: [],
      },
      {
        id: 'rep-grid-econ',
        title: 'Grid-scale storage unit economics',
        topic: 'economics',
        draft: false,
        pinned: false,
        updated: '3 hr ago',
        summary: 'Comparing 4-hour LFP battery arbitrage against pumped hydro across regional peak-to-off-peak spreads.',
        sections: [
          { id: 'sec-econ', title: 'Spread sensitivity', html: '<p>Revenue depends on daily peak-to-trough price dispersion, round-trip efficiency, and cycle degradation.</p>' },
          { id: 'sec-capex', title: 'Capital payback', html: '<p>Pack cost declines shift the binding constraint from hardware capex to interconnection queue timelines.</p>' },
        ],
        evidence: 'Fictional demonstration fixture for the 3-column desktop card grid and 9-tag topic canon.',
        thread: [],
      },
    ],
    scopes: {},
    pendingTimer: null,
    activeId: null,
    status: 'all',
    topic: 'all',
    query: '',
    sort: 'updated',
    ieMode: 'ask',
    replyTo: null,
    editingId: null,
    attachments: [],
    historyOpen: false,
    clearArmed: false,
    seq: 0,
  };

  const ICONS = {
    plus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    read: '<svg viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M9 3h6l-1 5 4 4v2H6v-2l4-4zM12 14v7"/></svg>',
    dl: '<svg viewBox="0 0 24 24"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M19 12H5m6 6-6-6 6-6"/></svg>',
    bulb: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/></svg>',
    clip: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>',
  };

  function visibleList() {
    const q = state.query.trim().toLowerCase();
    const list = state.reports.filter(r => {
      if (state.status === 'draft' ? !r.draft : r.draft) return false;
      if (state.status === 'pinned' && !r.pinned) return false;
      if (state.topic !== 'all' && r.topic !== state.topic) return false;
      if (!q) return true;
      return `${r.title} ${r.summary} ${r.topic}`.toLowerCase().includes(q);
    });
    return state.sort === 'name' ? [...list].sort((a, b) => a.title.localeCompare(b.title)) : list;
  }

  function removeOverlays() {
    shell.querySelectorAll('.rd-overlay').forEach(el => el.remove());
  }

  function openConfirm(title, message, label, danger, onOk) {
    removeOverlays();
    const ov = document.createElement('div');
    ov.className = 'rd-overlay';
    ov.innerHTML = `
      <div class="rd-modal" role="dialog" aria-modal="true">
        <div class="rd-modal-head"><h4>${esc(title)}</h4><button type="button" class="rd-x" data-close aria-label="Close">×</button></div>
        <div class="rd-modal-body">
          <p style="margin:0;font-size:13.5px;color:#555">${esc(message)}</p>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:6px">
            <button type="button" class="rd-btn-sm" data-close>Cancel</button>
            <button type="button" class="rd-btn-send" style="${danger ? 'background:#dc2626' : ''}" data-ok>${esc(label)}</button>
          </div>
        </div>
      </div>
    `;
    ov.querySelectorAll('[data-close]').forEach(b => b.onclick = () => ov.remove());
    ov.querySelector('[data-ok]').onclick = () => { ov.remove(); onOk(); };
    shell.append(ov);
  }

  function openNewModal() {
    removeOverlays();
    let depth = 'brief';
    const ov = document.createElement('div');
    ov.className = 'rd-overlay';
    ov.innerHTML = `
      <div class="rd-modal" role="dialog" aria-modal="true" aria-label="New report">
        <div class="rd-modal-head">
          <h4>New report</h4>
          <div style="display:flex;gap:7px">
            <button type="button" class="rd-bulb" id="rd-brainstorm" title="Brainstorm as draft">${ICONS.bulb}</button>
            <button type="button" class="rd-x" id="rd-modal-close" aria-label="Close">×</button>
          </div>
        </div>
        <form class="rd-modal-body" id="rd-new-form">
          <textarea class="rd-textarea" id="rd-new-prompt" required placeholder="Ask a question to generate a structured report, or tap the yellow lightbulb to brainstorm a draft..."></textarea>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <div class="rd-mode-seg">
                <button type="button" data-d="brief" class="is-active">Brief</button>
                <button type="button" data-d="deep">Deep</button>
              </div>
              <select id="rd-new-tier" class="rd-topic-sel" aria-label="Tier">
                <option value="auto" selected>auto</option>
                <option value="fast">fast</option>
                <option value="think">think</option>
              </select>
              <select id="rd-new-topic" class="rd-topic-sel" aria-label="Topic">
                ${TOPIC_CANON.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}
              </select>
            </div>
            <button type="submit" class="rd-btn-send">Generate</button>
          </div>
        </form>
      </div>
    `;
    ov.querySelector('#rd-modal-close').onclick = () => ov.remove();
    ov.querySelectorAll('[data-d]').forEach(b => b.onclick = () => {
      depth = b.dataset.d;
      ov.querySelectorAll('[data-d]').forEach(x => x.classList.toggle('is-active', x === b));
    });
    const createReport = (asDraft) => {
      const prompt = ov.querySelector('#rd-new-prompt').value.trim();
      if (!prompt) { ov.querySelector('#rd-new-prompt').focus(); return; }
      const topic = (ov.querySelector('#rd-new-topic').value.trim().toLowerCase()) || 'general';
      const rep = {
        id: `rep-${Date.now()}`,
        title: prompt.slice(0, 80),
        topic,
        draft: asDraft,
        pinned: false,
        updated: 'just now',
        summary: asDraft ? 'Draft brief created for brainstorming scope and comparisons.' : `Simulated ${depth} report synthesized for "${prompt.slice(0, 60)}".`,
        sections: [
          { id: 'sec-1', title: asDraft ? 'Working question' : 'Key takeaways', html: `<p>${esc(prompt)}</p>` },
          { id: 'sec-2', title: 'Next steps', html: '<ul><li>Compare primary sources and note assumptions.</li><li>Use Ask or Modify below to refine sections.</li></ul>' },
        ],
        evidence: asDraft ? 'Draft in progress. Add verified sources before publishing.' : 'Simulated browser demo output. Run locally with a CLI agent or API key for live research.',
        thread: [],
      };
      state.reports.unshift(rep);
      ov.remove();
      state.status = asDraft ? 'draft' : 'all';
      state.activeId = rep.id;
      render();
    };
    ov.querySelector('#rd-brainstorm').onclick = () => createReport(true);
    ov.querySelector('#rd-new-form').onsubmit = (e) => { e.preventDefault(); createReport(false); };
    shell.append(ov);
    ov.querySelector('#rd-new-prompt').focus();
  }

  function openIdeas() {
    showIdeas('research', () => state.reports, prompt => {
      openNewModal();
      shell.querySelector('#rd-new-prompt').value = prompt;
    });
  }
  function openHub() {
    removeOverlays(); const ov = document.createElement('div'); ov.className = 'rd-overlay';
    const draw = () => {
      ov.innerHTML = `<div class="rd-modal" role="dialog" aria-label="Hub"><div class="rd-modal-head"><h4>Hub</h4><button class="rd-x" aria-label="Close">×</button></div><div class="rd-modal-body"><form id="task-form"><input aria-label="Task title" required maxlength="180" placeholder="Add a quick task"><select aria-label="Destination"><option value="auto">Auto route</option><option value="research">Research</option><option value="build">Build</option><option value="memory">Memory</option></select><button class="rd-btn-sm">Add</button></form>${['Waiting','Running','Queued','Failed'].map(group => `<section><h4>${group}</h4>${state.tasks.filter(t => t.status === group).map(t => `<p>${esc(t.title)} · ${esc(t.target)} ${t.target === "research" ? `<button class="rd-btn-sm" data-open-task="${t.id}">Open draft</button>` : ""}</p>`).join('')}</section>`).join('')}</div></div>`;
      ov.querySelector('.rd-x').onclick = () => ov.remove();
      ov.querySelector('#task-form').onsubmit = e => { e.preventDefault(); const input = e.currentTarget.querySelector('input'); const title = input.value.trim(); const chosen = e.currentTarget.querySelector('select').value; const build = /\b(build|prototype|implement)\b/i.test(title), research = /\b(research|compare|investigate|study)\b/i.test(title); const target = chosen === 'auto' ? (build !== research ? (build ? 'build' : 'research') : 'memory') : chosen; state.tasks.push({id: ++state.seq, title, target, status:'Queued'}); draw(); };
      ov.querySelectorAll('[data-open-task]').forEach(b => b.onclick = () => {const t = state.tasks.find(x => x.id == b.dataset.openTask); ov.remove(); openNewModal(); shell.querySelector('#rd-new-prompt').value = t.title;});
    }; draw(); shell.append(ov);
  }

  function renderList() {
    const rows = visibleList();
    const nonDrafts = state.reports.filter(r => !r.draft).length;
    const drafts = state.reports.filter(r => r.draft).length;
    const topics = [...new Set(state.reports.filter(r => !r.draft).map(r => r.topic))].sort();

    host.innerHTML = `
      <div class="rd-head">
        <div class="rd-head-left">
          <h3>Reports</h3>
          <span class="rd-count" id="rd-reports-count">${state.status === 'draft' ? drafts : nonDrafts}</span>
        </div>
        <div class="rd-actions"><button type="button" class="rd-hub" id="rd-hub">Hub</button><button type="button" class="rd-ideas" id="rd-ideas" aria-label="Ideas" title="Ideas">${ICONS.bulb}</button><button type="button" class="rd-fab" id="rd-open-new" title="New report" aria-label="New report">${ICONS.plus}</button></div>
      </div>
      <div class="rd-toolbar">
        <div class="rd-search-row">
          <input type="search" id="rd-search" class="rd-search" placeholder="Search reports, summaries, or topics..." value="${esc(state.query)}" aria-label="Search reports" />
          <select id="rd-sort" class="rd-sort" aria-label="Sort reports">
            <option value="updated" ${state.sort === 'updated' ? 'selected' : ''}>latest updated</option>
            <option value="name" ${state.sort === 'name' ? 'selected' : ''}>name a-z</option>
          </select>
        </div>
        <div class="rd-filters" role="tablist">
          <button type="button" class="rd-pill ${state.status === 'all' ? 'is-active' : ''}" data-st="all"><span class="rd-dot" style="--dot:#10b981"></span>all</button>
          <button type="button" class="rd-pill ${state.status === 'draft' ? 'is-active' : ''}" data-st="draft"><span class="rd-dot" style="--dot:#f59e0b"></span>draft (${drafts})</button>
          <button type="button" class="rd-pill ${state.status === 'pinned' ? 'is-active' : ''}" data-st="pinned"><span class="rd-dot" style="--dot:#3b82f6"></span>pinned</button>
          <select id="rd-topic" class="rd-topic-sel" aria-label="Topic filter">
            <option value="all" ${state.topic === 'all' ? 'selected' : ''}>all topics</option>
            ${topics.map(t => `<option value="${esc(t)}" ${state.topic === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="rd-grid">
        ${rows.length ? rows.map(r => `
          <article class="rd-card">
            <div class="rd-card-top">
              <span class="rd-topic-tag"><span class="rd-dot" style="--dot:${colorFor(r.topic)}"></span>${esc(r.topic)}</span>
              <span class="rd-updated">Updated ${esc(r.updated)}</span>
            </div>
            <button type="button" class="rd-card-title" data-open="${esc(r.id)}">${esc(r.title)}</button>
            <p class="rd-card-sum">${esc(r.summary)}</p>
            <div class="rd-card-foot">
              <div class="rd-icons">
                <button type="button" class="rd-sq" data-open="${esc(r.id)}" title="Read" aria-label="Read">${ICONS.read}</button>
                <button type="button" class="rd-sq ${r.pinned ? 'is-pinned' : ''}" data-pin="${esc(r.id)}" title="Pin" aria-label="Pin">${ICONS.pin}</button>
                <button type="button" class="rd-sq" data-dl="${esc(r.id)}" title="Download Markdown" aria-label="Download">${ICONS.dl}</button>
              </div>
              <div class="rd-more-wrap">
                <button type="button" class="rd-sq" data-mbtn="${esc(r.id)}" title="More" aria-label="More">${ICONS.more}</button>
                <div class="rd-menu" data-mmenu="${esc(r.id)}" hidden>
                  <button type="button" data-act="draft" data-id="${esc(r.id)}">${r.draft ? 'Publish from draft' : 'Turn into draft'}</button>
                  <button type="button" class="danger" data-act="del" data-id="${esc(r.id)}">Delete report</button>
                </div>
              </div>
            </div>
          </article>
        `).join('') : '<div style="grid-column:1/-1;text-align:center;padding:34px;color:#666;border:1px dashed #ccc;border-radius:14px">No matching reports.</div>'}
      </div>
    `;

    host.querySelector('#rd-open-new').onclick = openNewModal;
    host.querySelector('#rd-ideas').onclick = openIdeas;
    host.querySelector('#rd-hub').onclick = openHub;
    host.querySelector('#rd-search').oninput = e => {
      state.query = e.target.value;
      renderList();
      const inp = host.querySelector('#rd-search');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    };
    host.querySelector('#rd-sort').onchange = e => { state.sort = e.target.value; renderList(); };
    host.querySelector('#rd-topic').onchange = e => { state.topic = e.target.value; renderList(); };
    host.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { state.status = b.dataset.st; renderList(); });
    host.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { state.activeId = b.dataset.open; state.replyTo = null; state.editingId = null; render(); });
    host.querySelectorAll('[data-pin]').forEach(b => b.onclick = () => {
      const r = state.reports.find(x => x.id === b.dataset.pin);
      if (r) { r.pinned = !r.pinned; renderList(); }
    });
    host.querySelectorAll('[data-dl]').forEach(b => b.onclick = () => {
      const r = state.reports.find(x => x.id === b.dataset.dl);
      if (!r) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([`# ${r.title}\n\n${r.summary}\n`], { type: 'text/markdown' }));
      a.download = `${r.id}.md`;
      a.click();
    });
    host.querySelectorAll('[data-mbtn]').forEach(b => b.onclick = e => {
      e.stopPropagation();
      const id = b.dataset.mbtn;
      host.querySelectorAll('[data-mmenu]').forEach(m => { m.hidden = m.dataset.mmenu === id ? !m.hidden : true; });
    });
    host.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
      const r = state.reports.find(x => x.id === b.dataset.id);
      if (!r) return;
      if (b.dataset.act === 'draft') {
        openConfirm(r.draft ? 'Publish from draft?' : 'Turn into draft?', `Update "${r.title}" status?`, r.draft ? 'Publish' : 'Turn into draft', false, () => {
          r.draft = !r.draft;
          render();
        });
      } else {
        openConfirm('Delete report?', `Delete "${r.title}"? This cannot be undone.`, 'Delete', true, () => {
          state.reports = state.reports.filter(x => x.id !== r.id);
          render();
        });
      }
    });
  }

  function scopeOf(id) {
    if (!state.scopes[id]) state.scopes[id] = { draft: '', mode: 'auto', node: 'auto' };
    return state.scopes[id];
  }

  function renderReader() {
    const r = state.reports.find(x => x.id === state.activeId);
    if (!r) { state.activeId = null; render(); return; }
    const sc = scopeOf(r.id);

    host.innerHTML = `
      <div class="rd-reader-head">
        <div class="rd-reader-top">
          <div class="rd-reader-left">
            <button type="button" class="rd-sq" id="rd-back" title="Back to Reports" aria-label="Back">${ICONS.back}</button>
            <h3 class="rd-reader-title">${esc(r.title)}</h3>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
            <span class="rd-updated">Updated ${esc(r.updated)}</span>
            <div class="rd-more-wrap">
              <button type="button" class="rd-sq" id="rd-rmore-btn" aria-label="Report actions">${ICONS.more}</button>
              <div class="rd-menu down" id="rd-rmore-menu" hidden>
                <button type="button" data-ra="draft">${r.draft ? 'Publish from draft' : 'Turn into draft'}</button>
                <button type="button" class="danger" data-ra="del">Delete report</button>
              </div>
            </div>
          </div>
        </div>
        <div class="rd-toc" aria-label="Section jumps">
          ${r.sections.map(s => `<button type="button" class="rd-toc-chip" data-jump="${esc(s.id)}">${esc(s.title)}</button>`).join('')}
          <button type="button" class="rd-toc-chip" data-jump="rd-ev-box">Sources &amp; evidence</button>
        </div>
      </div>

      <article class="rd-paper">
        ${r.sections.map(s => `<h2 id="${esc(s.id)}">${esc(s.title)}</h2>${s.html}`).join('')}
        <div class="rd-evidence" id="rd-ev-box">
          <div class="rd-evidence-head"><h4>Sources &amp; evidence</h4><span class="rd-ev-badge">Verified boundary</span></div>
          <p style="margin:0;font-size:13px;color:#555">${esc(r.evidence)}</p>
        </div>
      </article>

      <div class="rd-dock" aria-label="Option A Input Engine" data-input-scope="research:report:${esc(r.id)}">
        <div class="rd-mode-wrap">
          <div class="rd-mode-seg" role="group" aria-label="Input mode">
            <button type="button" data-im="ask" class="${state.ieMode === 'ask' ? 'is-active' : ''}">Ask</button>
            <button type="button" data-im="modify" class="${state.ieMode === 'modify' ? 'is-active' : ''}">Modify</button>
          </div>
          <div class="rd-route-wrap">
            <button type="button" class="rd-btn-sm" id="rd-route-btn" aria-haspopup="true" aria-expanded="false">${esc(optionALabel(sc))}</button>
            <div class="rd-route-pop" id="rd-route-pop" hidden>
              <div class="rd-route-row">
                <span>Mode</span>
                <div class="rd-mode-seg">
                  <button type="button" data-rm="auto" class="${sc.mode === 'auto' ? 'is-active' : ''}">Auto</button>
                  <button type="button" data-rm="fast" class="${sc.mode === 'fast' ? 'is-active' : ''}">Fast</button>
                  <button type="button" data-rm="think" class="${sc.mode === 'think' ? 'is-active' : ''}">Think</button>
                </div>
              </div>
              <div class="rd-route-row">
                <span>Node</span>
                <div class="rd-mode-seg">
                  <button type="button" data-rn="auto" class="${sc.node === 'auto' ? 'is-active' : ''}">Auto</button>
                  <button type="button" data-rn="cloud" class="${sc.node === 'cloud' ? 'is-active' : ''}">Cloud</button>
                  <button type="button" data-rn="pc" class="${sc.node === 'pc' ? 'is-active' : ''}">PC</button>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="rd-banner ${state.editingId ? 'is-edit' : ''}" id="rd-ctx-banner" ${state.replyTo || state.editingId ? '' : 'hidden'}>
          <span>${state.editingId ? 'Editing latest message' : (state.replyTo ? `Replying to: ${esc(state.replyTo.text.slice(0, 60))}` : '')}</span>
          <button type="button" id="rd-ctx-x" style="border:0;background:none;cursor:pointer;font-size:15px">×</button>
        </div>
        <form id="rd-ie-form" style="display:flex;flex-direction:column;gap:6px">
          <input id="rd-ie-input" class="rd-ie-input" value="${esc(sc.draft)}" placeholder="${state.ieMode === 'modify' ? 'Describe a revision to apply in place...' : 'Ask about this report (isolated scope)...'}" autocomplete="off" />
          <div class="rd-ie-bar">
            <div class="rd-ie-left">
              <button type="button" class="rd-btn-sm" id="rd-attach-sample">${ICONS.clip}<span>Attach note</span></button>
              <button type="button" class="rd-btn-sm" id="rd-open-hist">History (${r.thread.length * 2})</button>
              <span id="rd-ie-status" style="font-size:12px;color:#0f766e;font-weight:600"></span>
            </div>
            <div style="display:flex;gap:6px;align-items:center">
              <button type="button" class="rd-btn-stop" id="rd-ie-stop" hidden>Stop</button>
              <button type="submit" class="rd-btn-send" id="rd-ie-send">${state.editingId ? 'Update' : 'Send'}</button>
            </div>
          </div>
        </form>
      </div>
    `;

    const ieInput = host.querySelector('#rd-ie-input');
    ieInput.oninput = () => { sc.draft = ieInput.value; };
    const routeBtn = host.querySelector('#rd-route-btn');
    const routePop = host.querySelector('#rd-route-pop');
    routeBtn.onclick = e => {
      e.stopPropagation();
      routePop.hidden = !routePop.hidden;
      routeBtn.setAttribute('aria-expanded', String(!routePop.hidden));
    };
    routePop.onclick = e => e.stopPropagation();
    routePop.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { sc.mode = b.dataset.rm; renderReader(); });
    routePop.querySelectorAll('[data-rn]').forEach(b => b.onclick = () => { sc.node = b.dataset.rn; renderReader(); });

    host.querySelector('#rd-ie-stop').onclick = () => {
      if (state.pendingTimer) { clearTimeout(state.pendingTimer); state.pendingTimer = null; }
      host.querySelector('#rd-ie-stop').hidden = true;
      host.querySelector('#rd-ie-send').hidden = false;
      host.querySelector('#rd-ie-status').textContent = 'Stopped';
    };

    host.querySelector('#rd-back').onclick = () => { state.activeId = null; render(); };
    host.querySelector('#rd-rmore-btn').onclick = e => { e.stopPropagation(); host.querySelector('#rd-rmore-menu').hidden = !host.querySelector('#rd-rmore-menu').hidden; };
    host.querySelectorAll('[data-ra]').forEach(b => b.onclick = () => {
      host.querySelector('#rd-rmore-menu').hidden = true;
      if (b.dataset.ra === 'draft') {
        openConfirm(r.draft ? 'Publish from draft?' : 'Turn into draft?', `Update "${r.title}"?`, r.draft ? 'Publish' : 'Turn into draft', false, () => { r.draft = !r.draft; render(); });
      } else {
        openConfirm('Delete report?', `Delete "${r.title}"?`, 'Delete', true, () => { state.reports = state.reports.filter(x => x.id !== r.id); state.activeId = null; render(); });
      }
    });
    host.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => {
      const target = host.querySelector(`#${CSS.escape(b.dataset.jump)}`);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    host.querySelectorAll('[data-im]').forEach(b => b.onclick = () => {
      state.ieMode = b.dataset.im;
      renderReader();
    });
    const ctxX = host.querySelector('#rd-ctx-x');
    if (ctxX) ctxX.onclick = () => { state.replyTo = null; state.editingId = null; renderReader(); };
    host.querySelector('#rd-attach-sample').onclick = () => {
      state.attachments = [{ name: 'field-notes.md' }];
      host.querySelector('#rd-ie-status').textContent = 'Attached field-notes.md';
    };
    host.querySelector('#rd-open-hist').onclick = () => openHistory(r);
    host.querySelector('#rd-ie-form').onsubmit = e => {
      e.preventDefault();
      const text = ieInput.value.trim();
      if (!text || state.pendingTimer) return;
      host.querySelector('#rd-ie-send').hidden = true;
      host.querySelector('#rd-ie-stop').hidden = false;
      host.querySelector('#rd-ie-status').textContent = `Running (${optionALabel(sc)})...`;
      state.pendingTimer = setTimeout(() => {
        state.pendingTimer = null;
        sc.draft = '';
        submitThread(r, text);
      }, 320);
    };
  }

  function submitThread(r, text) {
    if (state.editingId) {
      const entry = r.thread.find(x => x.id === state.editingId);
      if (entry) {
        entry.message = text;
        entry.edited = true;
        entry.answer = entry.mode === 'modify'
          ? `Revised report in place for: "${text}".`
          : `Updated answer for "${text}" (simulated Input Engine response).`;
      }
      state.editingId = null;
    } else {
      const id = `ex-${++state.seq}`;
      const isMod = state.ieMode === 'modify';
      if (isMod) {
        r.sections.push({ id: `sec-rev-${state.seq}`, title: 'In-place revision', html: `<p>Applied requested update: ${esc(text)}</p>` });
        r.updated = 'just now';
      }
      const quotePrefix = state.replyTo ? `Following up on "${state.replyTo.text.slice(0, 48)}": ` : '';
      const attachNote = state.attachments.length ? ` (Referenced ${state.attachments.map(a => a.name).join(', ')}.)` : '';
      r.thread.push({
        id,
        mode: state.ieMode,
        message: text,
        quote: state.replyTo ? state.replyTo.text : null,
        answer: isMod
          ? `Report updated in place with a new section.${attachNote}`
          : `${quotePrefix}${r.draft ? 'Brainstorm suggestion: narrow to one decision and two concrete comparisons.' : 'Simulated Input Engine answer grounded in this report and its Sources & evidence boundary.'}${attachNote}`,
      });
      state.replyTo = null;
      state.attachments = [];
    }
    renderReader();
    const st = host.querySelector('#rd-ie-status');
    if (st) st.textContent = 'Answered ✓✓';
    if (state.historyOpen) openHistory(r);
  }

  function openHistory(r) {
    state.historyOpen = true;
    removeOverlays();
    const ov = document.createElement('div');
    ov.className = 'rd-overlay';
    const lastId = r.thread.at(-1)?.id;
    ov.innerHTML = `
      <div class="rd-modal wide" role="dialog" aria-modal="true" aria-label="Conversation History">
        <div class="rd-modal-head">
          <h4>Conversation History</h4>
          <div style="display:flex;gap:7px">
            <button type="button" class="rd-btn-sm" id="rd-clear-hist">Clear</button>
            <button type="button" class="rd-x" id="rd-close-hist" aria-label="Close">×</button>
          </div>
        </div>
        <div class="rd-modal-body" id="rd-hist-body">
          ${r.thread.length ? r.thread.map(ex => `
            <div class="rd-bubble u">
              ${ex.quote ? `<blockquote>${esc(ex.quote.slice(0, 90))}</blockquote>` : ''}
              <div>${esc(ex.message)}</div>
              <div class="rd-bmeta">
                <span>You${ex.mode === 'modify' ? ' · Modify' : ''}</span>
                <span style="color:#5eead4;font-weight:700">✓✓</span>
                ${ex.edited ? '<em>edited</em>' : ''}
                <button type="button" class="rd-bact" data-q="${esc(ex.message)}">Reply</button>
                ${ex.id === lastId ? `<button type="button" class="rd-bact" data-ed="${esc(ex.id)}">Edit</button><button type="button" class="rd-bact" data-rt="${esc(ex.id)}">Retry</button>` : ''}
              </div>
            </div>
            <div class="rd-bubble a">
              <div>${esc(ex.answer)}</div>
              <div class="rd-bmeta">
                <span>Desk</span>
                <button type="button" class="rd-bact" data-q="${esc(ex.answer)}">Reply</button>
              </div>
            </div>
          `).join('') : '<p style="margin:auto;color:#666">No messages yet. Ask a question or switch to Modify below.</p>'}
        </div>
      </div>
    `;
    ov.querySelector('#rd-close-hist').onclick = () => { state.historyOpen = false; ov.remove(); };
    const clearBtn = ov.querySelector('#rd-clear-hist');
    clearBtn.onclick = () => {
      openConfirm('Clear report conversation?', `Clear all messages in "${r.title}"? The report document stays intact.`, 'Clear history', true, () => {
        r.thread = [];
        state.historyOpen = false;
        renderReader();
      });
    };
    ov.querySelectorAll('[data-q]').forEach(b => b.onclick = () => {
      state.replyTo = { text: b.dataset.q };
      state.editingId = null;
      state.historyOpen = false;
      ov.remove();
      renderReader();
      host.querySelector('#rd-ie-input')?.focus();
    });
    ov.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => {
      const ex = r.thread.find(x => x.id === b.dataset.ed);
      if (!ex) return;
      state.editingId = ex.id;
      state.replyTo = null;
      state.historyOpen = false;
      ov.remove();
      renderReader();
      const inp = host.querySelector('#rd-ie-input');
      if (inp) { inp.value = ex.message; inp.focus(); }
    });
    ov.querySelectorAll('[data-rt]').forEach(b => b.onclick = () => {
      const ex = r.thread.find(x => x.id === b.dataset.rt);
      if (!ex) return;
      ex.answer = `${ex.answer.replace(/ \(retried\)$/, '')} (retried)`;
      openHistory(r);
    });
    shell.append(ov);
  }

  document.addEventListener('click', () => {
    host.querySelectorAll('.rd-menu').forEach(m => { m.hidden = true; });
    host.querySelectorAll('.rd-route-pop').forEach(p => { p.hidden = true; });
  });

  function render() {
    if (state.activeId) renderReader();
    else renderList();
  }

  render();
})();
