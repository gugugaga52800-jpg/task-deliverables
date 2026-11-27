import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
  applyHostFonts,
} from '@modelcontextprotocol/ext-apps';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgIcon(name, size = 14) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const paths = {
    package: [
      'M16.5 9.4 7.55 4.24',
      'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z',
      'M3.29 7 12 12l8.71-5',
      'M12 22V12',
    ],
    folder: [
      'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z',
      'M12 11v6',
      'M9 14h6',
    ],
    folderOpen: [
      'm6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2',
    ],
    external: [
      'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
      'M15 3h6v6',
      'M10 14 21 3',
    ],
    play: [
      'm6 4 14 8-14 8V4z',
    ],
    check: [
      'M20 6 9 17l-5-5',
    ],
    alert: [
      'M12 9v4',
      'M12 17h.01',
      'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z',
    ],
    executable: [
      'm8 9 3 3-3 3',
      'M13 15h3',
      'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
    ],
    document: [
      'M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z',
      'M14 2v6h6',
      'M8 13h8',
      'M8 17h6',
    ],
    spreadsheet: [
      'M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z',
      'M14 2v6h6',
      'M8 12h8',
      'M8 16h8',
      'M12 10v8',
    ],
    presentation: [
      'M2 3h20',
      'M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3',
      'm7 21 5-5 5 5',
    ],
    archive: [
      'M21 8v13H3V8',
      'M1 3h22v5H1z',
      'M10 12h4',
    ],
    media: [
      'M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z',
      'm21 15-5-5L5 21',
    ],
  };

  for (const d of (paths[name] || paths.document)) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  }
  return svg;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function normalizeDraftInput(args) {
  if (!args || !Array.isArray(args.files)) return null;
  const files = args.files
    .map((raw) => {
      const p = typeof raw === 'string' ? raw : raw?.path;
      if (!p || typeof p !== 'string') return null;
      const parts = p.split(/[\\/]+/);
      const fileName = parts[parts.length - 1] || p;
      const folderPath = p.slice(0, Math.max(0, p.length - fileName.length - 1)) || p;
      const dot = fileName.lastIndexOf('.');
      const ext = dot >= 0 ? fileName.slice(dot).toLowerCase() : '';
      return {
        path: p,
        name: (typeof raw === 'object' && raw?.label) || fileName,
        fileName,
        folderPath,
        badge: ext ? ext.slice(1).toUpperCase().slice(0, 5) : 'FILE',
        category: (typeof raw === 'object' && raw?.category) || 'document',
        typeLabel: '正在读取属性...',
        actionLabel: '打开文件',
        description: (typeof raw === 'object' && raw?.description) || '',
        exists: true,
        sizeText: '',
      };
    })
    .filter(Boolean);

  if (!files.length) return null;
  return {
    title: args.title || '本次生成的可查看文件',
    summary: args.summary || '',
    files,
  };
}

const root = document.getElementById('app-root');
let currentState = null;
let connected = false;
let toastTimer = null;
let hasReceivedResult = false;

const app = new App(
  { name: 'TaskDeliverablesCard', version: '1.0.0' },
  {},
  { autoResize: true }
);

function syncHostContext(ctx) {
  if (!ctx) return;
  if (ctx.theme) {
    applyDocumentTheme(ctx.theme);
  }
  if (ctx.styles?.variables) {
    applyHostStyleVariables(ctx.styles.variables);
  }
  if (ctx.styles?.css?.fonts) {
    applyHostFonts(ctx.styles.css.fonts);
  }
}

function showToast(message, isError = false) {
  const toastEl = document.getElementById('td-status-toast');
  if (!toastEl) return;
  if (toastTimer) clearTimeout(toastTimer);
  toastEl.textContent = message;
  toastEl.className = `status-toast ${isError ? 'is-err' : 'is-ok'}`;
  toastEl.hidden = false;
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2600);
}

async function handleOpenFile(file, btnNode) {
  if (!connected || !file?.path) return;
  if (btnNode) btnNode.disabled = true;
  try {
    const res = await app.callServerTool({
      name: 'open_deliverable',
      arguments: { path: file.path },
    });
    if (res?.isError) {
      const msg = res.structuredContent?.error || '无法打开该文件';
      showToast(msg, true);
    } else {
      showToast(`已打开：${file.fileName}`, false);
    }
  } catch (err) {
    showToast(`调用失败：${err?.message || '连接已断开'}`, true);
  } finally {
    if (btnNode) btnNode.disabled = false;
  }
}

