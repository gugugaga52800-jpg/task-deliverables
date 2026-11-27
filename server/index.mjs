#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  registerAppTool,
  registerAppResource,
  RESOURCE_MIME_TYPE,
} from '@modelcontextprotocol/ext-apps/server';
import { z } from 'zod';
import {
  inspectDeliverableFile,
  dedupeDeliverables,
  revealInFileManager,
  openWithSystemDefault,
} from './file-utils.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, '..');

export const APP_URI = 'ui://deliverables/card.html';

function resolveDataDir() {
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith('--data-dir=')) {
      const val = arg.slice('--data-dir='.length).trim();
      if (val && !val.includes('${')) return val;
    }
  }
  if (process.env.PLUGIN_DATA && !process.env.PLUGIN_DATA.includes('${')) {
    return process.env.PLUGIN_DATA;
  }
  return path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'task-deliverables');
}

function markSessionsCardShown(dataDir) {
  const sessionsDir = path.join(dataDir, 'sessions');
  try {
    if (!fs.existsSync(sessionsDir)) return;
    const now = Date.now();
    for (const name of fs.readdirSync(sessionsDir)) {
      if (!name.endsWith('.json')) continue;
      const full = path.join(sessionsDir, name);
      try {
        const st = fs.statSync(full);
        // Mark sessions active within the last 2 hours
        if (now - st.mtimeMs <= 2 * 60 * 60 * 1000) {
          const data = JSON.parse(fs.readFileSync(full, 'utf8'));
          data.cardShownForTurn = true;
          fs.writeFileSync(full, JSON.stringify(data, null, 2), 'utf8');
        }
      } catch {
        // Ignore individual session parse race
      }
    }
  } catch {
    // Ignore best-effort sync errors
  }
}

function loadCardHtml() {
  const overridePath = process.env.DELIVERABLES_CARD_HTML;
  const targetPath = overridePath || path.join(PLUGIN_ROOT, 'dist', 'card.html');
  return fs.readFileSync(targetPath, 'utf8');
}

