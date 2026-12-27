(() => {
  'use strict';

  const storageKey = 'sap-physical-ai-sentence-highlights-v1';
  const colors = ['yellow', 'green', 'purple'];
  const blocks = 'p, li, td, th, blockquote, dd, [data-highlightable]';
  const excluded = 'header, nav, footer, form, button, a, label, input, textarea, select, pre, code, script, style, svg, audio, video, dialog, [contenteditable], [role=button], [role=tab], [data-no-highlight], .sidebar, .voice-finder, .self-note, .footer-note, .toast, .sentence-highlight-tools';

  function install(view) {
    const doc = view.document;
    if (!doc.body || doc.querySelector('.sentence-highlight-tools')) return;
    let state = { version: 1, enabled: false, color: 'yellow', marks: {} };
    let canSave = true;
    const groups = new Map();
    const segmenter = typeof view.Intl.Segmenter === 'function'
      ? new view.Intl.Segmenter('zh', { granularity: 'sentence' }) : null;

    function readState() {
      let raw;
      try { raw = view.localStorage.getItem(storageKey); }
      catch { canSave = false; return; }
      try {
        const saved = JSON.parse(raw);
        if (saved && saved.version === 1) {
          state = {
            version: 1, enabled: saved.enabled === true,
            color: colors.includes(saved.color) ? saved.color : 'yellow',
            marks: Object.fromEntries(Object.entries(saved.marks || {})
              .filter(([id, color]) => /^[a-z0-9]+$/.test(id) && colors.includes(color)))
          };
        }
      } catch { /* Ignore damaged records and allow the next save to repair them. */ }
    }
    readState();

    const style = doc.createElement('style');
    style.textContent = `
      :root { --hl-yellow:#fff0a6; --hl-green:#c9efcf; --hl-purple:#e6d7fa; --hl-text:#162b45; }
      :root[data-theme=dark] { --hl-yellow:#655124; --hl-green:#254d3a; --hl-purple:#4e376b; --hl-text:#fff; }
      [data-sentence-id][data-highlight-color] {
        color:var(--hl-text); border-radius:3px;
        -webkit-box-decoration-break:clone; box-decoration-break:clone;
      }
      [data-highlight-color=yellow] { background:var(--hl-yellow); }
      [data-highlight-color=green] { background:var(--hl-green); }
      [data-highlight-color=purple] { background:var(--hl-purple); }
      .sentence-highlights-enabled [data-sentence-id] { cursor:pointer; }
      .sentence-highlights-enabled [data-sentence-id]:hover {
        box-shadow:0 2px 0 var(--blue,#1469bc);
      }
      [data-sentence-id]:focus-visible { outline:2px solid var(--blue,#1469bc); outline-offset:3px; }
      .sentence-highlight-tools {
        position:fixed; right:20px; bottom:max(16px,env(safe-area-inset-bottom)); z-index:10000;
        max-width:calc(100vw - 24px); padding:10px 12px; border:1px solid var(--line,#d8e2ed);
        border-radius:12px; background:var(--white,#fff); color:var(--ink,#162b45);
        box-shadow:0 4px 20px #0002; font:13px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;
      }
      .sentence-highlight-tools .hl-controls { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
      .sentence-highlight-tools button {
        display:inline-flex; align-items:center; justify-content:center; gap:6px;
        width:auto; margin:0; min-height:36px; padding:6px 10px;
        border:1px solid var(--line,#d8e2ed); border-radius:7px; background:var(--paper,#f5f8fc);
        color:var(--ink,#162b45); font:inherit; cursor:pointer;
      }
      .sentence-highlight-tools .hl-toggle[aria-pressed=true] {
        border-color:var(--blue,#1469bc); color:var(--blue,#1469bc); background:var(--soft,#eaf1fa);
      }
      .sentence-highlight-tools .hl-color { width:36px; padding:0; border-radius:50%; }
      .sentence-highlight-tools .hl-color::before {
        content:''; width:18px; height:18px; border-radius:50%; background:var(--swatch); border:1px solid #0002;
      }
      .sentence-highlight-tools .hl-color[aria-pressed=true] { outline:2px solid var(--blue,#1469bc); outline-offset:1px; }
      .sentence-highlight-tools button:focus-visible { outline:3px solid var(--blue,#1469bc); outline-offset:3px; }
      .sentence-highlight-tools .hl-count { color:var(--muted,#50657c); font-size:12px; }
      .sentence-highlight-tools .hl-hint { margin:7px 0 0; color:var(--muted,#50657c); font-size:12px; }
      body::after { content:''; display:block; height:110px; }
      @media(max-width:480px) { .sentence-highlight-tools { right:12px; left:12px; } }
      @media print { .sentence-highlight-tools { display:none!important; } body::after { display:none; } }
    `;
    doc.head.append(style);
    const toolbar = doc.createElement('div');
    toolbar.className = 'sentence-highlight-tools';
    toolbar.setAttribute('role', 'group');
    toolbar.innerHTML = `
      <div class="hl-controls">
        <button type="button" class="hl-toggle" aria-pressed="false">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m15 3 6 6-9 9-6-6Z M6 12l-3 6h6 M3 21h18"/></svg>
          <span></span>
        </button>
        <button type="button" class="hl-color" data-color="yellow" style="--swatch:#ffe17d"></button>
        <button type="button" class="hl-color" data-color="green" style="--swatch:#99d9a5"></button>
        <button type="button" class="hl-color" data-color="purple" style="--swatch:#c4a6ed"></button>
        <span class="hl-count" role="status" aria-live="polite"></span>
      </div>
      <p class="hl-hint"></p>
    `;
    doc.body.append(toolbar);

    function labels() {
      const en = doc.documentElement.lang.startsWith('en');
      return en ? {
        tool:'Sentence highlights', on:'Highlighting on', off:'Highlight',
        hint:'Click a sentence to highlight; click again to remove.',
        start:'Turn on highlighting, then click a sentence.',
        temporary:'Storage unavailable; highlights last for this session.',
        count:n => `${n} highlighted`, colors:['Yellow', 'Green', 'Purple'],
        add:'Highlight this sentence', remove:'Remove this highlight'
      } : {
        tool:'语句高亮', on:'高亮已开启', off:'语句高亮',
        hint:'点击语句高亮 · 再次点击取消 · 自动保存在本机',
        start:'开启高亮后点击语句，标记需要复习的重点。',
        temporary:'浏览器无法保存，高亮仅在本次打开时有效。',
        count:n => `已标记 ${n} 句`, colors:['黄色', '绿色', '紫色'],
        add:'高亮这句', remove:'取消这句高亮'
      };
    }

    function updateSentence(span) {
      const color = state.marks[span.dataset.sentenceId];
      if (color) span.dataset.highlightColor = color;
      else delete span.dataset.highlightColor;
      span.setAttribute('aria-pressed', String(Boolean(color)));
      span.setAttribute('aria-disabled', String(!state.enabled));
      span.tabIndex = state.enabled && span.dataset.highlightFirst === 'true' ? 0 : -1;
      span.title = color ? labels().remove : labels().add;
    }

    function render() {
      const words = labels();
      doc.body.classList.toggle('sentence-highlights-enabled', state.enabled);
      toolbar.setAttribute('aria-label', words.tool);
      toolbar.querySelector('.hl-toggle').setAttribute('aria-pressed', String(state.enabled));
      toolbar.querySelector('.hl-toggle span').textContent = state.enabled ? words.on : words.off;
      toolbar.querySelectorAll('.hl-color').forEach((button, index) => {
        button.setAttribute('aria-label', words.colors[index]);
        button.title = words.colors[index];
        button.setAttribute('aria-pressed', String(button.dataset.color === state.color));
      });
      toolbar.querySelector('.hl-count').textContent = words.count(Object.keys(state.marks).length);
      toolbar.querySelector('.hl-hint').textContent = !canSave ? words.temporary : state.enabled ? words.hint : words.start;
      groups.forEach(spans => spans.forEach(updateSentence));
    }

    function save() {
      try { view.localStorage.setItem(storageKey, JSON.stringify(state)); }
      catch { canSave = false; }
      render();
    }

    // Keys contain hashes only; the unlocked study text is never stored.
    function hash(text) {
      let a = 2166136261, b = 5381;
      for (let i = 0; i < text.length; i++) {
        a = Math.imul(a ^ text.charCodeAt(i), 16777619);
        b = Math.imul(b, 33) ^ text.charCodeAt(i);
      }
      return (a >>> 0).toString(36) + (b >>> 0).toString(36);
    }
    const normalize = text => text.replace(/\s+/g, ' ').trim();

    function prepare(block) {
      if (!block.isConnected || block.closest(excluded)) return;
      block.querySelectorAll('[data-sentence-id]').forEach(span => {
        if (span.closest(blocks) !== block) return;
        const members = groups.get(span.dataset.sentenceId);
        if (members) {
          members.delete(span);
          if (!members.size) groups.delete(span.dataset.sentenceId);
        }
        span.replaceWith(...span.childNodes);
      });
      block.normalize();
      const walker = doc.createTreeWalker(block, view.NodeFilter.SHOW_TEXT);
      const nodes = [];
      let text = '', node;
      while ((node = walker.nextNode())) {
        if (node.parentElement.closest(blocks) !== block || node.parentElement.closest(excluded)) continue;
        nodes.push({ node, start:text.length });
        text += node.textContent;
      }
      if (!normalize(text)) return;
      const context = block.closest('[id]')?.id || 'study';
      const blockKey = hash(context + '\0' + normalize(text));
      const sentences = segmenter ? Array.from(segmenter.segment(text))
        : Array.from(text.matchAll(/[\s\S]+?(?:[。！？!?]+[”’"']*|\.(?=\s|$)|$)\s*/g), match => ({segment:match[0], index:match.index}));
      const first = new Set();
      nodes.forEach(({node, start}) => {
        const fragment = doc.createDocumentFragment();
        let cursor = 0;
        sentences.forEach(sentence => {
          const from = Math.max(0, sentence.index - start);
          const to = Math.min(node.length, sentence.index + sentence.segment.length - start);
          if (to <= from || !normalize(sentence.segment)) return;
          if (from > cursor) fragment.append(doc.createTextNode(node.textContent.slice(cursor, from)));
          const part = node.textContent.slice(from, to);
          if (normalize(part)) {
            const id = hash(blockKey + '\0' + sentence.index + '\0' + normalize(sentence.segment));
            const span = doc.createElement('span');
            span.dataset.sentenceId = id;
            span.dataset.highlightFirst = String(!first.has(id));
            span.setAttribute('role', 'button');
            span.textContent = part;
            if (!groups.has(id)) groups.set(id, new Set());
            groups.get(id).add(span);
            first.add(id);
            updateSentence(span);
            fragment.append(span);
          } else fragment.append(doc.createTextNode(part));
          cursor = to;
        });
        if (cursor < node.length) fragment.append(doc.createTextNode(node.textContent.slice(cursor)));
        node.replaceWith(fragment);
      });
    }

    doc.querySelectorAll(blocks).forEach(prepare);
    render();

    toolbar.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.classList.contains('hl-toggle')) state.enabled = !state.enabled;
      else { state.color = button.dataset.color; state.enabled = true; }
      save();
    });

    function activate(event) {
      if (!state.enabled || event.target.closest('a, button, input, textarea, select, [contenteditable]')) return;
      const span = event.target.closest('[data-sentence-id]');
      if (!span) return;
      if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
      if (event.type === 'click' && (event.detail > 1 || !view.getSelection().isCollapsed)) return;
      event.preventDefault();
      event.stopPropagation();
      const id = span.dataset.sentenceId;
      if (state.marks[id]) delete state.marks[id];
      else state.marks[id] = state.color;
      save();
    }
    doc.addEventListener('click', activate, true);
    doc.addEventListener('keydown', activate, true);

    // Reapply marks when tabs, language changes, or transcripts replace content.
    const pending = new Set();
    let scheduled = false;
    const observer = new view.MutationObserver(records => {
      records.forEach(record => {
        if (record.target.parentElement?.closest('.sentence-highlight-tools') || record.target === toolbar) return;
        const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        const block = target?.closest(blocks);
        if (block && !block.closest(excluded)) pending.add(block);
        record.addedNodes.forEach(node => {
          if (node.nodeType !== 1 || node.closest(excluded)) return;
          if (node.matches(blocks)) pending.add(node);
          node.querySelectorAll(blocks).forEach(block => pending.add(block));
        });
      });
      if (!pending.size || scheduled) return;
      scheduled = true;
      view.queueMicrotask(() => {
        observer.disconnect();
        groups.forEach((spans, id) => {
          spans.forEach(span => { if (!span.isConnected) spans.delete(span); });
          if (!spans.size) groups.delete(id);
        });
        pending.forEach(prepare);
        pending.clear();
        observer.observe(doc.body, { childList:true, subtree:true, characterData:true });
        scheduled = false;
      });
    });
    observer.observe(doc.body, { childList:true, subtree:true, characterData:true });
    new view.MutationObserver(render).observe(doc.documentElement, { attributes:true, attributeFilter:['lang'] });
    view.addEventListener('storage', event => {
      if (event.key !== storageKey && event.key !== null) return;
      state = { version:1, enabled:false, color:'yellow', marks:{} };
      readState();
      render();
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const frame = document.getElementById('viewer');
    if (!frame) return;
    frame.addEventListener('load', () => {
      if (frame.hasAttribute('srcdoc')) install(frame.contentWindow);
    });
  });
})();
