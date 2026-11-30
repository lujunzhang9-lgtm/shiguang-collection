(() => {
  'use strict';
  const DRAFTS_KEY = 'shiguang-weekly-drafts-v1';
  const PREVIEW_KEY = 'shiguang-weekly-preview-v1';
  const CURRENT_KEY = 'shiguang-weekly-current-v1';
  const $ = selector => document.querySelector(selector);
  const fieldNames = ['section', 'category', 'title', 'url', 'description', 'body', 'image', 'imagePage', 'videoUrl', 'author', 'source', 'tag'];
  let published = null;
  let drafts = {};
  let current = null;

  function makeId(prefix) {
    const suffix = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    return `${prefix}-${suffix}`;
  }
  function readDrafts() {
    try { const data = JSON.parse(localStorage.getItem(DRAFTS_KEY) || '{}'); return data && typeof data === 'object' && !Array.isArray(data) ? data : {}; }
    catch { return {}; }
  }
  function notice(message, isError = false) {
    const node = $('#form-message');
    node.textContent = message;
    node.hidden = !message;
    node.setAttribute('role', isError ? 'alert' : 'status');
  }
  function saveDraft() {
    if (!current) return;
    drafts[current.issue.id] = current;
    try {
      localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
      localStorage.setItem(CURRENT_KEY, current.issue.id);
      $('#draft-status').textContent = '草稿已保存在本机';
      return true;
    } catch { $('#draft-status').textContent = '草稿未能保存到本机'; return false; }
  }
  function refreshPicker() {
    const picker = $('#issue-picker');
    const ids = [];
    Object.keys(drafts).forEach(id => { if (id !== 'weekly-example' && !ids.includes(id)) ids.push(id); });
    published.issues.forEach(issue => { if (issue.id !== 'weekly-example' && !ids.includes(issue.id)) ids.push(issue.id); });
    picker.replaceChildren();
    ids.forEach(id => {
      const draft = drafts[id];
      const issue = draft ? draft.issue : published.issues.find(entry => entry.id === id);
      if (!issue) return;
      const option = document.createElement('option');
      option.value = id;
      option.textContent = `${issue.label || issue.title || '未命名周刊'}${draft ? '（本机草稿）' : ''}`;
      picker.appendChild(option);
    });
    if (current) picker.value = current.issue.id;
  }
  function makeDraftFromIssue(issue) {
    const byId = new Map(published.items.map(item => [item.id, item]));
    const entries = [];
    (Array.isArray(issue.sections) ? issue.sections : []).forEach(section => {
      (Array.isArray(section.itemIds) ? section.itemIds : []).forEach(id => {
        const item = byId.get(id);
        if (item) entries.push({ ...item, section: section.title || item.category || '其他', body: Array.isArray(item.body) ? item.body.join('\n\n') : (item.body || '') });
      });
    });
    return { issue: { id: issue.id, title: issue.title || '', label: issue.label || '', date: issue.date || '', description: issue.description || '', coverItemId: issue.coverItemId || '' }, entries };
  }
  function createDraft() {
    current = { issue: { id: makeId('issue'), title: '', label: '', date: '', description: '', coverItemId: '' }, entries: [] };
    addItem();
    fillForm();
    saveDraft();
    refreshPicker();
    notice('');
  }
  function addItem() {
    current.entries.push({ id: makeId('item'), section: '', category: '文章', title: '', url: '', description: '', body: '', image: '', imagePage: '', videoUrl: '', author: '', source: '', tag: '' });
  }
  function fillForm() {
    $('#issue-title').value = current.issue.title || '';
    $('#issue-label').value = current.issue.label || '';
    $('#issue-date').value = current.issue.date || '';
    $('#issue-description').value = current.issue.description || '';
    renderEntries();
    refreshCoverChoices();
  }
  function refreshCoverChoices() {
    const select = $('#issue-cover-choice');
    select.replaceChildren();
    const automatic = document.createElement('option');
    automatic.value = '';
    automatic.textContent = '自动使用本期第一张配图';
    select.appendChild(automatic);
    current.entries.forEach((entry, index) => {
      if (!entry.image) return;
      const option = document.createElement('option');
      option.value = entry.id;
      option.textContent = `${String(index + 1).padStart(2, '0')} ${entry.title || '未命名内容'}`;
      select.appendChild(option);
    });
    select.value = current.issue.coverItemId || '';
    if (select.selectedIndex < 0) select.value = '';
  }
  function renderEntries() {
    const list = $('#item-list');
    list.replaceChildren();
    current.entries.forEach((entry, index) => {
      const node = $('#item-template').content.firstElementChild.cloneNode(true);
      node.querySelector('.item-number').textContent = String(index + 1).padStart(2, '0');
      node.querySelector('.item-summary').textContent = entry.title || '新内容';
      node.open = index === current.entries.length - 1;
      const imageStatus = node.querySelector('.local-image-state');
      const imageInput = node.querySelector('[data-field="image"]');
      const updateImageStatus = () => {
        imageStatus.textContent = isLocalImage(entry.image)
          ? '已添加本机图片，可在当前浏览器预览。正式发布前需要换成公开的图片直链。'
          : '本机图片不会自动上传；正式发布前需要换成公开的图片直链。';
        imageInput.placeholder = isLocalImage(entry.image) ? '已添加本机图片；填写直链可替换' : 'Postimages 的图片直接链接';
      };
      node.querySelectorAll('[data-field]').forEach(input => {
        input.value = input.dataset.field === 'image' && isLocalImage(entry.image) ? '' : (entry[input.dataset.field] || (input.dataset.field === 'category' ? '文章' : ''));
        input.addEventListener('input', () => {
          entry[input.dataset.field] = input.value;
          if (input.dataset.field === 'image') { delete entry.imageWidth; delete entry.imageHeight; }
          if (input.dataset.field === 'title') node.querySelector('.item-summary').textContent = input.value || '新内容';
          if (input.dataset.field === 'image') updateImageStatus();
          if (['title', 'image'].includes(input.dataset.field)) refreshCoverChoices();
          saveDraft();
          notice('');
        });
      });
      updateImageStatus();
      node.querySelector('.local-image').addEventListener('change', event => {
        const file = event.target.files?.[0];
        if (!file) return;
        if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 1.5 * 1024 * 1024) {
          imageStatus.textContent = '请选择不超过 1.5 MB 的 PNG、JPG、WebP 或 GIF 图片。';
          event.target.value = '';
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          if (!current.entries.includes(entry) || typeof reader.result !== 'string' || !isLocalImage(reader.result)) return;
          const previousImage = entry.image;
          const previousWidth = entry.imageWidth;
          const previousHeight = entry.imageHeight;
          entry.image = reader.result;
          delete entry.imageWidth;
          delete entry.imageHeight;
          if (!saveDraft()) {
            entry.image = previousImage;
            entry.imageWidth = previousWidth;
            entry.imageHeight = previousHeight;
            saveDraft();
            imageStatus.textContent = '浏览器空间不足，图片未保存。请缩小图片或使用图片直链。';
          } else {
            imageInput.value = '';
            updateImageStatus();
            refreshCoverChoices();
          }
        };
        reader.onerror = () => { imageStatus.textContent = '无法读取图片，请重试。'; };
        reader.readAsDataURL(file);
        event.target.value = '';
      });
      node.querySelector('.remove-item').addEventListener('click', () => {
        current.entries.splice(index, 1);
        renderEntries();
        refreshCoverChoices();
        saveDraft();
        notice('');
      });
      list.appendChild(node);
    });
  }
  function safeHttp(raw, httpsOnly = false) {
    try { const parsed = new URL(raw); return (httpsOnly ? parsed.protocol === 'https:' : ['http:', 'https:'].includes(parsed.protocol)) ? parsed : null; }
    catch { return null; }
  }
  function isLocalImage(raw) {
    return typeof raw === 'string' && /^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/]+=*$/i.test(raw);
  }
  function sensitiveParam(url, allowPublishedShare = false) {
    const sensitive = /^(?:.*(?:token|password|secret|api[_-]?key|session|credential|auth).*$|(?:encrypt_)?(?:did|uid|user_id|device_id)|buvid|mid|unique_k|up_id|email|mobile|report_params|timestamp|share_.*|utm_.*|spm.*|fbclid|gclid|igsh.*)$/i;
    for (const key of url.searchParams.keys()) {
      if (allowPublishedShare && key === 'xsec_token') continue;
      if (sensitive.test(key)) return key;
    }
    return null;
  }
  function validate(entries = current.entries, preview = false) {
    if (!current.issue.title.trim()) return '请先填写周刊标题。';
    if (!entries.length) return '请至少添加一条有标题和原链接的内容。';
    for (const [index, entry] of entries.entries()) {
      const number = index + 1;
      if (!entry.title.trim()) return `请填写第 ${number} 条内容的标题。`;
      const url = safeHttp(entry.url.trim());
      if (!url) return `请为第 ${number} 条内容填写完整的作品原链接。`;
      for (const [name, httpsOnly] of [['url', false], ['image', true], ['imagePage', false], ['videoUrl', true]]) {
        const value = (entry[name] || '').trim();
        if (!value) continue;
        if (name === 'image' && isLocalImage(value)) {
          if (preview) continue;
          return `第 ${number} 条的图片只保存在本机。请先上传图片并填写公开的图片直链，再发布。`;
        }
        if (name === 'image' && /^assets\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:jpe?g|png|webp|gif)$/i.test(value)) continue;
        const parsed = safeHttp(value, httpsOnly);
        if (!parsed) return `第 ${number} 条内容的链接格式有误，请检查。`;
        // Existing Xiaohongshu share links were explicitly approved for publication.
        const approvedShare = name === 'url' && parsed.hostname === 'www.xiaohongshu.com' &&
          published.items.some(item => item.id === entry.id && item.url === parsed.href);
        const param = sensitiveParam(parsed, approvedShare);
        if (param) return `第 ${number} 条内容的链接包含可能涉及隐私或密钥的参数“${param}”，请移除或换一个公开链接。`;
      }
    }
    return '';
  }
  function buildData(entries = current.entries) {
    const copy = JSON.parse(JSON.stringify(published));
    const otherIssues = copy.issues.filter(issue => issue.id !== current.issue.id);
    const otherIds = new Set(otherIssues.flatMap(issue => (issue.sections || []).flatMap(section => section.itemIds || [])));
    const oldIssue = copy.issues.find(issue => issue.id === current.issue.id);
    const oldIds = new Set(oldIssue ? (oldIssue.sections || []).flatMap(section => section.itemIds || []) : []);
    copy.items = copy.items.filter(item => !oldIds.has(item.id) || otherIds.has(item.id));
    const sections = [];
    const items = entries.map(entry => {
      const sectionName = entry.section.trim() || entry.category || '其他';
      let section = sections.find(value => value.title === sectionName);
      if (!section) { section = { title: sectionName, itemIds: [] }; sections.push(section); }
      section.itemIds.push(entry.id);
      const item = { id: entry.id, category: entry.category, title: entry.title.trim(), url: entry.url.trim() };
      ['description', 'body', 'image', 'imagePage', 'videoUrl', 'author', 'source', 'tag'].forEach(key => { if ((entry[key] || '').trim()) item[key] = entry[key].trim(); });
      if (Number.isInteger(entry.imageWidth) && entry.imageWidth > 0 && Number.isInteger(entry.imageHeight) && entry.imageHeight > 0) {
        item.imageWidth = entry.imageWidth;
        item.imageHeight = entry.imageHeight;
      }
      return item;
    });
    const issue = { id: current.issue.id, title: current.issue.title.trim(), label: current.issue.label.trim() || current.issue.title.trim(), description: current.issue.description.trim(), sections };
    if (current.issue.date) issue.date = current.issue.date;
    if (current.issue.coverItemId && entries.some(entry => entry.id === current.issue.coverItemId && entry.image)) issue.coverItemId = current.issue.coverItemId;
    const oldIndex = copy.issues.findIndex(entry => entry.id === issue.id);
    if (oldIndex >= 0) copy.issues.splice(oldIndex, 1, issue); else copy.issues.unshift(issue);
    const replacements = new Set(items.map(item => item.id));
    copy.items = copy.items.filter(item => !replacements.has(item.id)).concat(items);
    return copy;
  }
  function readyData(preview = false) {
    const entries = preview ? current.entries.filter(entry => entry.title.trim() && safeHttp(entry.url.trim())) : current.entries;
    const omitted = current.entries.length - entries.length;
    const error = validate(entries, preview);
    if (error) { notice(error, true); return null; }
    return { data: buildData(entries), omitted };
  }
  ['title', 'label', 'date', 'description'].forEach(key => {
    $(`#issue-${key}`).addEventListener('input', event => {
      if (!current) return;
      current.issue[key] = event.target.value;
      saveDraft();
      if (key === 'title' || key === 'label') refreshPicker();
      notice('');
    });
  });
  $('#issue-cover-choice').addEventListener('change', event => {
    if (!current) return;
    current.issue.coverItemId = event.target.value;
    saveDraft();
    notice('');
  });
  $('#issue-picker').addEventListener('change', event => {
    const id = event.target.value;
    const issue = published.issues.find(entry => entry.id === id);
    current = drafts[id] || (issue ? makeDraftFromIssue(issue) : current);
    fillForm(); saveDraft(); refreshPicker(); notice('');
  });
  $('#new-issue').addEventListener('click', createDraft);
  $('#add-item').addEventListener('click', () => { addItem(); renderEntries(); saveDraft(); });
  $('#draft-import').addEventListener('change', async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 3 * 1024 * 1024) throw new Error('草稿文件过大');
      const imported = JSON.parse(await file.text());
      if (!imported || !imported.issue || typeof imported.issue !== 'object' || !Array.isArray(imported.entries)) throw new Error('草稿格式不正确');
      const id = typeof imported.issue.id === 'string' && imported.issue.id !== 'weekly-example' ? imported.issue.id : makeId('issue');
      const issue = { id, title: '', label: '', date: '', description: '', coverItemId: '' };
      Object.keys(issue).filter(key => key !== 'id').forEach(key => { if (typeof imported.issue[key] === 'string') issue[key] = imported.issue[key]; });
      const entries = imported.entries.map(entry => {
        const clean = { id: typeof entry.id === 'string' ? entry.id : makeId('item') };
        fieldNames.forEach(key => { clean[key] = typeof entry[key] === 'string' ? entry[key] : ''; });
        if (Number.isInteger(entry.imageWidth) && entry.imageWidth > 0 && Number.isInteger(entry.imageHeight) && entry.imageHeight > 0) {
          clean.imageWidth = entry.imageWidth;
          clean.imageHeight = entry.imageHeight;
        }
        if (!['摄影', '文章', '视频', '其他'].includes(clean.category)) clean.category = '其他';
        return clean;
      });
      current = { issue, entries };
      fillForm(); saveDraft(); refreshPicker();
      notice('草稿已导入本机，请逐条检查栏目、链接和内容后再预览。');
    } catch { notice('无法导入此草稿，请检查文件格式。', true); }
    event.target.value = '';
  });
  $('#preview-issue').addEventListener('click', () => {
    const result = readyData(true);
    if (!result) return;
    try {
      const preview = JSON.parse(JSON.stringify(result.data));
      preview.items.forEach(item => {
        if (isLocalImage(item.image)) item.image = `draft-image:${item.id}`;
      });
      localStorage.setItem(PREVIEW_KEY, JSON.stringify({ version: 2, issueId: current.issue.id, data: preview }));
      const target = `index.html?preview=local#weekly/${encodeURIComponent(current.issue.id)}`;
      window.open(target, '_blank', 'noopener');
      notice(result.omitted ? `已打开本机预览。另有 ${result.omitted} 条内容缺少标题或原链接，暂未展示；发布前请补全。` : '已在新页面打开本机预览；预览还没有发布。');
    } catch { notice('无法保存预览，请检查浏览器是否允许保存网站数据。', true); }
  });
  $('#download-issue').addEventListener('click', async () => {
    const result = readyData();
    if (!result) return;
    try {
      const response = await fetch('weekly-data.json', { cache: 'no-store' });
      if (!response.ok) throw new Error('无法读取线上数据');
      const latest = await response.json();
      if (JSON.stringify(latest) !== JSON.stringify(published)) {
        notice('网站上的周刊已经更新。请先刷新编辑页，再重新下载；本机草稿会保留。', true);
        return;
      }
    } catch {
      notice('暂时无法核对网站上的周刊。为避免覆盖内容，请稍后再试。', true);
      return;
    }
    const blob = new Blob([JSON.stringify(result.data, null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = 'weekly-data.json';
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    notice('发布文件已生成。请在下方打开 GitHub，上传该文件并提交更改。');
  });
  const suffix = '.github.io';
  const repoName = location.pathname.split('/').filter(Boolean)[0];
  if (location.hostname.endsWith(suffix) && repoName) {
    const owner = location.hostname.slice(0, -suffix.length);
    $('#github-upload').href = `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/upload/main`;
  }
  fetch('weekly-data.json', { cache: 'no-store' }).then(response => {
    if (!response.ok) throw new Error('无法读取网站上的周刊数据');
    return response.json();
  }).then(data => {
    if (!data || !Array.isArray(data.issues) || !Array.isArray(data.items)) throw new Error('周刊数据格式不正确');
    published = data;
    drafts = readDrafts();
    let remembered = '';
    try { remembered = localStorage.getItem(CURRENT_KEY) || ''; } catch { /* Use the first available draft. */ }
    const firstId = (remembered && (drafts[remembered] || data.issues.some(issue => issue.id === remembered)) ? remembered : '') || Object.keys(drafts).find(id => id !== 'weekly-example') || data.issues.find(issue => issue.id !== 'weekly-example')?.id;
    if (firstId) {
      const issue = data.issues.find(entry => entry.id === firstId);
      current = drafts[firstId] || makeDraftFromIssue(issue);
      fillForm(); saveDraft(); refreshPicker();
    } else createDraft();
  }).catch(() => {
    const error = $('#load-error');
    error.textContent = '暂时无法读取网站已有的周刊。为避免覆盖内容，请刷新后再试。';
    error.hidden = false;
    $('#issue-form').querySelectorAll('input, textarea, select, button').forEach(node => node.disabled = true);
    $('#new-issue').disabled = true;
  });
})();
