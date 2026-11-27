<div align="center">
  <img src="./assets/logo.svg" width="96" height="96" alt="Task Deliverables Logo" />
  <h1>Task Deliverables (交付文件小卡片)</h1>
  <p><strong>Google Antigravity 插件：在任务结束尾部展示可查看成品文件卡片，支持一键打开文件与定位所在文件夹</strong></p>
</div>

---

## 简介 (Overview)

在使用 AI 智能体执行编译打包、撰写实验报告、导出统计报表或归档压缩包等任务时，最终产物往往分散在不同工作目录或子文件夹中。

**Task Deliverables (`task-deliverables`)** 是一款专为 **Google Antigravity** 打造的原生插件（融合了 **MCP App 内嵌交互界面**、**生命周期钩子 Hooks** 与 **规则引导 Rules**）：

- 当任务执行结束且过程中生成了**需要用户点击查看或运行的成品文件**（如启动程序 `.exe`、实验报告 `.docx` Word 文档、`.pdf`、`.xlsx` 表格、`.pptx` 演示文稿、`.zip` 压缩包等）时，自动在**回复最尾部**渲染一个紧凑美观的文件小卡片。
- 点击卡片中的文件可直接调用系统默认程序打开或启动；点击每个文件条目尾部的 **「打开所在文件夹」** 按钮，即可直接唤起系统资源管理器打开该文件所处路径并**自动高亮选中该文件**。
- 普通问答、代码审查或常规项目源码编辑（如修改 `.ts` / `.py` 源码但未产出独立交付文件）保持静默，零额外打扰。

---

## 核心特性 (Features)

- **对话尾部原位内嵌小卡片（MCP App `ui://deliverables/card.html`）**
  - 基于官方 `@modelcontextprotocol/ext-apps` 构建自包含单文件前端，自动同步 Antigravity 浅色 / 深色主题与宿主语义色板。
  - 清晰呈现文件类型彩色徽标、体积大小、用途说明及所在目录路径。
- **一键打开成品 + 文件尾部「打开所在文件夹」定位按钮**
  - **打开 / 运行文件**：点击文件主区域或「打开 / 运行」按钮，使用系统默认关联应用直接打开文档或运行程序。
  - **定位所在目录**：每个文件行最右侧均设有 **「打开所在文件夹」** 按钮，跨平台调用系统文件管理器定位并选中目标文件：
    - **Windows**：`explorer.exe /select,"<文件绝对路径>"`
    - **macOS**：`open -R "<文件绝对路径>"`
    - **Linux**：`xdg-open "<所在目录路径>"`
- **规则引导 + 生命周期钩子双重保障**
  - **主路径规则（`rules/AGENTS.md`）**：引导智能体在产出成品文件的收尾轮次调用 `show_deliverables`，并在卡片渲染后立即结束回复，保证卡片始终位于整条消息最尾部。
  - **自动兜底钩子（`hooks.json`）**：通过 `PreInvocation`、`PostToolUse` 与 `Stop` 钩子自动追踪当前任务周期内新生成的交付文件（自动过滤 `.gemini/antigravity/brain/` 内部缓存、`node_modules`、构建中间目录及 Office 临时锁文件 `~$*`）。若智能体遗漏调用，会在停止前自动提醒补齐一次，并内置 `continuationActive` 防循环保护。
- **历史卡片磁盘状态自动刷新**
  - 重新查看历史对话中的交付卡片时，前端会自动向本地 MCP 服务查询文件最新存在状态与体积变化。

---

## 支持识别的交付文件类型

