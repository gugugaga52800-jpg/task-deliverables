import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/**
 * Deliverable extension catalog with display metadata.
 */
export const EXTENSION_CATALOG = {
  // Executables & Installers
  '.exe': { category: 'executable', badge: 'EXE', typeLabel: '可执行程序', actionLabel: '启动程序', highConfidence: true },
  '.msi': { category: 'executable', badge: 'MSI', typeLabel: '安装程序包', actionLabel: '运行安装包', highConfidence: true },
  '.msix': { category: 'executable', badge: 'MSIX', typeLabel: 'Windows 应用包', actionLabel: '打开应用包', highConfidence: true },
  '.bat': { category: 'executable', badge: 'BAT', typeLabel: '批处理启动脚本', actionLabel: '运行脚本', highConfidence: false },
  '.cmd': { category: 'executable', badge: 'CMD', typeLabel: '命令启动脚本', actionLabel: '运行脚本', highConfidence: false },
  '.dmg': { category: 'executable', badge: 'DMG', typeLabel: 'macOS 磁盘映像', actionLabel: '打开映像', highConfidence: true },
  '.pkg': { category: 'executable', badge: 'PKG', typeLabel: 'macOS 安装包', actionLabel: '打开安装包', highConfidence: true },
  '.apk': { category: 'executable', badge: 'APK', typeLabel: 'Android 安装包', actionLabel: '查看安装包', highConfidence: true },
  '.appimage': { category: 'executable', badge: 'APP', typeLabel: 'Linux 可执行包', actionLabel: '运行程序', highConfidence: true },
  '.jar': { category: 'executable', badge: 'JAR', typeLabel: 'Java 可执行包', actionLabel: '打开文件', highConfidence: false },

  // Documents & Reports
  '.docx': { category: 'document', badge: 'DOCX', typeLabel: 'Word 文档', actionLabel: '打开文档', highConfidence: true },
  '.doc': { category: 'document', badge: 'DOC', typeLabel: 'Word 文档', actionLabel: '打开文档', highConfidence: true },
  '.pdf': { category: 'document', badge: 'PDF', typeLabel: 'PDF 文档', actionLabel: '查看 PDF', highConfidence: true },
  '.rtf': { category: 'document', badge: 'RTF', typeLabel: '富文本文档', actionLabel: '打开文档', highConfidence: true },
  '.odt': { category: 'document', badge: 'ODT', typeLabel: '开放文档', actionLabel: '打开文档', highConfidence: true },
  '.wps': { category: 'document', badge: 'WPS', typeLabel: 'WPS 文字文档', actionLabel: '打开文档', highConfidence: true },
  '.epub': { category: 'document', badge: 'EPUB', typeLabel: '电子书文档', actionLabel: '打开电子书', highConfidence: true },

  // Spreadsheets & Data
  '.xlsx': { category: 'spreadsheet', badge: 'XLSX', typeLabel: 'Excel 表格', actionLabel: '打开表格', highConfidence: true },
  '.xls': { category: 'spreadsheet', badge: 'XLS', typeLabel: 'Excel 表格', actionLabel: '打开表格', highConfidence: true },
  '.xlsm': { category: 'spreadsheet', badge: 'XLSM', typeLabel: 'Excel 宏表格', actionLabel: '打开表格', highConfidence: true },
  '.ods': { category: 'spreadsheet', badge: 'ODS', typeLabel: '电子表格', actionLabel: '打开表格', highConfidence: true },
  '.csv': { category: 'spreadsheet', badge: 'CSV', typeLabel: 'CSV 数据表', actionLabel: '打开数据表', highConfidence: false },

  // Presentations
  '.pptx': { category: 'presentation', badge: 'PPTX', typeLabel: 'PPT 演示文稿', actionLabel: '打开演示文稿', highConfidence: true },
  '.ppt': { category: 'presentation', badge: 'PPT', typeLabel: 'PPT 演示文稿', actionLabel: '打开演示文稿', highConfidence: true },
  '.odp': { category: 'presentation', badge: 'ODP', typeLabel: '演示文稿', actionLabel: '打开演示文稿', highConfidence: true },
  '.key': { category: 'presentation', badge: 'KEY', typeLabel: 'Keynote 演示', actionLabel: '打开演示文稿', highConfidence: true },

  // Archives & Bundles
  '.zip': { category: 'archive', badge: 'ZIP', typeLabel: 'ZIP 压缩包', actionLabel: '打开压缩包', highConfidence: true },
  '.7z': { category: 'archive', badge: '7Z', typeLabel: '7-Zip 压缩包', actionLabel: '打开压缩包', highConfidence: true },
  '.rar': { category: 'archive', badge: 'RAR', typeLabel: 'RAR 压缩包', actionLabel: '打开压缩包', highConfidence: true },
  '.tgz': { category: 'archive', badge: 'TGZ', typeLabel: '归档压缩包', actionLabel: '打开压缩包', highConfidence: true },

  // Standalone Web & Visual Media
  '.html': { category: 'webpage', badge: 'HTML', typeLabel: '独立网页文件', actionLabel: '浏览器打开', highConfidence: false },
  '.htm': { category: 'webpage', badge: 'HTM', typeLabel: '独立网页文件', actionLabel: '浏览器打开', highConfidence: false },
  '.png': { category: 'media', badge: 'PNG', typeLabel: 'PNG 图像', actionLabel: '查看图片', highConfidence: false },
  '.jpg': { category: 'media', badge: 'JPG', typeLabel: 'JPEG 图像', actionLabel: '查看图片', highConfidence: false },
  '.jpeg': { category: 'media', badge: 'JPEG', typeLabel: 'JPEG 图像', actionLabel: '查看图片', highConfidence: false },
  '.webp': { category: 'media', badge: 'WEBP', typeLabel: 'WebP 图像', actionLabel: '查看图片', highConfidence: false },
  '.svg': { category: 'media', badge: 'SVG', typeLabel: 'SVG 矢量图', actionLabel: '查看矢量图', highConfidence: false },
  '.gif': { category: 'media', badge: 'GIF', typeLabel: 'GIF 动图', actionLabel: '查看动图', highConfidence: false },
  '.mp4': { category: 'media', badge: 'MP4', typeLabel: 'MP4 视频', actionLabel: '播放视频', highConfidence: true },
  '.webm': { category: 'media', badge: 'WEBM', typeLabel: 'WebM 视频', actionLabel: '播放视频', highConfidence: true },
  '.mp3': { category: 'media', badge: 'MP3', typeLabel: 'MP3 音频', actionLabel: '播放音频', highConfidence: true },
  '.wav': { category: 'media', badge: 'WAV', typeLabel: 'WAV 音频', actionLabel: '播放音频', highConfidence: false },
};

