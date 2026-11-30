(() => {
  'use strict';
  const STORAGE_KEY = 'shiguang-favorites-v1';
  const iconHeart = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 5.9a5 5 0 0 0-7.1 0L12 7.5l-1.7-1.6a5 5 0 0 0-7.1 7.1L12 21l8.8-8a5 5 0 0 0 0-7.1Z" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/></svg>';
  const coverLabels = {
    hierarchy: ['A NOTE ON DESIGN', 'VISUAL\nHIERARCHY'],
    print: ['A FILM BY NOWNESS', 'PARALLEL\nPRINT'],
    systems: ['DESIGN, TOGETHER', 'A DESIGN\nSYSTEM'],
    peggy: ['A FILM BY NOWNESS', 'PRIVATE\nVIEW'],
    stories: ['THOUGHTS ON UX', 'STORIES\nTHAT STAY'],
    coco: ['A FILM BY NOWNESS', 'IN A\nMOMENT']
  };
  const state = { items: [], category: '全部', view: 'discover', query: '', saved: readSaved() };
  const $ = selector => document.querySelector(selector);
  const cards = $('#cards');
  const search = $('#search');
  const toast = $('#toast');
  let toastTimer;

  function readSaved() {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return new Set(Array.isArray(value) ? value.filter(x => typeof x === 'string') : []);
    } catch { return new Set(); }
  }
  function notice(message) {
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2300);
  }
  function el(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }
  function validExternalUrl(raw) {
    try {
      const url = new URL(raw);
      return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
    } catch { return null; }
  }
  function externalLink(url, className, label) {
    const a = el('a', className);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    if (label) a.setAttribute('aria-label', label);
    return a;
  }
  function makeCard(item) {
    const url = validExternalUrl(item.url);
    if (!url) return null;
    const card = el('article', 'card');
    const visual = el('div', 'card-visual');
    const imageUrl = typeof item.image === 'string' && /^(?:[a-zA-Z0-9_-]+\.(?:jpe?g|png|webp|svg)|assets\/|https:\/\/)/.test(item.image) ? item.image : '';
    const candidateVideoUrl = item.category === '视频' ? validExternalUrl(item.videoUrl) : null;
    const videoUrl = candidateVideoUrl && candidateVideoUrl.startsWith('https://') ? candidateVideoUrl : null;
    const link = videoUrl ? el('div', 'card-cover video-cover') : externalLink(url, 'card-cover', `打开原链接：${item.title}`);
    if (videoUrl) {
      const video = document.createElement('video');
      video.controls = true;
      video.playsInline = true;
      video.preload = 'none';
      video.src = videoUrl;
      if (imageUrl) video.poster = imageUrl;
      video.setAttribute('aria-label', `播放视频：${item.title}`);
      video.addEventListener('error', () => {
        const fallback = externalLink(url, 'video-fallback', `视频无法播放，打开原链接：${item.title}`);
        fallback.textContent = '视频暂时无法播放，查看原链接';
        link.replaceChildren(fallback);
      });
      link.appendChild(video);
    } else if (imageUrl) {
      const img = document.createElement('img');
      img.src = imageUrl;
      img.alt = item.imageAlt || '';
      img.loading = 'lazy';
      img.addEventListener('error', () => { img.remove(); });
      link.appendChild(img);
    } else {
      const kind = Object.hasOwn(coverLabels, item.cover) ? item.cover : 'stories';
      const [top, title] = coverLabels[kind];
      const graphic = el('div', `graphic-cover ${kind}`);
      graphic.setAttribute('aria-hidden', 'true');
      graphic.append(el('span', 'graphic-label', top), el('span', 'graphic-decoration'), el('span', 'graphic-title', title));
      link.appendChild(graphic);
    }
    if (item.category === '视频' && !videoUrl) {
      const play = el('span', 'play-icon');
      play.setAttribute('aria-hidden', 'true');
      link.appendChild(play);
    }
    const badge = el('span', 'category-badge', item.category);
    const save = el('button', `save-button${state.saved.has(item.id) ? ' is-saved' : ''}`);
    save.type = 'button';
    save.setAttribute('aria-label', `${state.saved.has(item.id) ? '取消收藏' : '收藏'}：${item.title}`);
    save.setAttribute('aria-pressed', String(state.saved.has(item.id)));
    save.innerHTML = iconHeart;
    save.addEventListener('click', () => toggleSaved(item));
    visual.append(link, badge, save);
    const copy = el('div', 'card-copy');
    const meta = el('div', 'card-meta');
    meta.append(el('span', 'source', item.source), el('span', 'meta-dot'), el('span', '', item.tag || item.category));
    const imagePage = validExternalUrl(item.imagePage);
    if (imagePage) {
      const imageCredit = externalLink(imagePage, 'image-credit', `查看封面图片托管页面：${item.title}`);
      imageCredit.textContent = '封面来源';
      meta.append(el('span', 'meta-dot'), imageCredit);
    }
    const title = el('h3');
    const titleLink = externalLink(url, '', `打开原链接：${item.title}`);
    titleLink.textContent = item.title;
    title.appendChild(titleLink);
    const desc = el('p', 'description', item.description);
    const bottom = el('div', 'card-bottom');
    const author = el('span', '', item.author);
    const origin = externalLink(url, 'origin', `打开原链接：${item.title}`);
    origin.textContent = '查看原链接';
    bottom.append(author, origin);
    copy.append(meta, title, desc, bottom);
    card.append(visual, copy);
    return card;
  }
  function toggleSaved(item) {
    const next = new Set(state.saved);
    const wasSaved = next.has(item.id);
    if (wasSaved) next.delete(item.id); else next.add(item.id);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...next])); }
    catch { notice('收藏未保存，请允许浏览器保存网站数据'); return; }
    state.saved = next;
    render();
    notice(wasSaved ? '已从收藏中移除' : '已收藏到这个浏览器');
  }
  function render() {
    document.querySelectorAll('[data-saved-count]').forEach(node => node.textContent = state.items.filter(item => state.saved.has(item.id)).length);
    $('#all-count').textContent = String(state.view === 'saved' ? state.items.filter(item => state.saved.has(item.id)).length : state.items.length).padStart(2, '0');
    document.querySelectorAll('[data-view]').forEach(node => node.classList.toggle('is-active', node.dataset.view === state.view));
    document.querySelectorAll('[data-category]').forEach(node => {
      const active = node.dataset.category === state.category;
      node.classList.toggle('is-active', active);
      node.setAttribute('aria-pressed', String(active));
    });
    $('#section-title').innerHTML = state.view === 'saved' ? '我的收藏<span class="title-dot">.</span>' : '发现好内容<span class="title-dot">.</span>';
    $('#section-subtitle').textContent = state.view === 'saved' ? '喜欢的内容都在这里。收藏只保存在当前浏览器。' : '一些值得被发现、也值得被收藏的好东西。';
    const q = state.query.trim().toLocaleLowerCase();
    const filtered = state.items.filter(item => {
      const inView = state.view !== 'saved' || state.saved.has(item.id);
      const inCategory = state.category === '全部' || item.category === state.category;
      const text = [item.title, item.description, item.category, item.author, item.source, item.tag].join(' ').toLocaleLowerCase();
      return inView && inCategory && (!q || text.includes(q));
    });
    cards.replaceChildren();
    filtered.forEach(item => { const card = makeCard(item); if (card) cards.appendChild(card); });
    $('#results-count').textContent = `共 ${filtered.length} 条内容`;
    const empty = filtered.length === 0;
    $('#empty-state').hidden = !empty;
    cards.hidden = empty;
    if (empty) {
      const savedEmpty = state.view === 'saved' && state.saved.size === 0 && !q && state.category === '全部';
      $('#empty-title').textContent = savedEmpty ? '还没有收藏内容' : '没有找到相关内容';
      $('#empty-text').textContent = savedEmpty ? '遇到喜欢的内容，点一下右上角的心形就能收藏。' : '换个关键词或分类再试试。';
    }
  }
  function resetAndDiscover() {
    state.view = 'discover'; state.category = '全部'; state.query = ''; search.value = '';
    render();
  }
  document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
    state.view = button.dataset.view; state.category = '全部'; state.query = ''; search.value = '';
    render();
    $('#explore').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  document.querySelectorAll('[data-category]').forEach(button => button.addEventListener('click', () => { state.category = button.dataset.category; render(); }));
  search.addEventListener('input', event => { state.query = event.target.value; render(); });
  $('#empty-button').addEventListener('click', resetAndDiscover);
  document.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); search.focus(); }
  });
  window.addEventListener('storage', event => { if (event.key === STORAGE_KEY) { state.saved = readSaved(); render(); } });
  fetch('content.json')
    .then(response => { if (!response.ok) throw new Error('无法加载内容'); return response.json(); })
    .then(items => {
      if (!Array.isArray(items)) throw new Error('内容格式不正确');
      state.items = items.filter(item => item && typeof item.id === 'string' && typeof item.title === 'string' && validExternalUrl(item.url));
      render();
    })
    .catch(() => {
      cards.replaceChildren(el('div', 'loading', '内容暂时无法加载，请刷新页面再试。'));
      $('#results-count').textContent = '';
    });
})();
