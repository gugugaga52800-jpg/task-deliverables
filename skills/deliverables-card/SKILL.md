---
name: deliverables-card
description: 在任务完成尾部渲染交互式『交付文件小卡片』（MCP App），列出任务中生成的 exe、Word、PDF、Excel、压缩包等需要用户点击查看的文件，并提供一键打开文件与打开文件所在文件夹按钮。
---

# 交付文件小卡片（Deliverables Card）

本技能由 `task-deliverables` 插件提供，用于在任务结束时向用户呈现所有可点击查看的生成产物。

## 调用方式

调用 MCP 工具 `show_deliverables`（Server: `task-deliverables_deliverables`）：

```json
{
  "title": "本次生成的可查看文件",
  "files": [
    {
      "path": "C:/path/to/dist/launcher.exe",
      "description": "编译生成的桌面启动程序"
    },
    {
      "path": "C:/path/to/实验报告.docx",
      "description": "格式化排版后的 Word 实验报告"
    }
  ]
}
```

## 交互能力

- **点击文件行或「打开/运行」按钮**：调用系统默认关联程序直接打开文档或启动程序。
- **点击每个文件尾部的「打开所在文件夹」按钮**：调用系统资源管理器（Windows 下为 `explorer.exe /select,"<路径>"`，macOS 下为 `open -R`）直接打开该文件所处目录并高亮选中目标文件。