const IGNORED_DIR_NAMES = new Set([
  'node_modules',
  '.git',
  '.hg',
  '.svn',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  '.venv',
  'venv',
  'env',
  '.tox',
  '.next',
  '.nuxt',
  '.System_Generated',
  '.system_generated',
  'browser_sandbox',
  'obj',
  'CMakeFiles',
  '.gradle',
  '.idea',
  '.vscode',
]);

/**
 * Normalize an input path or file:// URI into a clean OS path.
 */
export function normalizeInputPath(rawPath, baseCwd) {
  if (!rawPath || typeof rawPath !== 'string') return '';
  let cleaned = rawPath.trim();
  if (!cleaned) return '';

  // Strip surrounding quotes if accidentally passed
  if ((cleaned.startsWith('"') && cleaned.endsWith('"')) || (cleaned.startsWith("'") && cleaned.endsWith("'"))) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  if (cleaned.startsWith('file://')) {
    try {
      cleaned = fileURLToPath(cleaned);
    } catch {
      cleaned = decodeURIComponent(cleaned.replace(/^file:\/\/\/?/, ''));
      if (process.platform === 'win32' && /^\/[a-zA-Z]:/.test(cleaned)) {
        cleaned = cleaned.slice(1);
      }
    }
  }

  if (cleaned.startsWith('~')) {
    cleaned = path.join(os.homedir(), cleaned.slice(1));
  }

  if (!path.isAbsolute(cleaned) && baseCwd) {
    cleaned = path.resolve(baseCwd, cleaned);
  } else {
    cleaned = path.normalize(cleaned);
  }
  return cleaned;
}

/**
 * Convert an OS path to a valid file:/// URI for Antigravity links/panes.
 */
export function toFileUri(osPath) {
  const normalized = path.resolve(osPath).replace(/\\/g, '/');
  if (/^[a-zA-Z]:\//.test(normalized)) {
    return `file:///${encodeURI(normalized)}`;
  }
  return `file://${encodeURI(normalized.startsWith('/') ? normalized : '/' + normalized)}`;
}

/**
 * Format byte count in human-readable units.
 */
export function formatBytes(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx++;
  }
  return `${value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[unitIdx]}`;
}

/**
 * Check if a path sits inside internal transient/brain/build-cache directories
 * that should be excluded from automatic deliverable detection.
 */