async function handleRevealFolder(file, btnNode) {
  if (!connected || !file?.path || !btnNode) return;
  btnNode.disabled = true;
  const labelSpan = btnNode.querySelector('.btn-folder-label');
  const iconHolder = btnNode.querySelector('.btn-folder-icon');
  const originalText = '打开所在文件夹';
  if (labelSpan) labelSpan.textContent = '正在定位...';

  try {
    const res = await app.callServerTool({
      name: 'reveal_in_folder',
      arguments: { path: file.path },
    });
    if (res?.isError) {
      btnNode.classList.remove('is-done');
      btnNode.classList.add('is-error');
      if (iconHolder) iconHolder.replaceChildren(svgIcon('alert', 13));
      if (labelSpan) labelSpan.textContent = '路径不存在';
      showToast(res.structuredContent?.error || '所在文件夹不存在', true);
    } else {
      btnNode.classList.remove('is-error');
      btnNode.classList.add('is-done');
      if (iconHolder) iconHolder.replaceChildren(svgIcon('check', 13));
      if (labelSpan) labelSpan.textContent = '已打开文件夹';
      showToast(`已定位目录：${file.folderPath}`, false);
    }
  } catch (err) {
    btnNode.classList.add('is-error');
    if (labelSpan) labelSpan.textContent = '打开失败';
    showToast(`操作失败：${err?.message || '未知错误'}`, true);
  } finally {
    setTimeout(() => {
      btnNode.disabled = false;
      btnNode.classList.remove('is-done', 'is-error');
      if (iconHolder) iconHolder.replaceChildren(svgIcon('folderOpen', 13));
      if (labelSpan) labelSpan.textContent = originalText;
    }, 1800);
  }
}

function categoryGlyphName(cat) {
  if (cat === 'executable') return 'executable';
  if (cat === 'spreadsheet') return 'spreadsheet';
  if (cat === 'presentation') return 'presentation';
  if (cat === 'archive') return 'archive';
  if (cat === 'media') return 'media';
  if (cat === 'folder') return 'folder';
  return 'document';
}