| 类别 | 典型扩展名 | 卡片操作提示 |
| :--- | :--- | :--- |
| **可执行程序与安装包** | `.exe`, `.msi`, `.msix`, `.bat`, `.cmd`, `.dmg`, `.pkg`, `.apk`, `.appimage` | 启动程序 / 运行安装包 |
| **办公与实验报告文档** | `.docx`, `.doc`, `.pdf`, `.rtf`, `.odt`, `.wps`, `.epub` | 打开文档 / 查看 PDF |
| **电子表格与数据报表** | `.xlsx`, `.xls`, `.xlsm`, `.ods`, `.csv` | 打开表格 / 打开数据表 |
| **演示文稿** | `.pptx`, `.ppt`, `.odp`, `.key` | 打开演示文稿 |
| **打包归档压缩包** | `.zip`, `.7z`, `.rar`, `.tgz`, `.tar.gz` | 打开压缩包 |
| **独立网页与可视化成品** | `.html`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.svg`, `.gif`, `.mp4`, `.mp3` | 浏览器打开 / 查看媒体 |

---

## 工作流程架构 (Architecture)

```mermaid
flowchart LR
    A["任务执行过程\n(write_file / run_command)"] --> B["规则引导 (AGENTS.md)\n+ 钩子自动检测 (hooks.json)"]
    B --> C["调用 MCP 工具\nshow_deliverables"]
    C --> D["对话尾部渲染内嵌小卡片\n(ui://deliverables/card.html)"]
    D --> E["点击文件主体 / 打开按钮\n(open_deliverable)"]
    D --> F["点击文件尾部『打开所在文件夹』\n(reveal_in_folder)"]
    E --> G["系统默认程序打开 / 运行文件"]
    F --> H["系统资源管理器打开目录并高亮文件"]
```

---

## 安装说明 (Installation)

### 环境要求

- **Google Antigravity** 桌面端或 IDE
- **Node.js** >= 18（需在系统 `PATH` 中可通过 `node` 调用）

### 安装步骤

将本仓库直接克隆至 Antigravity 的全局插件目录 `~/.gemini/config/plugins/task-deliverables` 并安装运行时依赖即可自动被宿主发现并启用：

**Windows (PowerShell)：**

```powershell
git clone https://github.com/gugugaga52800-jpg/task-deliverables.git "$HOME\.gemini\config\plugins\task-deliverables"
Set-Location "$HOME\.gemini\config\plugins\task-deliverables"
npm install
```

**macOS / Linux：**

```bash
git clone https://github.com/gugugaga52800-jpg/task-deliverables.git ~/.gemini/config/plugins/task-deliverables
cd ~/.gemini/config/plugins/task-deliverables
npm install
```

> 仓库内已预构建单文件卡片产物 `dist/card.html`，安装依赖后无需额外手动编译即可在下一轮对话中直接生效。您可以在 Antigravity 的 **Customizations -> Plugins** 面板中随时管理或启停本插件。

---

## 目录结构 (Project Structure)

```text
task-deliverables/
├── plugin.json                       # Antigravity 插件声明清单
├── mcp_config.json                   # MCP Server 启动配置
├── hooks.json                        # PreInvocation / PostToolUse / Stop 生命周期钩子配置
├── assets/
│   └── logo.svg                      # 插件矢量图标
├── rules/
│   └── AGENTS.md                     # 任务尾部展示交付卡片的行为规范
├── skills/
│   └── deliverables-card/
│       └── SKILL.md                  # 按需加载技能文档
├── server/
│   ├── index.mjs                     # MCP App 服务端（卡片资源与本地文件/目录工具）
│   └── file-utils.mjs                # 跨平台路径规范化、文件分类与资源管理器定位实现
├── hooks/
│   └── lifecycle.mjs                 # 任务期间生成成品文件追踪与遗漏兜底脚本
├── ui/
│   ├── app.js                        # 基于 @modelcontextprotocol/ext-apps 的前端交互逻辑
│   └── styles.css                    # 紧凑型卡片布局与深浅色主题样式
├── scripts/
│   └── build.mjs                     # esbuild 单文件内联打包脚本
├── dist/
│   └── card.html                     # 打包生成的自包含 MCP App HTML 资源
└── tests/
    └── plugin.test.mjs               # 覆盖文件识别、MCP Stdio 协议与钩子状态机的自动化测试
```

---

## 本地开发与测试 (Development)

修改 `ui/app.js` 或 `ui/styles.css` 后重新打包内嵌卡片 HTML：

```bash
npm run build
```

运行完整自动化测试套件（包含中英文/空格路径解析、MCP Stdio 端到端协议测试及生命周期钩子状态机测试）：

```bash
npm test
```

---

## 开源许可 (License)

本项目基于 [MIT License](./LICENSE) 开源。