export function isInternalOrIgnoredPath(filePath) {
  if (!filePath) return true;
  const norm = filePath.replace(/\\/g, '/').toLowerCase();

  // Office temporary lock files (~$report.docx)
  const base = path.basename(filePath);
  if (base.startsWith('~$') || base.startsWith('.~') || base.endsWith('.tmp') || base.endsWith('.part')) {
    return true;
  }

  // Antigravity internal brain directory (artifacts, transcripts, browser_sandbox)
  if (norm.includes('/.gemini/antigravity/brain/')) {
    return true;
  }
  // Plugin's own directory / config internal files
  if (norm.includes('/.gemini/config/plugins/') || norm.includes('/.gemini/antigravity/builtin/')) {
    return true;
  }
  // PyInstaller intermediate build folder (keep dist/, skip build/)
  if (/\/build\/[^/]+\/.*\.(exe|manifest|pkg|pyz)$/i.test(norm)) {
    return true;
  }

  const segments = filePath.split(/[\\/]+/);
  for (const seg of segments) {
    if (IGNORED_DIR_NAMES.has(seg)) return true;
  }
  return false;
}

/**
 * Inspect a file path and build rich structured metadata for the Deliverable Card.
 */
export function inspectDeliverableFile(input, baseCwd) {
  const raw = typeof input === 'string' ? { path: input } : (input || {});
  const resolvedPath = normalizeInputPath(raw.path, baseCwd);
  if (!resolvedPath) return null;

  const name = raw.label?.trim() || path.basename(resolvedPath);
  const fileName = path.basename(resolvedPath);
  const folderPath = path.dirname(resolvedPath);
  const lowerName = fileName.toLowerCase();
  const ext = lowerName.endsWith('.tar.gz') ? '.tgz' : path.extname(lowerName);
  const catalogEntry = EXTENSION_CATALOG[ext] || {
    category: 'other',
    badge: (ext.replace(/^\./, '').toUpperCase().slice(0, 5) || 'FILE'),
    typeLabel: '生成文件',
    actionLabel: '打开文件',
    highConfidence: false,
  };

  let exists = false;
  let isDirectory = false;
  let sizeBytes = null;
  let mtimeMs = null;

  try {
    const stat = fs.statSync(resolvedPath);
    exists = true;
    isDirectory = stat.isDirectory();
    if (!isDirectory) {
      sizeBytes = stat.size;
    }
    mtimeMs = stat.mtimeMs;
  } catch {
    exists = false;
  }

  return {
    path: resolvedPath,
    fileUri: toFileUri(resolvedPath),
    name,
    fileName,
    folderPath,
    folderName: path.basename(folderPath) || folderPath,
    ext,
    badge: isDirectory ? 'DIR' : catalogEntry.badge,
    category: raw.category || (isDirectory ? 'folder' : catalogEntry.category),
    typeLabel: isDirectory ? '文件夹' : catalogEntry.typeLabel,
    actionLabel: isDirectory ? '打开文件夹' : catalogEntry.actionLabel,
    description: raw.description?.trim() || '',
    exists,
    isDirectory,
    sizeBytes,
    sizeText: sizeBytes !== null ? formatBytes(sizeBytes) : (isDirectory ? '目录' : '未找到'),
    mtimeMs,
  };
}

/**
 * Deduplicate deliverable items by canonical case-normalized path on Windows.
 */
export function dedupeDeliverables(items) {
  const seen = new Map();
  for (const item of items) {
    if (!item || !item.path) continue;
    const key = process.platform === 'win32'
      ? path.resolve(item.path).toLowerCase()
      : path.resolve(item.path);
    const prev = seen.get(key);
    if (!prev) {
      seen.set(key, item);
    } else {
      seen.set(key, {
        ...prev,
        ...item,
        description: item.description || prev.description,
        name: item.name || prev.name,
      });
    }
  }
  return Array.from(seen.values());
}

/**
 * Reveal a file in the OS file manager and highlight/select the target file.
 */