function renderCard(state) {
  currentState = state;
  if (!root) return;

  if (!state || !Array.isArray(state.files) || state.files.length === 0) {
    const skeleton = el('div', 'card');
    const loading = el('div', 'loading-skeleton', '正在汇总本次任务生成的可查看文件...');
    skeleton.appendChild(loading);
    root.replaceChildren(skeleton);
    return;
  }

  const card = el('div', 'card');

  // Header
  const header = el('div', 'card-header');
  const headerLeft = el('div', 'header-left');
  const headerIcon = el('span', 'header-icon');
  headerIcon.appendChild(svgIcon('package', 14));
  const titleEl = el('span', 'header-title', state.title || '本次生成的可查看文件');
  const countEl = el('span', 'count-pill', `${state.files.length} 个文件`);
  headerLeft.append(headerIcon, titleEl, countEl);

  const headerRight = el('div', 'header-right');
  const toastEl = el('span', 'status-toast');
  toastEl.id = 'td-status-toast';
  toastEl.hidden = true;
  headerRight.appendChild(toastEl);
  header.append(headerLeft, headerRight);
  card.appendChild(header);

  if (state.summary) {
    card.appendChild(el('div', 'card-summary', state.summary));
  }

  // File rows
  const list = el('div', 'file-list');
  for (const file of state.files) {
    const row = el('div', `file-row${file.exists === false ? ' is-missing' : ''}`);

    // Left + Center clickable file trigger
    const mainBtn = el('button', 'file-main');
    mainBtn.type = 'button';
    mainBtn.title = file.exists === false
      ? `文件未找到：${file.path}`
      : `点击直接${file.actionLabel || '打开文件'}：${file.path}`;
    mainBtn.addEventListener('click', () => handleOpenFile(file, mainBtn));

    const badgeBox = el('div', `file-badge-box cat-${file.category || 'other'}`);
    badgeBox.appendChild(svgIcon(categoryGlyphName(file.category), 14));
    badgeBox.appendChild(el('span', '', file.badge || 'FILE'));

    const info = el('div', 'file-info');
    const nameLine = el('div', 'file-name-line');
    nameLine.appendChild(el('span', 'file-name', file.name || file.fileName));

    const metaParts = [];
    if (file.typeLabel) metaParts.push(file.typeLabel);
    if (file.exists === false) {
      const missingTag = el('span', 'file-meta-tag missing', '文件不存在或已移动');
      nameLine.appendChild(missingTag);
    } else if (file.sizeText) {
      metaParts.push(file.sizeText);
      nameLine.appendChild(el('span', 'file-meta-tag', metaParts.join(' · ')));
    } else if (metaParts.length) {
      nameLine.appendChild(el('span', 'file-meta-tag', metaParts.join(' · ')));
    }

    const subLine = el('div', 'file-sub-line');
    if (file.description) {
      subLine.appendChild(el('span', 'file-desc', `${file.description} ·`));
    }
    const pathSpan = el('span', 'file-path', file.folderPath || file.path);
    pathSpan.title = `完整路径：${file.path}`;
    subLine.appendChild(pathSpan);

    info.append(nameLine, subLine);
    mainBtn.append(badgeBox, info);

    // Right-end actions: quick open + required tail "打开所在文件夹" button
    const actions = el('div', 'file-actions');

    const openBtn = el('button', 'btn btn-open');
    openBtn.type = 'button';
    openBtn.title = `${file.actionLabel || '打开文件'} (${file.fileName})`;
    openBtn.appendChild(svgIcon(file.category === 'executable' ? 'play' : 'external', 12));
    openBtn.appendChild(el('span', 'btn-open-label', file.category === 'executable' ? '运行' : '打开'));
    openBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      handleOpenFile(file, openBtn);
    });

    const folderBtn = el('button', 'btn btn-folder');
    folderBtn.type = 'button';
    folderBtn.title = `在系统文件资源管理器中打开所在文件夹并定位文件：\n${file.folderPath}`;
    const folderIconWrap = el('span', 'btn-folder-icon');
    folderIconWrap.style.display = 'inline-flex';
    folderIconWrap.appendChild(svgIcon('folderOpen', 13));
    const folderLabel = el('span', 'btn-folder-label', '打开所在文件夹');
    folderBtn.append(folderIconWrap, folderLabel);
    folderBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      handleRevealFolder(file, folderBtn);
    });

    actions.append(openBtn, folderBtn);
    row.append(mainBtn, actions);
    list.appendChild(row);
  }

  card.appendChild(list);
  root.replaceChildren(card);
}

// Register all event listeners BEFORE app.connect() per MCP Apps spec
app.addEventListener('toolinputpartial', (params) => {
  if (hasReceivedResult) return;
  const draft = normalizeDraftInput(params?.arguments);
  if (draft) renderCard(draft);
});

app.addEventListener('toolinput', (params) => {
  if (hasReceivedResult) return;
  const draft = normalizeDraftInput(params?.arguments);
  if (draft) renderCard(draft);
});

app.addEventListener('toolresult', async (result) => {
  hasReceivedResult = true;
  const sc = result?.structuredContent;
  if (sc && Array.isArray(sc.files)) {
    renderCard(sc);
    // If reopening an older historical turn (> 10s old), silently refresh live disk existence/sizes
    const genTime = sc.generatedAt ? Date.parse(sc.generatedAt) : Date.now();
    if (connected && Number.isFinite(genTime) && Date.now() - genTime > 10000) {
      try {
        const fresh = await app.callServerTool({
          name: 'refresh_file_status',
          arguments: { paths: sc.files.map((f) => f.path) },
        });
        if (!fresh?.isError && Array.isArray(fresh?.structuredContent?.files)) {
          const byPath = new Map(fresh.structuredContent.files.map((f) => [f.path, f]));
          renderCard({
            ...sc,
            files: sc.files.map((old) => ({
              ...old,
              ...(byPath.get(old.path) || {}),
              name: old.name,
              description: old.description,
            })),
          });
        }
      } catch {
        // Keep stored snapshot if server refresh unavailable
      }
    }
  }
});

app.addEventListener('hostcontextchanged', (ctx) => {
  syncHostContext(ctx);
});

renderCard(null);

app
  .connect()
  .then(() => {
    connected = true;
    const ctx = app.getHostContext();
    syncHostContext(ctx);
  })
  .catch((err) => {
    console.error('[TaskDeliverablesCard] Connect error:', err);
  });
