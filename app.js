(() => {
  'use strict';
  const STORAGE_KEY = 'shiguang-favorites-v1';
  const iconHeart = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 5.9a5 5 0 0 0-7.1 0L12 7.5l-1.7-1.6a5 5 0 0 0-7.1 7.1L12 21l8.8-8a5 5 0 0 0 0-7.1Z" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/></svg>';
  const state = { items: [], issues: [], issuesError: false, issueId: null, topic: '全部', view: 'discover', saved: readSaved() };
  const $ = selector => document.querySelector(selector);
  const cards = $('#cards');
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
  const iconExternal = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 5h6v6M19 5l-9 9M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const iconClose = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

  function makeSaveButton(item, className = 'save-button') {
    const button = el('button', `${className}${state.saved.has(item.id) ? ' is-saved' : ''}`);
    button.type = 'button';
    const update = () => {
      const saved = state.saved.has(item.id);
      button.classList.toggle('is-saved', saved);
      button.setAttribute('aria-label', `${saved ? '取消收藏' : '收藏'}：${item.title}`);
      button.setAttribute('aria-pressed', String(saved));
    };
    button.innerHTML = iconHeart;
    update();
    button.addEventListener('click', () => { toggleSaved(item); update(); });
    return button;
  }

  function openImageViewer(item, imageUrl, originalUrl, trigger) {
    const dialog = el('dialog', 'image-viewer');
    dialog.setAttribute('aria-label', `查看图片：${item.title}`);
    const close = el('button', 'viewer-close');
    close.type = 'button';
    close.setAttribute('aria-label', '关闭图片');
    close.innerHTML = iconClose;
    close.addEventListener('click', () => dialog.close());
    const stage = el('div', 'viewer-stage');
    const image = el('img', 'viewer-image');
    image.src = imageUrl;
    image.alt = item.imageAlt || item.title;
    stage.appendChild(image);
    stage.addEventListener('click', event => { if (event.target === stage) dialog.close(); });
    const actions = el('div', 'viewer-actions');
    const original = externalLink(originalUrl, 'viewer-source', `打开原链接：${item.title}`);
    original.innerHTML = iconExternal;
    actions.append(makeSaveButton(item, 'viewer-save'), original);
    dialog.append(close, stage, actions);
    dialog.addEventListener('close', () => {
      dialog.remove();
      const target = trigger.isConnected ? trigger : [...document.querySelectorAll('button.media-trigger, button.weekly-image-trigger')]
        .find(button => button.getClientRects().length && button.getAttribute('aria-label') === trigger.getAttribute('aria-label'));
      target?.focus();
    });
    document.body.appendChild(dialog);
    dialog.showModal();
    close.focus();
  }

  // These older entries were classified as “其他”, but their source posts contain video.
  const knownVideoPosts = new Set([
    'x.com/Crypto_146827/status/2122901607709127043',
    'www.xiaohongshu.com/explore/6ae48501000000001802d983'
  ]);
  function isVideoItem(item, originalUrl) {
    if (item.category === '视频' || validExternalUrl(item.videoUrl)) return true;
    const url = new URL(originalUrl);
    return knownVideoPosts.has(`${url.hostname.toLowerCase()}${url.pathname.replace(/\/$/, '')}`);
  }
  let twitterWidgetsPromise;
  let activePlayerStop = null;
  function stopActivePlayer() {
    const stop = activePlayerStop;
    activePlayerStop = null;
    if (stop) stop();
  }
  function videoProvider(item, originalUrl) {
    const direct = validExternalUrl(item.videoUrl);
    if (direct && direct.startsWith('https://')) return { type: 'direct', url: direct };
    const url = new URL(originalUrl);
    const host = url.hostname.toLowerCase();
    if (['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com'].includes(host)) {
      const match = url.pathname.match(/\/status\/(\d+)(?:\/|$)/);
      if (match) return { type: 'x', id: match[1] };
    }
    if (['bilibili.com', 'www.bilibili.com', 'm.bilibili.com'].includes(host)) {
      const match = url.pathname.match(/\/video\/(BV[a-zA-Z0-9]+)/i);
      if (match) return { type: 'bilibili', id: match[1] };
    }
    return null;
  }
  function loadTwitterWidgets() {
    if (window.twttr?.widgets?.createVideo) return Promise.resolve(window.twttr);
    if (!twitterWidgetsPromise) {
      twitterWidgetsPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        const timer = setTimeout(() => reject(new Error('播放器加载超时')), 12000);
        script.async = true;
        script.src = 'https://platform.twitter.com/widgets.js';
        script.onload = () => {
          if (!window.twttr?.ready) { clearTimeout(timer); reject(new Error('播放器不可用')); return; }
          window.twttr.ready(() => { clearTimeout(timer); resolve(window.twttr); });
        };
        script.onerror = () => { clearTimeout(timer); reject(new Error('播放器不可用')); };
        document.head.appendChild(script);
      }).catch(error => { twitterWidgetsPromise = null; throw error; });
    }
    return twitterWidgetsPromise;
  }
  function openTwitterVideo(item, originalUrl, provider, trigger) {
    const dialog = el('dialog', 'image-viewer external-video-viewer');
    dialog.setAttribute('aria-label', `播放视频：${item.title}`);
    const close = el('button', 'viewer-close');
    close.type = 'button';
    close.setAttribute('aria-label', '关闭视频');
    close.innerHTML = iconClose;
    close.addEventListener('click', () => dialog.close());
    const content = el('div', 'external-video-content');
    const status = el('p', 'external-video-status', '正在加载原站播放器…');
    status.setAttribute('role', 'status');
    const mount = el('div', 'external-video-mount');
    content.append(status, mount);
    dialog.append(close, content);
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => { dialog.remove(); if (trigger.isConnected) trigger.focus(); });
    document.body.appendChild(dialog);
    dialog.showModal();
    close.focus();
    loadTwitterWidgets().then(twitter => twitter.widgets.createVideo(provider.id, mount, { width: 550, dnt: true }))
      .then(widget => { if (!widget) throw new Error('该视频暂不支持嵌入'); status.hidden = true; })
      .catch(() => {
        status.textContent = '暂时无法在页面内加载此视频。';
        const link = externalLink(originalUrl, 'external-video-fallback');
        link.textContent = '在原网站观看';
        status.append(' ', link);
      });
  }
  function mountVideoPlayer(item, originalUrl, provider, visual, trigger, imageUrl) {
    stopActivePlayer();
    if (provider.type === 'x') { openTwitterVideo(item, originalUrl, provider, trigger); return; }
    visual.classList.add('is-playing');
    if (!visual.style.aspectRatio) visual.style.aspectRatio = item.imageWidth && item.imageHeight ? `${item.imageWidth} / ${item.imageHeight}` : '16 / 9';
    if (provider.type === 'bilibili') {
      const frame = document.createElement('iframe');
      frame.className = 'embedded-player';
      frame.title = `播放视频：${item.title}`;
      frame.src = `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(provider.id)}&autoplay=1&muted=1`;
      frame.allow = 'autoplay; fullscreen; picture-in-picture';
      frame.allowFullscreen = true;
      visual.replaceChildren(frame);
      let observer;
      const stop = () => {
        observer?.disconnect();
        if (visual.isConnected && visual.contains(frame)) {
          visual.classList.remove('is-playing');
          visual.replaceChildren(trigger);
        }
      };
      activePlayerStop = stop;
      if ('IntersectionObserver' in window) {
        let wasVisible = false;
        observer = new IntersectionObserver(entries => entries.forEach(entry => {
          if (entry.isIntersecting) wasVisible = true;
          else if (wasVisible && activePlayerStop === stop) stopActivePlayer();
        }), { threshold: 0.1 });
        observer.observe(visual);
      }
      return;
    }
    const video = document.createElement('video');
    video.className = 'embedded-player';
    video.controls = true;
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = provider.url;
    if (imageUrl) video.poster = imageUrl;
    video.setAttribute('aria-label', `播放视频：${item.title}`);
    let observer;
    const stop = () => {
      observer?.disconnect();
      video.pause();
      if (visual.isConnected && visual.contains(video)) {
        visual.classList.remove('is-playing');
        visual.replaceChildren(trigger);
      }
    };
    activePlayerStop = stop;
    video.addEventListener('error', () => {
      if (activePlayerStop !== stop) return;
      stopActivePlayer();
      notice('视频无法在页面内播放，可以点击原网站图标观看。');
    }, { once: true });
    visual.replaceChildren(video);
    video.play().catch(() => {});
    if ('IntersectionObserver' in window) {
      let pausedByScroll = false;
      observer = new IntersectionObserver(entries => entries.forEach(entry => {
        if (!entry.isIntersecting && !video.paused) { pausedByScroll = true; video.pause(); }
        else if (entry.isIntersecting && pausedByScroll) { pausedByScroll = false; video.play().catch(() => {}); }
      }), { threshold: 0.15 });
      observer.observe(video);
    }
  }
  function makeCard(item) {
    const url = validExternalUrl(item.url);
    if (!url) return null;
    const card = el('article', 'card');
    const author = typeof item.author === 'string' && item.author.trim() ? item.author.trim() : '';
    const origin = typeof item.source === 'string' && item.source.trim() ? item.source.trim() : new URL(url).hostname.replace(/^www\./, '');
    const displayName = author || origin || '拾光集';
    const avatar = el('div', 'post-avatar', Array.from(displayName)[0]?.toUpperCase() || '拾');
    avatar.setAttribute('aria-hidden', 'true');
    const body = el('div', 'post-body');
    const heading = el('div', 'post-heading');
    heading.appendChild(el('span', 'post-author', displayName));
    if (author && origin && author !== origin) heading.appendChild(el('span', 'post-source', origin));

    const copy = el('div', 'card-copy');
    const title = el('h3');
    const titleLink = externalLink(url, '', `打开原链接：${item.title}`);
    titleLink.textContent = item.title;
    title.appendChild(titleLink);
    copy.appendChild(title);
    if (typeof item.description === 'string' && item.description.trim()) copy.appendChild(el('p', 'description', item.description));

    const visual = el('div', 'card-visual');
    const imageUrl = validImageUrl(item.image);
    const isVideo = isVideoItem(item, url);
    const provider = isVideo ? videoProvider(item, url) : null;
    const canShowImage = Boolean(imageUrl);
    let media;
    if (isVideo && provider) {
      media = el('button', 'card-cover media-trigger');
      media.type = 'button';
      media.setAttribute('aria-label', `在页面内播放视频：${item.title}`);
      media.addEventListener('click', () => mountVideoPlayer(item, url, provider, visual, media, imageUrl));
    } else if (isVideo || !canShowImage) {
      media = externalLink(url, 'card-cover media-link', `${isVideo ? '在原网站观看视频' : '打开原链接'}：${item.title}`);
    } else {
      media = el('button', 'card-cover media-trigger');
      media.type = 'button';
      media.setAttribute('aria-label', `放大图片：${item.title}`);
      media.addEventListener('click', () => openImageViewer(item, imageUrl, url, media));
    }
    if (canShowImage) {
      const image = el('img', 'post-image');
      image.src = imageUrl;
      image.alt = item.imageAlt || '';
      image.loading = 'lazy';
      if (Number.isInteger(item.imageWidth) && item.imageWidth > 0 && Number.isInteger(item.imageHeight) && item.imageHeight > 0) {
        image.width = item.imageWidth;
        image.height = item.imageHeight;
        visual.classList.add('has-dimensions');
        visual.style.width = `min(100%, ${Math.round(510 * item.imageWidth / item.imageHeight)}px)`;
        visual.style.aspectRatio = `${item.imageWidth} / ${item.imageHeight}`;
      }
      image.addEventListener('error', () => {
        if (!visual.contains(media)) return;
        if (!isVideo) { visual.hidden = true; return; }
        image.remove();
        visual.classList.remove('has-dimensions');
        visual.classList.add('no-poster');
        visual.style.width = '100%';
        visual.style.aspectRatio = '16 / 9';
      });
      media.appendChild(image);
    } else if (isVideo) {
      visual.classList.add('no-poster');
      visual.style.width = '100%';
      visual.style.aspectRatio = '16 / 9';
    } else visual.hidden = true;
    if (isVideo) {
      const play = el('span', 'play-icon');
      play.setAttribute('aria-hidden', 'true');
      media.appendChild(play);
    }
    visual.appendChild(media);

    const actions = el('div', 'card-actions');
    const original = externalLink(url, 'post-source-link', `打开原链接：${item.title}`);
    original.innerHTML = iconExternal;
    actions.append(makeSaveButton(item), original);
    body.append(heading, copy, visual, actions);
    card.append(avatar, body);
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
    const originalUrl = validExternalUrl(item.url);
    if (!originalUrl) return null;
    const figure = el('figure', 'weekly-media');
    const isVideo = isVideoItem(item, originalUrl);
    if (!imageUrl && !isVideo) return null;
    const provider = isVideo ? videoProvider(item, originalUrl) : null;
    const frame = el('div', 'weekly-media-frame');
    let media;
    if (isVideo && provider) {
      media = el('button', 'weekly-image-trigger');
      media.type = 'button';
      media.setAttribute('aria-label', `在页面内播放视频：${item.title}`);
      media.addEventListener('click', () => mountVideoPlayer(item, originalUrl, provider, frame, media, imageUrl));
    } else if (isVideo) {
      media = externalLink(originalUrl, 'weekly-media-link', `在原网站观看视频：${item.title}`);
    } else {
      media = el('button', 'weekly-image-trigger');
      media.type = 'button';
      media.setAttribute('aria-label', `放大图片：${item.title}`);
      media.addEventListener('click', () => openImageViewer(item, imageUrl, originalUrl, media));
    }
    if (imageUrl) {
      const image = document.createElement('img');
      image.src = imageUrl;
      image.alt = item.imageAlt || '';
      image.loading = 'lazy';
      if (Number.isInteger(item.imageWidth) && item.imageWidth > 0 && Number.isInteger(item.imageHeight) && item.imageHeight > 0) {
        image.width = item.imageWidth;
        image.height = item.imageHeight;
      }
      image.addEventListener('error', () => {
        if (!frame.contains(media)) return;
        if (!isVideo) { figure.hidden = true; return; }
        image.remove();
        frame.classList.add('no-poster');
      });
      media.appendChild(image);
    } else frame.classList.add('no-poster');
    if (isVideo) {
      const play = el('span', 'play-icon');
      play.setAttribute('aria-hidden', 'true');
      media.appendChild(play);
    }
    frame.appendChild(media);
    figure.appendChild(frame);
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
    state.topic = '全部';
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
    stopActivePlayer();
    const inWeekly = state.view === 'weekly';
    $('#weekly').hidden = !inWeekly;
    $('#explore').hidden = inWeekly;
    if (inWeekly) renderWeekly();
    document.querySelectorAll('[data-saved-count]').forEach(node => node.textContent = state.items.filter(item => state.saved.has(item.id)).length);
    document.querySelectorAll('[data-view]').forEach(node => {
      const active = node.dataset.view === state.view;
      node.classList.toggle('is-active', active);
      if (active) node.setAttribute('aria-current', 'page'); else node.removeAttribute('aria-current');
    });
    const topics = [...new Set(state.issues.flatMap(issue => (Array.isArray(issue.sections) ? issue.sections : [])
      .map(section => section.title).filter(title => typeof title === 'string' && title)))];
    const topicFilters = $('#topic-filters');
    topicFilters.replaceChildren();
    ['全部', ...topics].forEach(topic => {
      const button = el('button', `topic-filter${state.topic === topic ? ' is-active' : ''}`, topic);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(state.topic === topic));
      button.addEventListener('click', () => { state.topic = topic; render(); });
      topicFilters.appendChild(button);
    });
    $('#section-title').textContent = state.view === 'saved' ? '我的收藏' : '发现好内容';
    const filtered = state.items.filter(item => {
      const inView = state.view !== 'saved' || state.saved.has(item.id);
      return inView && (state.topic === '全部' || itemTopics(item).includes(state.topic));
    });
    const renderedCards = filtered.map(makeCard).filter(Boolean);
    cards.replaceChildren(...renderedCards);
    cards.hidden = !renderedCards.length;
    $('#results-count').textContent = `共 ${filtered.length} 条内容`;
    const empty = filtered.length === 0;
    $('#empty-state').hidden = !empty;
    cards.hidden = empty;
    if (empty) {
      const savedEmpty = state.view === 'saved' && state.saved.size === 0 && state.topic === '全部';
      $('#empty-title').textContent = savedEmpty ? '还没有收藏内容' : '没有找到相关内容';
      $('#empty-text').textContent = savedEmpty ? '遇到喜欢的内容，点一下心形就能收藏。' : '这个栏目暂时没有内容。';
    }
  }
  function resetAndDiscover() {
    state.view = 'discover'; state.topic = '全部';
    history.replaceState(null, '', '#explore');
    render();
  }
  document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
    if (button.dataset.view === 'weekly') { openWeekly(); return; }
    state.view = button.dataset.view; state.topic = '全部';
    history.replaceState(null, '', '#explore');
    render();
    $('#explore').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  document.querySelector('.brand').addEventListener('click', () => {
    state.view = 'discover'; state.topic = '全部';
    render();
  });
  $('#empty-button').addEventListener('click', resetAndDiscover);
  window.addEventListener('storage', event => { if (event.key === STORAGE_KEY) { state.saved = readSaved(); render(); } });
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
