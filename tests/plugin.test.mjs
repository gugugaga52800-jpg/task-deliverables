import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import {
  inspectDeliverableFile,
  isInternalOrIgnoredPath,
  revealInFileManager,
  openWithSystemDefault,
} from '../server/file-utils.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, '..');

function runHook(eventName, payload, pluginDataDir) {
  const cmd = process.platform === 'win32' ? 'cmd.exe' : 'sh';
  const args = process.platform === 'win32'
    ? ['/d', '/s', '/c', `node hooks/lifecycle.mjs ${eventName}`]
    : ['-c', `node hooks/lifecycle.mjs ${eventName}`];

  const stdout = execFileSync(cmd, args, {
    cwd: PLUGIN_ROOT,
    input: JSON.stringify({ hookEventName: eventName, ...payload }),
    env: {
      ...process.env,
      PLUGIN_ROOT,
      PLUGIN_DATA: pluginDataDir,
    },
    encoding: 'utf8',
  });
  return JSON.parse(stdout.trim());
}

test('file-utils: categorizes Chinese & space paths and filters internal paths accurately', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'td-utils-'));
  try {
    const subDir = path.join(tmpDir, '实验产物 目录');
    fs.mkdirSync(subDir, { recursive: true });
    const docxPath = path.join(subDir, '物理实验报告 终稿.docx');
    const exePath = path.join(subDir, 'launcher.exe');
    fs.writeFileSync(docxPath, Buffer.alloc(4096, 0x41));
    fs.writeFileSync(exePath, Buffer.alloc(16384, 0x4d));

    const docxMeta = inspectDeliverableFile({ path: docxPath, description: '实验报告正文' });
    assert.equal(docxMeta.exists, true);
    assert.equal(docxMeta.badge, 'DOCX');
    assert.equal(docxMeta.category, 'document');
    assert.equal(docxMeta.typeLabel, 'Word 文档');
    assert.equal(docxMeta.folderPath, subDir);
    assert.equal(docxMeta.sizeText, '4.00 KB');

    const exeMeta = inspectDeliverableFile(exePath);
    assert.equal(exeMeta.exists, true);
    assert.equal(exeMeta.badge, 'EXE');
    assert.equal(exeMeta.category, 'executable');
    assert.equal(exeMeta.actionLabel, '启动程序');

    const revealOk = revealInFileManager(docxPath, { dryRun: true });
    assert.equal(revealOk.ok, true);
    assert.equal(revealOk.selectedFile, true);
    assert.equal(revealOk.folderPath, subDir);

    const openOk = openWithSystemDefault(exePath, { dryRun: true });
    assert.equal(openOk.ok, true);

    const missingReveal = revealInFileManager(path.join(tmpDir, 'nonexistent_dir', 'ghost.exe'), { dryRun: true });
    assert.equal(missingReveal.ok, false);

    // Internal brain paths must be ignored, while scratch project paths must be allowed
    assert.equal(isInternalOrIgnoredPath('C:\\Users\\zzz\\.gemini\\antigravity\\brain\\abc-123\\plan.md'), true);
    assert.equal(isInternalOrIgnoredPath('C:\\project\\~$temp.docx'), true);
    assert.equal(isInternalOrIgnoredPath('C:\\Users\\zzz\\.gemini\\antigravity\\scratch\\demo\\dist\\app.exe'), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('MCP Server over Stdio: exposes UI resource, show_deliverables, and app-only folder tools', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'td-mcp-'));
  const dataDir = path.join(tmpDir, 'plugin-data');
  const reportFile = path.join(tmpDir, '实验报告.docx');
  const exeFile = path.join(tmpDir, 'demo_app.exe');
  fs.writeFileSync(reportFile, 'mock-docx-bytes');
  fs.writeFileSync(exeFile, 'mock-exe-bytes');

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(PLUGIN_ROOT, 'server', 'index.mjs'), `--data-dir=${dataDir}`],
  });
  const client = new Client({ name: 'test-host', version: '1.0.0' }, { capabilities: {} });

  try {
    await client.connect(transport);

    const { tools } = await client.listTools();
    const byName = new Map(tools.map((t) => [t.name, t]));
    assert.ok(byName.has('show_deliverables'), 'show_deliverables tool registered');
    assert.ok(byName.has('reveal_in_folder'), 'reveal_in_folder tool registered');
    assert.ok(byName.has('open_deliverable'), 'open_deliverable tool registered');

    const showTool = byName.get('show_deliverables');
    assert.equal(showTool._meta?.ui?.resourceUri, 'ui://deliverables/card.html');
    assert.deepEqual(byName.get('reveal_in_folder')._meta?.ui?.visibility, ['app']);

    const { resources } = await client.listResources();
    const cardRes = resources.find((r) => r.uri === 'ui://deliverables/card.html');
    assert.ok(cardRes, 'card HTML resource listed');

    const readRes = await client.readResource({ uri: 'ui://deliverables/card.html' });
    assert.equal(readRes.contents[0].mimeType, 'text/html;profile=mcp-app');
    assert.ok(readRes.contents[0].text.includes('deliverables-shell'));
    assert.ok(readRes.contents[0].text.length < 10 * 1024 * 1024);

    const callRes = await client.callTool({
      name: 'show_deliverables',
      arguments: {
        title: '任务完成生成文件',
        files: [
          { path: exeFile, description: '启动程序' },
          { path: reportFile, description: '实验报告 Word 文档' },
        ],
      },
    });
    assert.ok(!callRes.isError);
    assert.equal(callRes.structuredContent.files.length, 2);
    assert.equal(callRes.structuredContent.files[0].badge, 'EXE');
    assert.equal(callRes.structuredContent.files[1].badge, 'DOCX');
  } finally {
    await client.close().catch(() => {});
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Lifecycle Hooks: stays silent on code edits, nudges once on deliverables, allows after show_deliverables', () => {
  const tmpWork = fs.mkdtempSync(path.join(os.tmpdir(), 'td-hook-work-'));
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), 'td-hook-data-'));

  try {
    const convId = 'conv-test-001';

    // 1. Ordinary JS source edit -> Stop must allow without nagging
    runHook('PreInvocation', {
      conversationId: convId,
      cwd: tmpWork,
      workspacePaths: [tmpWork],
      lastUserInput: 'Refactor helper.js',
    }, tmpData);

    const jsFile = path.join(tmpWork, 'helper.js');
    fs.writeFileSync(jsFile, 'export const x = 1;');
    runHook('PostToolUse', {
      conversationId: convId,
      cwd: tmpWork,
      toolCall: { name: 'write_file', args: { Path: jsFile } },
    }, tmpData);

    const stopCodeEdit = runHook('Stop', {
      conversationId: convId,
      cwd: tmpWork,
      workspacePaths: [tmpWork],
      terminationReason: 'NO_TOOL_CALL',
      fullyIdle: true,
      continuationActive: false,
    }, tmpData);
    assert.equal(stopCodeEdit.decision, 'allow');

    // 2. New turn generates .docx and compiled .exe without calling show_deliverables -> Stop asks to continue
    runHook('PreInvocation', {
      conversationId: convId,
      cwd: tmpWork,
      workspacePaths: [tmpWork],
      lastUserInput: 'Build exe and write lab report docx',
    }, tmpData);

    const docxFile = path.join(tmpWork, '实验报告.docx');
    const distDir = path.join(tmpWork, 'dist');
    fs.mkdirSync(distDir, { recursive: true });
    const exeFile = path.join(distDir, 'app.exe');
    fs.writeFileSync(docxFile, 'docx-binary');
    fs.writeFileSync(exeFile, 'exe-binary');

    runHook('PostToolUse', {
      conversationId: convId,
      cwd: tmpWork,
      toolCall: { name: 'write_file', args: { Path: docxFile } },
    }, tmpData);

    const stopBeforeCard = runHook('Stop', {
      conversationId: convId,
      cwd: tmpWork,
      workspacePaths: [tmpWork],
      terminationReason: 'NO_TOOL_CALL',
      fullyIdle: true,
      continuationActive: false,
    }, tmpData);
    assert.equal(stopBeforeCard.decision, 'continue');
    assert.ok(stopBeforeCard.reason.includes('实验报告.docx'));
    assert.ok(stopBeforeCard.reason.includes('app.exe'));

    // Loop-guard check: if continuationActive is true, never loop again
    const stopLoopGuard = runHook('Stop', {
      conversationId: convId,
      cwd: tmpWork,
      workspacePaths: [tmpWork],
      terminationReason: 'NO_TOOL_CALL',
      fullyIdle: true,
      continuationActive: true,
    }, tmpData);
    assert.equal(stopLoopGuard.decision, 'allow');

    // After model calls show_deliverables via call_mcp_tool -> Stop allows cleanly
    runHook('PostToolUse', {
      conversationId: convId,
      cwd: tmpWork,
      toolCall: {
        name: 'call_mcp_tool',
        args: { ServerName: 'task-deliverables_deliverables', ToolName: 'show_deliverables' },
      },
    }, tmpData);

    const stopAfterCard = runHook('Stop', {
      conversationId: convId,
      cwd: tmpWork,
      workspacePaths: [tmpWork],
      terminationReason: 'NO_TOOL_CALL',
      fullyIdle: true,
      continuationActive: false,
    }, tmpData);
    assert.equal(stopAfterCard.decision, 'allow');
  } finally {
    fs.rmSync(tmpWork, { recursive: true, force: true });
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
});
