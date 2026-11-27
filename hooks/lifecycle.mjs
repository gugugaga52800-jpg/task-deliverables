#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  EXTENSION_CATALOG,
  normalizeInputPath,
  isInternalOrIgnoredPath,
  inspectDeliverableFile,
  dedupeDeliverables,
  scanRecentDeliverables,
} from '../server/file-utils.mjs';

function getStateDir() {
  const pluginData = process.env.PLUGIN_DATA
    || path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'task-deliverables');
  const sessionsDir = path.join(pluginData, 'sessions');
  fs.mkdirSync(sessionsDir, { recursive: true });
  return sessionsDir;
}

function getSessionFile(conversationId) {
  const safeId = String(conversationId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(getStateDir(), `${safeId}.json`);
}

function loadSession(conversationId) {
  const file = getSessionFile(conversationId);
  try {
    if (fs.existsSync(file)) {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    }
  } catch {
    // Ignore corrupted session cache
  }
  return {
    conversationId,
    lastUserInput: null,
    turnStartTimeMs: Date.now(),
    cardShownForTurn: false,
    trackedPaths: [],
    candidateRoots: [],
  };
}

function saveSession(conversationId, state) {
  const file = getSessionFile(conversationId);
  try {
    fs.writeFileSync(file, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Best-effort state persistence
  }
}

function addUniqueStrings(list, items) {
  const set = new Set(list || []);
  for (const item of items) {
    if (item && typeof item === 'string') set.add(item);
  }
  return Array.from(set);
}

/**
 * Extract explicit deliverable paths mentioned in shell commands (e.g. outputs in scratch/Desktop).
 */
function extractDeliverablePathsFromCommand(commandLine, cwd) {
  if (!commandLine || typeof commandLine !== 'string') return { files: [], dirs: [] };
  const files = [];
  const dirs = [];

  const scratchRoot = path.join(os.homedir(), '.gemini', 'antigravity', 'scratch');
  if (fs.existsSync(scratchRoot)) {
    // Check if command references a specific subdirectory inside scratch
    const scratchEsc = scratchRoot.replace(/\\/g, '[\\\\/]');
    const re = new RegExp(`(${scratchEsc}[\\\\/][^"'\\s\\\\/]+)`, 'gi');
    let m;
    while ((m = re.exec(commandLine)) !== null) {
      dirs.push(path.normalize(m[1]));
    }
  }

  // Match quoted or unquoted paths ending in known deliverable extensions
  const exts = Object.keys(EXTENSION_CATALOG).map(e => e.slice(1)).join('|');
  const pathRegex = new RegExp(`(?:"([^"\\r\\n]+\\.(?:${exts}))"|'([^'\\r\\n]+\\.(?:${exts}))'|([A-Za-z]:[\\\\/][^\\s"'|><*?]+\\.(?:${exts}))|((?:\\.{0,2}[\\\\/])?[^\\s"'|><*?:]+\\.(?:${exts})))`, 'gi');

  let match;
  while ((match = pathRegex.exec(commandLine)) !== null) {
    const raw = match[1] || match[2] || match[3] || match[4];
    if (!raw || /^https?:\/\//i.test(raw)) continue;
    const resolved = normalizeInputPath(raw, cwd);
    if (resolved && !isInternalOrIgnoredPath(resolved)) {
      files.push(resolved);
    }
  }

  return { files, dirs };
}

async function readStdinJson() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

async function main() {
  let payload = {};
  try {
    payload = await readStdinJson();
  } catch {
    process.stdout.write('{}\n');
    return;
  }

  const event = payload.hookEventName || process.argv[2] || '';
  const conversationId = payload.conversationId || 'default';
  const cwd = payload.cwd || (Array.isArray(payload.workspacePaths) && payload.workspacePaths[0]) || '';
  const session = loadSession(conversationId);

  // Detect start of a fresh user request turn
  if (event === 'PreInvocation') {
    const incomingPrompt = typeof payload.lastUserInput === 'string' ? payload.lastUserInput : '';
    if (incomingPrompt && incomingPrompt !== session.lastUserInput) {
      session.lastUserInput = incomingPrompt;
      session.turnStartTimeMs = Date.now();
      session.cardShownForTurn = false;
      session.trackedPaths = [];
      session.candidateRoots = addUniqueStrings([], [
        cwd,
        ...(Array.isArray(payload.workspacePaths) ? payload.workspacePaths : []),
      ]);
      saveSession(conversationId, session);
    }
    process.stdout.write('{}\n');
    return;
  }

  if (event === 'PostToolUse') {
    const toolName = String(payload.toolCall?.name || '');
    const args = payload.toolCall?.args || {};
    const delegatedToolName = String(args.ToolName || args.toolName || '');

    // Check if the model already called our show_deliverables MCP App tool (direct or via call_mcp_tool)
    if (toolName.includes('show_deliverables') || delegatedToolName.includes('show_deliverables')) {
      if (!payload.error) {
        session.cardShownForTurn = true;
        saveSession(conversationId, session);
      }
      process.stdout.write('{}\n');
      return;
    }

    if (payload.error) {
      process.stdout.write('{}\n');
      return;
    }

    if (cwd) {
      session.candidateRoots = addUniqueStrings(session.candidateRoots, [cwd]);
    }

    if (toolName === 'write_file' && typeof args.Path === 'string') {
      const targetPath = normalizeInputPath(args.Path, cwd);
      if (targetPath && !isInternalOrIgnoredPath(targetPath)) {
        const ext = path.extname(targetPath).toLowerCase();
        const cat = EXTENSION_CATALOG[ext];
        // Track any cataloged deliverable written explicitly via write_file
        if (cat && fs.existsSync(targetPath)) {
          session.trackedPaths = addUniqueStrings(session.trackedPaths, [targetPath]);
        }
      }
    } else if (toolName === 'run_command' && typeof args.CommandLine === 'string') {
      const { files, dirs } = extractDeliverablePathsFromCommand(args.CommandLine, cwd);
      session.candidateRoots = addUniqueStrings(session.candidateRoots, dirs);
      for (const f of files) {
        try {
          const st = fs.statSync(f);
          if (st.isFile() && st.size > 0 && st.mtimeMs >= (session.turnStartTimeMs || 0) - 2000) {
            session.trackedPaths = addUniqueStrings(session.trackedPaths, [f]);
          }
        } catch {
          // File wasn't created by command
        }
      }
    }

    saveSession(conversationId, session);
    process.stdout.write('{}\n');
    return;
  }

  if (event === 'Stop') {
    // Only intervene on normal turn completion when idle and not already in a continuation
    const reason = payload.terminationReason || '';
    if (
      reason !== 'NO_TOOL_CALL' ||
      payload.error ||
      payload.fullyIdle === false ||
      payload.continuationActive === true ||
      session.cardShownForTurn === true
    ) {
      process.stdout.write(JSON.stringify({ decision: 'allow' }) + '\n');
      return;
    }

    const roots = addUniqueStrings(session.candidateRoots, [
      cwd,
      ...(Array.isArray(payload.workspacePaths) ? payload.workspacePaths : []),
    ]);
    const scanned = scanRecentDeliverables(roots, session.turnStartTimeMs || Date.now());
    const allCandidatePaths = addUniqueStrings(session.trackedPaths, scanned);

    const validItems = dedupeDeliverables(
      allCandidatePaths
        .map(p => inspectDeliverableFile(p, cwd))
        .filter(item => item && item.exists && !item.isDirectory && item.sizeBytes > 0)
    );

    if (validItems.length === 0) {
      process.stdout.write(JSON.stringify({ decision: 'allow' }) + '\n');
      return;
    }

    // Persist discovered files so show_deliverables can even auto-load them if needed
    session.trackedPaths = validItems.map(i => i.path);
    saveSession(conversationId, session);

    const fileListText = validItems.map(i => `- ${i.path} (${i.typeLabel}, ${i.sizeText})`).join('\n');
    process.stdout.write(
      JSON.stringify({
        decision: 'continue',
        reason:
          `检测到本次任务执行过程中生成了以下需要用户点击查看的交付文件，但尚未在尾部展示交付文件卡片：\n${fileListText}\n` +
          `请立即调用 \`show_deliverables\` 工具将这些文件的完整路径传入以在对话尾部渲染文件小卡片；工具返回后无需再重复输出总结正文，直接结束回复即可。`,
      }) + '\n'
    );
    return;
  }

  process.stdout.write('{}\n');
}

main().catch(() => {
  process.stdout.write('{}\n');
});
