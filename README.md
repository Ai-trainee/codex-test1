# LmArena Chat Exporter Extension

这个仓库提供了一个简单的浏览器扩展，用于在 [lmarena.ai](https://lmarena.ai) 的对话页面（`/c/...`）中导出聊天记录。扩展会在页面右下角注入一个“导出聊天记录”的按钮，点击后即可将当前会话保存为 Markdown 文件。

## 功能特性

- 优先从页面的 `__NEXT_DATA__` 状态树中读取原始对话数据，保证角色、顺序与原文一致。
- 在无法读取结构化数据时，自动回退到 DOM 解析策略，尽量捕获页面上的聊天气泡。
- 导出 Markdown 文件时包含会话标题、导出时间及可用的基础元数据。
- 内置轻量提示气泡，帮助确认导出成功或了解错误原因。

## 使用方法

1. 克隆或下载本仓库代码。
2. 打开 Chrome / Edge / Arc 等基于 Chromium 的浏览器，访问 `chrome://extensions/` 页面。
3. 打开右上角的“开发者模式 (Developer mode)”开关。
4. 点击“加载已解压的扩展程序 (Load unpacked)”按钮，选择仓库中的 `extension/` 目录。
5. 进入任意 `https://lmarena.ai/c/...` 对话页面，右下角会出现导出按钮，点击即可保存聊天记录。

## 开发说明

- 扩展基于 Manifest V3，仅使用 content script 与样式文件，无需额外权限。
- 若页面结构有更新，可在 `extension/contentScript.js` 中调整解析逻辑或补充新的选择器。
- 如需扩展导出格式，可以在 `buildMarkdown` 函数中定制输出内容。

## 许可证

本项目在 [MIT 许可证](./LICENSE) 下发布，可自由使用、修改与分发。