export function revealInFileManager(rawPath, { dryRun = false } = {}) {
  const resolvedPath = normalizeInputPath(rawPath);
  if (!resolvedPath) {
    return { ok: false, error: '文件路径为空。' };
  }

  let targetExists = false;
  let isDirectory = false;
  try {
    const st = fs.statSync(resolvedPath);
    targetExists = true;
    isDirectory = st.isDirectory();
  } catch {
    targetExists = false;
  }

  const folderPath = isDirectory ? resolvedPath : path.dirname(resolvedPath);
  let folderExists = targetExists && isDirectory;
  if (!folderExists) {
    try {
      folderExists = fs.statSync(folderPath).isDirectory();
    } catch {
      folderExists = false;
    }
  }

  if (!targetExists && !folderExists) {
    return {
      ok: false,
      resolvedPath,
      folderPath,
      error: `目标文件及所在目录不存在：${resolvedPath}`,
    };
  }

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      resolvedPath,
      folderPath,
      selectedFile: targetExists && !isDirectory,
    };
  }

  try {
    if (process.platform === 'win32') {
      const winTarget = resolvedPath.replace(/\//g, '\\');
      const winFolder = folderPath.replace(/\//g, '\\');
      const args = targetExists && !isDirectory
        ? [`/select,"${winTarget}"`]
        : [`"${winFolder}"`];
      const child = spawn('explorer.exe', args, {
        detached: true,
        stdio: 'ignore',
        windowsVerbatimArguments: true,
      });
      child.unref();
    } else if (process.platform === 'darwin') {
      const args = targetExists && !isDirectory ? ['-R', resolvedPath] : [folderPath];
      const child = spawn('open', args, { detached: true, stdio: 'ignore' });
      child.unref();
    } else {
      const child = spawn('xdg-open', [folderPath], { detached: true, stdio: 'ignore' });
      child.unref();
    }

    return {
      ok: true,
      resolvedPath,
      folderPath,
      selectedFile: targetExists && !isDirectory,
    };
  } catch (err) {
    return {
      ok: false,
      resolvedPath,
      folderPath,
      error: `无法打开文件夹：${err?.message || String(err)}`,
    };
  }
}

/**
 * Open/launch a file using the system default handler (e.g. Word for .docx, launch .exe, viewer for .pdf).
 */
export function openWithSystemDefault(rawPath, { dryRun = false } = {}) {
  const resolvedPath = normalizeInputPath(rawPath);
  if (!resolvedPath) {
    return { ok: false, error: '文件路径为空。' };
  }

  let st;
  try {
    st = fs.statSync(resolvedPath);
  } catch {
    return { ok: false, resolvedPath, error: `文件不存在：${resolvedPath}` };
  }

  if (dryRun) {
    return { ok: true, dryRun: true, resolvedPath, isDirectory: st.isDirectory() };
  }

  try {
    if (process.platform === 'win32') {
      const winTarget = resolvedPath.replace(/\//g, '\\');
      const child = spawn('explorer.exe', [`"${winTarget}"`], {
        detached: true,
        stdio: 'ignore',
        windowsVerbatimArguments: true,
      });
      child.unref();
    } else if (process.platform === 'darwin') {
      const child = spawn('open', [resolvedPath], { detached: true, stdio: 'ignore' });
      child.unref();
    } else {
      const child = spawn('xdg-open', [resolvedPath], { detached: true, stdio: 'ignore' });
      child.unref();
    }
    return { ok: true, resolvedPath, isDirectory: st.isDirectory() };
  } catch (err) {
    return { ok: false, resolvedPath, error: `打开文件失败：${err?.message || String(err)}` };
  }
}

/**
 * Bounded fast scan of candidate roots for high-confidence deliverable files
 * modified at or after `sinceMs`.
 */
export function scanRecentDeliverables(roots, sinceMs, { maxDepth = 4, maxVisitedDirs = 180 } = {}) {
  const found = [];
  let visitedDirs = 0;
  const seenDirs = new Set();

  function walk(dir, depth) {
    if (depth > maxDepth || visitedDirs >= maxVisitedDirs) return;
    let realDir;
    try {
      realDir = process.platform === 'win32' ? path.resolve(dir).toLowerCase() : path.resolve(dir);
    } catch {
      return;
    }
    if (seenDirs.has(realDir)) return;
    seenDirs.add(realDir);
    if (isInternalOrIgnoredPath(dir)) return;

    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    visitedDirs++;

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIR_NAMES.has(entry.name) && !entry.name.startsWith('.')) {
          walk(fullPath, depth + 1);
        }
        continue;
      }
      if (!entry.isFile()) continue;
      if (isInternalOrIgnoredPath(fullPath)) continue;

      const lower = entry.name.toLowerCase();
      const ext = lower.endsWith('.tar.gz') ? '.tgz' : path.extname(lower);
      const cat = EXTENSION_CATALOG[ext];
      if (!cat || !cat.highConfidence) continue;

      try {
        const st = fs.statSync(fullPath);
        if (st.size > 0 && st.mtimeMs >= sinceMs - 1000) {
          found.push(fullPath);
        }
      } catch {
        // Ignore transient race
      }
    }
  }

  for (const root of roots) {
    if (!root) continue;
    const normRoot = normalizeInputPath(root);
    if (normRoot && fs.existsSync(normRoot)) {
      walk(normRoot, 0);
    }
  }

  return found;
}