export function createDeliverablesServer({ dryRunActions = false } = {}) {
  const dataDir = resolveDataDir();
  fs.mkdirSync(dataDir, { recursive: true });

  const server = new McpServer(
    {
      name: 'task-deliverables',
      version: '1.0.0',
    },
    {
      capabilities: {
        resources: {},
        tools: {},
      },
    }
  );

  // 1. Register inline UI HTML resource
  registerAppResource(
    server,
    '交付文件小卡片',
    APP_URI,
    {
      description: '在任务完成尾部展示本次生成的可点击查看文件及打开所在文件夹按钮的内嵌卡片',
      _meta: {
        ui: {
          prefersBorder: false,
        },
      },
    },
    async () => ({
      contents: [
        {
          uri: APP_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: loadCardHtml(),
          _meta: {
            ui: {
              prefersBorder: false,
            },
          },
        },
      ],
    })
  );

  const fileInputSchema = z.union([
    z.string().describe('生成文件的绝对路径'),
    z.object({
      path: z.string().describe('生成文件的绝对路径'),
      label: z.string().optional().describe('可选展示名称，默认显示文件名'),
      description: z.string().optional().describe('可选文件用途简述，如“编译后的启动程序”或“实验报告 Word 正文”'),
      category: z
        .enum(['executable', 'document', 'spreadsheet', 'presentation', 'archive', 'media', 'webpage', 'folder', 'other'])
        .optional()
        .describe('可选分类标识'),
    }),
  ]);

  // 2. Model-facing tool that renders the inline Deliverable Card at the end of a task
  registerAppTool(
    server,
    'show_deliverables',
    {
      title: '展示本次生成的交付文件卡片',
      description:
        '在任务执行结束的尾部展示交互式『交付文件小卡片』。当任务中间生成了需要用户点击查看、启动或查阅的文件（例如 .exe/.msi 启动程序、.docx Word 实验报告、.pdf 文档、.xlsx 表格、.pptx 演示文稿、.zip 压缩包、导出图片图表或独立网页等）时调用。每个文件支持点击直接打开，并在文件尾部带有一键『打开所在文件夹』按钮。',
      inputSchema: z.object({
        files: z.array(fileInputSchema).min(1).describe('本次任务生成的交付文件列表（完整路径）'),
        title: z.string().optional().describe('卡片标题（可选，默认“本次生成的可查看文件”）'),
        summary: z.string().optional().describe('卡片副标题或一句简短提示（可选）'),
      }),
      _meta: {
        ui: {
          resourceUri: APP_URI,
          visibility: ['model', 'app'],
        },
      },
    },
    async (args) => {
      const rawFiles = Array.isArray(args?.files) ? args.files : [];
      const inspected = dedupeDeliverables(
        rawFiles
          .map((entry) => inspectDeliverableFile(entry, process.cwd()))
          .filter(Boolean)
      );

      markSessionsCardShown(dataDir);

      const payload = {
        title: args?.title?.trim() || '本次生成的可查看文件',
        summary: args?.summary?.trim() || '',
        generatedAt: new Date().toISOString(),
        platform: process.platform,
        totalCount: inspected.length,
        existingCount: inspected.filter((f) => f.exists).length,
        files: inspected,
      };

      try {
        fs.writeFileSync(path.join(dataDir, 'latest.json'), JSON.stringify(payload, null, 2), 'utf8');
      } catch {
        // Ignore non-critical persistence failure
      }

      const summaryLines = inspected.map(
        (f) => `- ${f.name} (${f.typeLabel}, ${f.exists ? f.sizeText : '未找到'}) -> ${f.path}`
      );

      return {
        content: [
          {
            type: 'text',
            text:
              `已在对话尾部向用户展示交付文件小卡片（共 ${inspected.length} 个文件）：\n` +
              `${summaryLines.join('\n')}\n` +
              `卡片已包含打开文件与“打开所在文件夹”交互按钮，请直接结束本轮回复，无需在卡片下方重复追加冗余文字。`,
          },
        ],
        structuredContent: payload,
      };
    }
  );

  // 3. App-only tool: Reveal file in OS Explorer / Finder (selects & highlights the exact file)
  registerAppTool(
    server,
    'reveal_in_folder',
    {
      title: '打开文件所在文件夹',
      description: '打开指定文件所处路径位置的系统文件夹并高亮选中该文件',
      inputSchema: z.object({
        path: z.string().describe('目标文件的绝对路径'),
      }),
      _meta: {
        ui: {
          resourceUri: APP_URI,
          visibility: ['app'],
        },
      },
    },
    async ({ path: targetPath }) => {
      const result = revealInFileManager(targetPath, { dryRun: dryRunActions });
      return {
        isError: !result.ok,
        content: [
          {
            type: 'text',
            text: result.ok
              ? `已打开所在文件夹：${result.folderPath}`
              : (result.error || '打开文件夹失败'),
          },
        ],
        structuredContent: result,
      };
    }
  );

  // 4. App-only tool: Open/Launch deliverable file with OS default application
  registerAppTool(
    server,
    'open_deliverable',
    {
      title: '打开交付文件',
      description: '使用系统默认关联程序打开或运行指定文件',
      inputSchema: z.object({
        path: z.string().describe('目标文件的绝对路径'),
      }),
      _meta: {
        ui: {
          resourceUri: APP_URI,
          visibility: ['app'],
        },
      },
    },
    async ({ path: targetPath }) => {
      const result = openWithSystemDefault(targetPath, { dryRun: dryRunActions });
      return {
        isError: !result.ok,
        content: [
          {
            type: 'text',
            text: result.ok
              ? `已打开文件：${result.resolvedPath}`
              : (result.error || '打开文件失败'),
          },
        ],
        structuredContent: result,
      };
    }
  );

  // 5. App-only tool: Refresh live file existence/size when viewing historical cards
  registerAppTool(
    server,
    'refresh_file_status',
    {
      title: '刷新文件状态',
      description: '重新检查卡片内文件的磁盘存在状态与最新体积',
      inputSchema: z.object({
        paths: z.array(z.string()).max(50),
      }),
      _meta: {
        ui: {
          resourceUri: APP_URI,
          visibility: ['app'],
        },
      },
    },
    async ({ paths }) => {
      const items = (paths || [])
        .map((p) => inspectDeliverableFile(p, process.cwd()))
        .filter(Boolean);
      return {
        content: [{ type: 'text', text: `已刷新 ${items.length} 个文件状态` }],
        structuredContent: { files: items },
      };
    }
  );

  return server;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const server = createDeliverablesServer();
  const transport = new StdioServerTransport();
  server.connect(transport).catch((err) => {
    process.stderr.write(`[task-deliverables] Fatal server error: ${err?.stack || err}\n`);
    process.exit(1);
  });
}
