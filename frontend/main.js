import {marked} from 'marked';import DOMPurify from 'dompurify';import {enableTabSwipe} from './tab-swipe.js';import './style.css';
const root=document.querySelector('#app');let reports=[],active=null,tab='new',topics=JSON.parse(localStorage.getItem('topics')||'[]'),theme=localStorage.getItem('theme')||'light';document.documentElement.dataset.theme=theme;
const followDrafts=new Map();
function fitResearchDock(){const vv=window.visualViewport;document.documentElement.style.setProperty('--research-keyboard-inset',`${vv?Math.max(0,window.innerHeight-vv.height-vv.offsetTop):0}px`)}
window.visualViewport?.addEventListener('resize',fitResearchDock);window.visualViewport?.addEventListener('scroll',fitResearchDock);window.addEventListener('resize',fitResearchDock);fitResearchDock();
const icon=(name)=>`<svg viewBox="0 0 24 24" aria-hidden="true">${({pin:'<path d="M9 3h6l-1 5 4 4v2H6v-2l4-4zM12 14v7"/>',trash:'<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>',read:'<path d="M5 12h14m-6-6 6 6-6 6"/>'})[name]}</svg>`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(url,options={}){const r=await fetch(url,{headers:{'Content-Type':'application/json'},...options,signal:AbortSignal.timeout(130000)});if(!r.ok){let d={};try{d=await r.json()}catch{}throw Error(d.error||`Request failed (${r.status})`)}return r.status===204?null:r.json()}
const relative=t=>{const n=Math.max(0,Math.floor((Date.now()-t)/60000));return n<1?'just now':n<60?`${n} min ago`:n<1440?`${Math.floor(n/60)} hr ago`:`${Math.floor(n/1440)} days ago`};
function shell(content){root.innerHTML=`<header><div class="brand"><span class="mark">✳</span><div><strong>Deep Research Desk</strong><small>Think clearly, go deeper.</small></div></div><button id="theme" class="subtle" aria-label="Toggle color theme">${theme==='light'?'Dark':'Light'} mode</button></header><main><nav aria-label="Workspace"><button data-tab="new" class="${tab==='new'?'selected':''}">New research</button><button data-tab="library" class="${tab==='library'?'selected':''}">Library</button></nav><div id="notice" role="status"></div>${content}</main>`;document.querySelector('#theme').onclick=()=>{theme=theme==='light'?'dark':'light';localStorage.setItem('theme',theme);document.documentElement.dataset.theme=theme;render()};document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;active=null;render()})}
function flash(e){let n=document.querySelector('#notice');if(n)n.textContent=e.message||String(e)}
function chips(){return topics.map((t,i)=>`<span class="chip"><button type="button" data-edit="${i}" aria-label="Edit ${esc(t)}">${esc(t)}</button> <button data-remove="${i}" aria-label="Remove ${esc(t)}">×</button></span>`).join('')}
function bindEdits(){document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const i=+b.dataset.edit,value=prompt('Edit topic',topics[i]);if(value!==null && value.trim()){topics[i]=value.trim();localStorage.setItem('topics',JSON.stringify(topics));document.querySelector('.chips').innerHTML=chips();bindEdits();bindRemovals()}})}
function bindRemovals(){document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{topics.splice(+b.dataset.remove,1);localStorage.setItem('topics',JSON.stringify(topics));document.querySelector('.chips').innerHTML=chips();bindEdits();bindRemovals()})}
function render(){if(active){reader();return}if(tab==='new'){shell(`<section class="intro"><p class="eyebrow">A PLACE FOR CURIOSITY</p><h1>What would you like<br>to understand?</h1><p>Turn a question into a thoughtful, structured report.</p></section><form id="new-form" class="panel"><label for="prompt">Research question</label><textarea id="prompt" required maxlength="10000" placeholder="Explore a question, idea, or emerging trend…"></textarea><div class="options"><label>Depth<select name="depth"><option value="brief">Brief</option><option value="deep">Deep</option></select></label><label>Format<select name="format"><option value="text">Text</option><option value="charts">Text + inline SVG charts</option></select></label><label>Model tier<select name="tier"><option value="auto">Auto</option><option value="fast">Fast</option><option value="think">Think</option></select></label></div><div class="topic-head"><label for="topic">Topics</label><button type="button" class="text-button" id="possible">Possible topics</button></div><div class="chips">${chips()}</div><div class="topic-input"><input id="topic" placeholder="Add a topic"><button type="button" id="add-topic">Add</button></div><button class="primary" type="submit">Start research <span>→</span></button></form><dialog id="modal"><div class="modal-head"><h2>Possible topics</h2><button id="close" aria-label="Close">×</button></div><p>Choose an idea or add your own.</p><div id="suggestions">${[...new Set([...topics,'Climate and energy','Technology trends','Business models','Health and wellbeing','Learning and education'])].map(t=>`<button type="button" class="suggestion" data-topic="${esc(t)}">+ ${esc(t)}</button>`).join('')}</div></dialog>`);bindEdits();bindRemovals();document.querySelector('#add-topic').onclick=()=>{const el=document.querySelector('#topic');addTopic(el.value);el.value=''};document.querySelector('#possible').onclick=()=>document.querySelector('#modal').showModal();document.querySelector('#close').onclick=()=>document.querySelector('#modal').close();document.querySelectorAll('[data-topic]').forEach(b=>b.onclick=()=>{addTopic(b.dataset.topic)});document.querySelector('#new-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,button=f.querySelector('[type=submit]');button.disabled=true;try{await api('/api/reports',{method:'POST',body:JSON.stringify({prompt:f.prompt.value,topics,depth:f.depth.value,charts:f.format.value==='charts',tier:f.tier.value})});tab='library';await refresh()}catch(err){flash(err);button.disabled=false}}}else{shell(`<section class="intro"><p class="eyebrow">YOUR COLLECTION</p><h1>Library</h1><p>Your research, ready whenever you are.</p></section><div class="cards">${reports.length?reports.map(r=>`<article class="card"><div class="card-top"><span class="status ${esc(r.status)}">${esc(r.status)}</span><span>${relative(r.updatedAt)}</span></div><h2><button class="open" data-open="${r.id}">${esc(r.title)}</button></h2><div class="card-actions"><button data-pin="${r.id}" aria-label="${r.pinned?'Unpin':'Pin'}" title="${r.pinned?'Unpin':'Pin'}">${icon('pin')}</button><button data-delete="${r.id}" aria-label="Delete" title="Delete">${icon('trash')}</button><button data-open="${r.id}" aria-label="Read" title="Read">${icon('read')}</button></div></article>`).join(''):'<div class="panel empty">Your library is empty. Start with a question.</div>'}</div>`);document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{active=b.dataset.open;render()});document.querySelectorAll('[data-pin]').forEach(b=>b.onclick=async()=>{try{let r=reports.find(x=>x.id===b.dataset.pin);await api(`/api/reports/${r.id}`,{method:'PATCH',body:JSON.stringify({pinned:!r.pinned})});await refresh()}catch(e){flash(e)}});document.querySelectorAll('[data-delete]').forEach(button => {
  button.onclick = () => confirmReportDeletion(button.dataset.delete);
});
}}

