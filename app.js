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
  const state = { items: [], issues: [], issuesError: false, issueId: null, category: '全部', topic: '全部', view: 'discover', query: '', saved: readSaved() };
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
  function validImageUrl(raw) {
    if (new URLSearchParams(location.search).get('preview') === 'local' && typeof raw === 'string' && /^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/]+=*$/i.test(raw)) return raw;
    return typeof raw === 'string' && /^(?:[a-zA-Z0-9_-]+\.(?:jpe?g|png|webp|svg)|assets\/|https:\/\/)/.test(raw) ? raw : '';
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
    const imageUrl = validImageUrl(item.image);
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
      if (Number.isInteger(item.imageWidth) && item.imageWidth > 0 && Number.isInteger(item.imageHeight) && item.imageHeight > 0) {
        img.width = item.imageWidth;
        img.height = item.imageHeight;
      }
      img.addEventListener('error', () => { img.remove(); });
      link.appendChild(img);
    } else {
      visual.classList.add('is-graphic');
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
    const save = el('button', `save-button${state.saved.has(item.id) ? ' is-saved' : ''}`);
    save.type = 'button';
    save.setAttribute('aria-label', `${state.saved.has(item.id) ? '取消收藏' : '收藏'}：${item.title}`);
    save.setAttribute('aria-pressed', String(state.saved.has(item.id)));
    save.innerHTML = iconHeart;
    save.addEventListener('click', () => toggleSaved(item));
    visual.append(link, save);
    const copy = el('div', 'card-copy');
    const title = el('h3');
    const titleLink = externalLink(url, '', `打开原链接：${item.title}`);
    titleLink.textContent = item.title;
    title.appendChild(titleLink);
    const bottom = el('div', 'card-bottom');
    const origin = externalLink(url, 'origin', `打开原链接：${item.title}`);
    origin.textContent = '查看原链接';
    bottom.appendChild(origin);
    copy.appendChild(title);
    if (typeof item.description === 'string' && item.description.trim()) copy.appendChild(el('p', 'description', item.description));
    copy.appendChild(bottom);
    card.append(visual, copy);
    return card;
  }
  function issueItemIds(issue) {
    if (Array.isArray(issue.sections)) return issue.sections.flatMap(section => Array.isArray(section.itemIds) ? section.itemIds : []);
    return Array.isArray(issue.itemIds) ? issue.itemIds : [];
  }
  function itemTopics(item) {
    return [...new Set(state.issues.flatMap(issue => (Array.isArray(issue.sections) ? issue.sections : [])
      .filter(section => Array.isArray(section.itemIds) && section.itemIds.includes(item.id))
      .map(section => section.title).filter(title => typeof title === 'string' && title)))];
  }
  function issueItems(issue) {
    const byId = new Map(state.items.map(item => [item.id, item]));
    return [...new Set(issueItemIds(issue))].map(id => byId.get(id)).filter(Boolean);
  }
  function makeWeeklyMedia(item) {
    const imageUrl = validImageUrl(item.image);
    const candidate = item.category === '视频' ? validExternalUrl(item.videoUrl) : null;
    const videoUrl = candidate && candidate.startsWith('https://') ? candidate : null;
    if (!imageUrl && !videoUrl) return null;
    const figure = el('figure', 'weekly-media');
    if (videoUrl) {
      const video = document.createElement('video');
      video.controls = true;
      video.playsInline = true;
      video.preload = 'none';
      video.src = videoUrl;
      if (imageUrl) video.poster = imageUrl;
      video.setAttribute('aria-label', `播放视频：${item.title}`);
      video.addEventListener('error', () => {
        const fallback = externalLink(validExternalUrl(item.url), 'weekly-video-error');
        fallback.textContent = '视频暂时无法播放，查看原链接';
        video.replaceWith(fallback);
      });
      figure.appendChild(video);
    } else {
      const image = document.createElement('img');
      image.src = imageUrl;
      image.alt = item.imageAlt || '';
      image.loading = 'lazy';
      if (Number.isInteger(item.imageWidth) && item.imageWidth > 0 && Number.isInteger(item.imageHeight) && item.imageHeight > 0) {
        image.width = item.imageWidth;
        image.height = item.imageHeight;
      }
      image.addEventListener('error', () => { figure.hidden = true; });
      figure.appendChild(image);
    }
    const imagePage = validExternalUrl(item.imagePage);
    if (imagePage) {
      const caption = el('figcaption');
      const link = externalLink(imagePage, 'image-credit', `查看封面图片托管页面：${item.title}`);
      link.textContent = '封面来源';
      caption.appendChild(link);
      figure.appendChild(caption);
    }
    return figure;
  }
  function renderWeekly() {
    const index = $('#weekly-issues');
    const reading = $('#weekly-reading');
    const toc = $('#weekly-toc');
    const mobileToc = $('#weekly-mobile-toc-list');
    index.replaceChildren();
    reading.replaceChildren();
    toc.replaceChildren();
    mobileToc.replaceChildren();
    $('#weekly-mobile-toc').open = false;
    if (!state.issues.length) {
      reading.appendChild(el('p', 'weekly-loading', state.issuesError ? '周刊暂时无法加载，请稍后刷新页面。' : '第一期周刊还在准备中。'));
      return;
    }
    const issue = state.issues.find(entry => entry.id === state.issueId) || state.issues[0];
    state.issueId = issue.id;
    state.issues.forEach(entry => {
      const button = el('button', `weekly-issue${entry.id === issue.id ? ' is-active' : ''}`);
      button.type = 'button';
      if (entry.id === issue.id) button.setAttribute('aria-current', 'page');
      const issueName = `拾光周刊 ${entry.label || entry.title}`;
      button.appendChild(el('span', '', issueName));
      button.addEventListener('click', () => openWeekly(entry.id));
      index.appendChild(button);
    });
    const items = issueItems(issue);
    const head = el('header', 'issue-head');
    const firstImage = items.map(item => validImageUrl(item.image)).find(Boolean);
    const selectedCover = items.find(item => item.id === issue.coverItemId);
    const coverUrl = validImageUrl(issue.cover) || validImageUrl(selectedCover?.image) || firstImage;
    if (coverUrl) {
      const cover = el('div', 'issue-cover');
      const coverImage = document.createElement('img');
      coverImage.src = coverUrl;
      coverImage.alt = `${issue.title}封面`;
      coverImage.addEventListener('error', () => { cover.hidden = true; });
      cover.appendChild(coverImage);
      head.appendChild(cover);
    }
    const title = el('h2', 'issue-title', issue.title);
    const intro = el('p', 'issue-intro', issue.description || '这一期，收集一些值得再看一次的好内容。');
    const meta = el('div', 'issue-meta');
    const metaRight = el('div', 'issue-meta-right');
    const author = el('span', 'issue-author');
    const avatar = document.createElement('img');
    avatar.className = 'issue-avatar';
    avatar.src = 'favicon.svg';
    avatar.alt = '';
    author.append(avatar, document.createTextNode('拾光集'));
    const label = el('span', 'issue-label', issue.label || '拾光周刊');
    metaRight.appendChild(label);
    if (issue.date) metaRight.appendChild(el('time', 'issue-date', issue.date));
    meta.append(author, metaRight);
    head.append(title, intro, meta);
    reading.appendChild(head);
    if (!items.length) {
      reading.appendChild(el('p', 'weekly-loading', '这一期的内容还在整理中。'));
      return;
    }
    const groups = new Map();
    if (Array.isArray(issue.sections)) {
      const byId = new Map(items.map(item => [item.id, item]));
      issue.sections.forEach(section => {
        const entries = (Array.isArray(section.itemIds) ? section.itemIds : []).map(id => byId.get(id)).filter(Boolean);
        if (entries.length) groups.set(section.title || '其他', [...(groups.get(section.title || '其他') || []), ...entries]);
      });
    } else {
      items.forEach(item => {
        const category = item.category || '其他';
        if (!groups.has(category)) groups.set(category, []);
        groups.get(category).push(item);
      });
    }
    groups.forEach((entries, category) => {
      const section = el('section', 'issue-section');
      section.appendChild(el('h3', 'issue-section-title', category));
      const tocGroup = el('div', 'toc-group');
      tocGroup.appendChild(el('p', 'toc-category', category));
      toc.appendChild(tocGroup);
      const mobileGroup = el('div', 'mobile-toc-group');
      mobileGroup.appendChild(el('p', 'toc-category', category));
      mobileToc.appendChild(mobileGroup);
      entries.forEach(item => {
        const article = el('article', 'issue-item');
        article.id = `weekly-item-${item.id}`;
        const tocButton = el('button', 'toc-item', item.title);
        tocButton.type = 'button';
        tocButton.addEventListener('click', () => {
          toc.querySelectorAll('.toc-group').forEach(group => group.classList.remove('is-active'));
          tocGroup.classList.add('is-active');
          article.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        tocGroup.appendChild(tocButton);
        const mobileButton = el('button', 'mobile-toc-item', item.title);
        mobileButton.type = 'button';
        mobileButton.addEventListener('click', () => {
          $('#weekly-mobile-toc').open = false;
          article.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        mobileGroup.appendChild(mobileButton);
        const heading = el('h4', 'issue-item-title');
        const headingLink = externalLink(validExternalUrl(item.url), '', `打开原链接：${item.title}`);
        headingLink.textContent = item.title;
        heading.appendChild(headingLink);
        article.appendChild(heading);
        if (item.description) article.appendChild(el('p', 'issue-text', item.description));
        const paragraphs = Array.isArray(item.body) ? item.body : (typeof item.body === 'string' ? [item.body] : []);
        paragraphs.filter(paragraph => typeof paragraph === 'string').forEach(paragraph => article.appendChild(el('p', 'issue-text', paragraph)));
        const actions = el('div', 'issue-actions');
        const source = el('span', 'issue-source', [item.author, item.source].filter(Boolean).join(' / '));
        const save = el('button', `issue-save${state.saved.has(item.id) ? ' is-saved' : ''}`);
        save.type = 'button';
        save.setAttribute('aria-pressed', String(state.saved.has(item.id)));
        save.setAttribute('aria-label', `${state.saved.has(item.id) ? '取消收藏' : '收藏'}：${item.title}`);
        const heart = el('span', 'issue-save-icon');
        heart.innerHTML = iconHeart;
        save.append(heart, document.createTextNode(state.saved.has(item.id) ? '已收藏' : '收藏'));
        save.addEventListener('click', () => toggleSaved(item));
        actions.append(source, save);
        article.appendChild(actions);
        const media = makeWeeklyMedia(item);
        if (media) article.appendChild(media);
        section.appendChild(article);
      });
      reading.appendChild(section);
    });
    toc.querySelector('.toc-group')?.classList.add('is-active');
  }
  function openWeekly(issueId, itemId) {
    state.view = 'weekly';
    state.issueId = issueId || state.issueId;
    state.category = '全部';
    state.topic = '全部';
    state.query = '';
    search.value = '';
    render();
    const hash = state.issueId ? `#weekly/${encodeURIComponent(state.issueId)}` : '#weekly';
    history.replaceState(null, '', hash);
    const target = itemId ? document.getElementById(`weekly-item-${itemId}`) : $('#weekly');
    (target || $('#weekly')).scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    const inWeekly = state.view === 'weekly';
    $('#weekly').hidden = !inWeekly;
    $('#explore').hidden = inWeekly;
    if (inWeekly) renderWeekly();
    document.querySelectorAll('[data-saved-count]').forEach(node => node.textContent = state.items.filter(item => state.saved.has(item.id)).length);
    $('#all-count').textContent = String(state.view === 'saved' ? state.items.filter(item => state.saved.has(item.id)).length : state.items.length).padStart(2, '0');
    document.querySelectorAll('[data-view]').forEach(node => {
      const active = node.dataset.view === state.view;
      node.classList.toggle('is-active', active);
      if (active) node.setAttribute('aria-current', 'page'); else node.removeAttribute('aria-current');
    });
    document.querySelectorAll('[data-category]').forEach(node => {
      const active = node.dataset.category === state.category;
      node.classList.toggle('is-active', active);
      node.setAttribute('aria-pressed', String(active));
    });
    const topics = [...new Set(state.issues.flatMap(issue => (Array.isArray(issue.sections) ? issue.sections : [])
      .map(section => section.title).filter(title => typeof title === 'string' && title)))];
    const topicLine = $('#topic-line');
    const topicFilters = $('#topic-filters');
    topicLine.hidden = topics.length === 0;
    topicFilters.replaceChildren();
    ['全部', ...topics].forEach(topic => {
      const button = el('button', `topic-filter${state.topic === topic ? ' is-active' : ''}`, topic);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(state.topic === topic));
      button.addEventListener('click', () => { state.topic = topic; render(); });
      topicFilters.appendChild(button);
    });
    $('#section-title').innerHTML = state.view === 'saved' ? '我的收藏<span class="title-dot">.</span>' : '发现好内容<span class="title-dot">.</span>';
    $('#section-subtitle').textContent = state.view === 'saved' ? '喜欢的内容都在这里。收藏只保存在当前浏览器。' : '一些值得被发现、也值得被收藏的好东西。';
    const q = state.query.trim().toLocaleLowerCase();
    const filtered = state.items.filter(item => {
      const inView = state.view !== 'saved' || state.saved.has(item.id);
      const inCategory = state.category === '全部' || item.category === state.category;
      const itemTopicNames = itemTopics(item);
      const inTopic = state.topic === '全部' || itemTopicNames.includes(state.topic);
      const text = [item.title, item.description, item.category, item.author, item.source, item.tag, ...itemTopicNames].join(' ').toLocaleLowerCase();
      return inView && inCategory && inTopic && (!q || text.includes(q));
    });
    const columnCount = window.matchMedia('(max-width: 359px)').matches ? 1 : window.matchMedia('(max-width: 759px)').matches ? 2 : window.matchMedia('(max-width: 1100px)').matches ? 3 : window.matchMedia('(max-width: 1599px)').matches ? 4 : 5;
    const columns = filtered.length ? Array.from({ length: columnCount }, () => el('div', 'cards-column')) : [];
    filtered.forEach((item, index) => { const card = makeCard(item); if (card) columns[index % columnCount].appendChild(card); });
    cards.replaceChildren(...columns);
    $('#results-count').textContent = `共 ${filtered.length} 条内容`;
    const empty = filtered.length === 0;
    $('#empty-state').hidden = !empty;
    cards.hidden = empty;
    if (empty) {
      const savedEmpty = state.view === 'saved' && state.saved.size === 0 && !q && state.category === '全部' && state.topic === '全部';
      $('#empty-title').textContent = savedEmpty ? '还没有收藏内容' : '没有找到相关内容';
      $('#empty-text').textContent = savedEmpty ? '遇到喜欢的内容，点一下右上角的心形就能收藏。' : '换个关键词或分类再试试。';
    }
  }
  function resetAndDiscover() {
    state.view = 'discover'; state.category = '全部'; state.topic = '全部'; state.query = ''; search.value = '';
    history.replaceState(null, '', '#explore');
    render();
  }
  document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
    if (button.dataset.view === 'weekly') { openWeekly(); return; }
    state.view = button.dataset.view; state.category = '全部'; state.topic = '全部'; state.query = ''; search.value = '';
    history.replaceState(null, '', '#explore');
    render();
    $('#explore').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  document.querySelector('.brand').addEventListener('click', () => {
    state.view = 'discover'; state.category = '全部'; state.topic = '全部'; state.query = ''; search.value = '';
    render();
  });
  document.querySelectorAll('[data-category]').forEach(button => button.addEventListener('click', () => { state.category = button.dataset.category; render(); }));
  search.addEventListener('input', event => { state.query = event.target.value; render(); });
  $('#empty-button').addEventListener('click', resetAndDiscover);
  document.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); if (state.view === 'weekly') resetAndDiscover(); search.focus(); }
  });
  window.addEventListener('storage', event => { if (event.key === STORAGE_KEY) { state.saved = readSaved(); render(); } });
  ['(max-width: 359px)', '(max-width: 759px)', '(max-width: 1100px)', '(max-width: 1599px)'].forEach(query => window.matchMedia(query).addEventListener('change', render));
  const requestedWeekly = location.hash === '#weekly' || location.hash.startsWith('#weekly/');
  if (requestedWeekly) {
    state.view = 'weekly';
    try { state.issueId = decodeURIComponent(location.hash.slice('#weekly/'.length)) || null; } catch { state.issueId = null; }
  }
  async function loadWeeklyData() {
    if (new URLSearchParams(location.search).get('preview') === 'local') return fetch('weekly-data.json', { cache: 'no-store' });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const response = await fetch('https://shiguang-publisher-202612.jjboyboy.chatgpt.site/weekly-data.json', { cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error('云端周刊暂不可用');
      return response;
    } catch {
      $('#cloud-notice').hidden = false;
      return fetch('weekly-data.json', { cache: 'no-store' });
    } finally { clearTimeout(timer); }
  }
  const weeklyData = loadWeeklyData()
    .then(response => { if (!response.ok) throw new Error('无法加载周刊'); return response.json(); })
    .then(data => {
      if (new URLSearchParams(location.search).get('preview') === 'local') {
        try {
          const draft = JSON.parse(localStorage.getItem('shiguang-weekly-preview-v1') || 'null');
          if (draft?.version === 2 && draft.data && Array.isArray(draft.data.issues) && Array.isArray(draft.data.items)) {
            const savedDrafts = JSON.parse(localStorage.getItem('shiguang-weekly-drafts-v1') || '{}');
            const entries = savedDrafts[draft.issueId]?.entries || [];
            const images = new Map(entries.map(entry => [entry.id, entry.image]));
            draft.data.items.forEach(item => {
              if (item.image === `draft-image:${item.id}`) item.image = images.get(item.id) || '';
            });
            $('#weekly-preview-notice').hidden = false;
            return draft.data;
          }
          if (draft && Array.isArray(draft.issues) && Array.isArray(draft.items)) {
            $('#weekly-preview-notice').hidden = false;
            return draft;
          }
        } catch { /* A damaged local preview does not affect the public site. */ }
      }
      return data;
    })
    .catch(() => { state.issuesError = true; return { issues: [], items: [] }; });
  Promise.all([
    fetch('content.json', { cache: 'no-store' }).then(response => { if (!response.ok) throw new Error('无法加载内容'); return response.json(); }),
    weeklyData
  ]).then(([items, weekly]) => {
      if (!Array.isArray(items)) throw new Error('内容格式不正确');
      const validItem = item => item && typeof item.id === 'string' && typeof item.title === 'string' && validExternalUrl(item.url);
      const seen = new Set();
      state.items = [...items, ...(Array.isArray(weekly.items) ? weekly.items : [])].filter(item => {
        if (!validItem(item) || seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
      state.issues = (Array.isArray(weekly.issues) ? weekly.issues : []).filter(issue => issue && typeof issue.id === 'string' && issue.id !== 'weekly-example' && typeof issue.title === 'string');
      render();
    })
    .catch(() => {
      cards.replaceChildren(el('div', 'loading', '内容暂时无法加载，请刷新页面再试。'));
      $('#results-count').textContent = '';
    });
})();