function confirmReportDeletion(id) {
  const report = reports.find(entry => entry.id === id);
  if (!report || document.getElementById('delete-report-dialog')) return;

  const dialog = document.createElement('dialog');
  dialog.id = 'delete-report-dialog';
  dialog.setAttribute('aria-labelledby', 'delete-report-title');
  dialog.setAttribute('aria-describedby', 'delete-report-message');
  dialog.innerHTML = `<form method="dialog">
    <h2 id="delete-report-title">Delete report?</h2>
    <p id="delete-report-message">Delete “${esc(report.title)}”? This cannot be undone.</p>
    <div class="delete-report-actions">
      <button value="cancel" autofocus>Cancel</button>
      <button value="delete" class="delete-report-button">Delete</button>
    </div>
  </form>`;
  dialog.addEventListener('close', async () => {
    dialog.remove();
    if (dialog.returnValue !== 'delete') return;
    try {
      await api(`/api/reports/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await refresh();
    } catch (error) {
      flash(error);
    }
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

function addTopic(t){t=t.trim();if(t&&!topics.includes(t)){topics.push(t);localStorage.setItem('topics',JSON.stringify(topics));const el=document.querySelector('.chips');if(el)el.innerHTML=chips();bindEdits();bindRemovals()}}
function reader() {
  let report = reports.find(item => item.id === active);
  if (!report) { active = null; render(); return; }
  const ready = report.status === 'ready';
  const renderMarkdown = body => DOMPurify.sanitize(marked.parse(body || 'Your report is being prepared.'), {
    USE_PROFILES: { html: true, svg: true, svgFilters: false },
  });
  shell(`
    <div class="reader-toolbar">
      <button id="back">← Library</button>
      <div><button id="download">Download Markdown</button><button id="print">Print / Save PDF</button></div>
    </div>
    <article class="panel report">
      <div class="card-top"><span class="status">${esc(report.status)}</span><span id="report-updated">Updated ${relative(report.updatedAt)}</span></div>
      <div class="markdown" id="report-body">${renderMarkdown(report.body)}</div>
    </article>
    <div id="report-dock">
      <form id="thread" class="thread-bar" aria-label="Report Q&amp;A and edits">
        <div id="reply-preview" class="reply-preview" hidden>
          <div><strong>Replying to <span></span></strong><div></div></div>
          <button type="button" aria-label="Cancel reply">×</button>
        </div>
        <div class="thread-actions">
          <select name="mode" aria-label="Action" ${ready ? '' : 'disabled'}>
            <option value="ask">Ask</option>
            <option value="research">Research with tools</option>
            <option value="modify">Modify in place</option>
          </select>
          <button type="button" id="open-history">History</button>
        </div>
        <input name="message" aria-label="Message" required maxlength="10000"
          placeholder="Ask a question or describe a change…" ${ready ? '' : 'disabled'}>
        <button class="primary" type="submit" ${ready ? '' : 'disabled'}>Send</button>
        <p id="thread-status" role="status"></p>
      </form>
    </div>
    <dialog id="history" class="history-dialog" aria-labelledby="history-title">
      <div class="history-head">
        <h2 id="history-title">History</h2>
        <div>
          <button id="clear-history" type="button" aria-label="Clear history" title="Clear history">${icon('trash')}</button>
          <button id="close-history" type="button" autofocus>Close</button>
        </div>
      </div>
      <p id="clear-status" role="status"></p>
      <div id="history-messages" class="history-messages" role="log" aria-label="Report conversation"></div>
      <div id="history-dock"></div>
    </dialog>`);

  const $ = selector => document.querySelector(selector);
  const dialog = $('#history');
  const form = $('#thread');
  const list = $('#history-messages');
  const clear = $('#clear-history');
  const clearStatus = $('#clear-status');
  const open = $('#open-history');
  const preview = $('#reply-preview');
  const input = form.elements.message;
  const send = form.querySelector('[type=submit]');
  const status = $('#thread-status');
  const endpoint = `/api/reports/${report.id}/thread`;
  input.value = followDrafts.get(report.id) || '';
  input.addEventListener('input', () => {
    if (input.value) followDrafts.set(report.id, input.value);
    else followDrafts.delete(report.id);
  });
  let replyTo = null;
  let messages = new Map();
  let confirmClear = false;
  let busy = false;

  function setReply(id) {
    replyTo = id;
    const message = messages.get(id);
    preview.hidden = !message;
    if (message) {
      preview.querySelector('span').textContent = message.speaker;
      preview.querySelector('strong + div').textContent = message.text;
    }
  }

  function resetClear() {
    confirmClear = false;
    clear.title = 'Clear history';
    clear.setAttribute('aria-label', clear.title);
    clearStatus.textContent = '';
    clear.classList.remove('confirm-clear');
  }

  function showHistory() {
    messages = new Map();
    for (const [index, entry] of (report.thread ?? []).entries()) {
      const id = entry.id ?? `legacy-${index}`;
      messages.set(`${id}:user`, {
        speaker: 'You', text: entry.message, quote: entry.replyTo,
        label: { ask: 'You', research: 'You · Research', modify: 'You · Modify' }[entry.mode] ?? 'You',
      });
      messages.set(`${id}:assistant`, { speaker: 'Desk', label: 'Desk', text: entry.answer });
    }
    list.innerHTML = messages.size ? [...messages].map(([id, message]) => {
      const quote = messages.get(message.quote);
      return `<article class="bubble ${message.speaker === 'You' ? 'bubble-user' : 'bubble-assistant'}">
        <strong>${message.label}</strong>
        ${quote ? `<blockquote><b>${quote.speaker}</b><span>${esc(quote.text)}</span></blockquote>` : ''}
        ${message.speaker === 'You' ? `<p>${esc(message.text)}</p>` : `<div class="bubble-answer">${renderMarkdown(message.text)}</div>`}
        <button type="button" data-reply="${esc(id)}" ${ready ? '' : 'disabled'}>Reply</button>
      </article>`;
    }).join('') : '<p class="history-empty">No messages yet. Ask about this report below.</p>';
    clear.disabled = busy || !messages.size;
    list.scrollTop = list.scrollHeight;
  }

  function updateReport(updated) {
    reports = reports.map(item => item.id === updated.id ? updated : item);
    if (!form.isConnected) return;
    if (report.body !== updated.body) $('#report-body').innerHTML = renderMarkdown(updated.body);
    report = updated;
    $('#report-updated').textContent = `Updated ${relative(report.updatedAt)}`;
    showHistory();
  }

  function setBusy(value) {
    busy = value;
    send.disabled = !ready || busy;
    input.readOnly = busy;
    form.elements.mode.disabled = !ready || busy;
    clear.disabled = busy || !messages.size;
  }

  $('#back').onclick = () => { active = null; render(); };
  $('#download').onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([report.body], { type: 'text/markdown' }));
    link.download = 'research-report.md';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  $('#print').onclick = () => window.print();
  open.onclick = () => {
    $('#history-dock').append(form);
    open.hidden = true;
    dialog.showModal();
    showHistory();
    $('#close-history').focus();
  };
  $('#close-history').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    if (!form.isConnected) return;
    $('#report-dock').append(form);
    open.hidden = false;
    resetClear();
    open.focus();
  });
  preview.querySelector('button').onclick = () => { if (!busy) { setReply(null); input.focus(); } };
  list.onclick = event => {
    const button = event.target.closest('button[data-reply]');
    if (!button || busy) return;
    resetClear();
    setReply(button.dataset.reply);
    input.focus();
  };
  clear.onclick = async () => {
    if (!confirmClear) {
      confirmClear = true;
      clear.title = 'Confirm clear history';
      clear.setAttribute('aria-label', clear.title);
      clear.classList.add('confirm-clear');
      clearStatus.textContent = 'Tap again to clear this conversation. Your report stays.';
      return;
    }
    setBusy(true);
    try {
      updateReport(await api(endpoint, { method: 'DELETE' }));
      setReply(null);
      resetClear();
      $('#close-history')?.focus();
    } catch (error) {
      clearStatus.textContent = error.message;
    } finally {
      setBusy(false);
    }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (busy || !input.value.trim()) return;
    resetClear();
    setBusy(true);
    status.textContent = 'Working…';
    try {
      const body = JSON.stringify({ mode: form.elements.mode.value, message: input.value, replyTo });
      updateReport(await api(endpoint, { method: 'POST', body }));
      input.value = '';
      followDrafts.delete(report.id);
      setReply(null);
      status.textContent = '';
      if (form.isConnected && !dialog.open) open.click();
      if (dialog.open) input.focus();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      setBusy(false);
    }
  };
}
async function refresh() {
  try {
    const before = reports.find(report => report.id === active);
    reports = await api('/api/reports');
    const after = reports.find(report => report.id === active);
    if (!before || !after || before.status !== after.status) render();
  } catch (error) { flash(error); }
}
window.addEventListener('error',e=>flash(e.error||e.message));window.addEventListener('unhandledrejection',e=>flash(e.reason));render();refresh();enableTabSwipe({panel:'main',tabs:'nav button[data-tab]',active:'.selected',canSwipe:()=>!active});setInterval(()=>{if(reports.some(r=>r.status==='researching'))refresh()},3000);if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
