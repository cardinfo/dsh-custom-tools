# dsh-custom-tools · DSH 工具栏能力开关

给 **DeepSeek Harness（DSH）Web 端**用的社区插件：把输入框工具栏上占位置的按钮变成可勾选的开关，取消勾选即隐藏，可按需精简为**一行**。

> 只控制按钮的显示/隐藏，**不改变任何能力本身**；纯前端实现，不联网、不读取账号凭据、不收集任何数据。

## 效果

默认工具栏按钮多时会折成两行；开启本插件后点一下「一键优化」，即可只保留常用项，整齐排成一行。需要某个按钮时，回到插件设置页勾选即可恢复。

## 功能

| 分组 | 说明 |
| --- | --- |
| **已知开关** | 内置识别 9 个常用按钮（含第三方 `dsh-free-search` 的搜索引擎按钮），选择器稳定 |
| **自动发现** | 打开会话页时自动扫描工具栏，把其他插件新加的按钮也识别成开关 |
| **自定义补充** | 自动识别不到时，手动填「名称 + CSS 选择器」添加，右侧 × 删除 |

面板还提供：**一键优化**（仅保留常用 5 项）、**全部显示**（恢复所有按钮）、**重新扫描**（装了新插件后刷新识别结果，或把已删除项移入「自动发现」以便恢复）。

已知开关每行可点 **×** 删除，自动发现行可点 **添至已知** 升级；**删除插件时会自动同步删除该插件对应的功能开关**，避免残留。

### 已知开关对照表

| 开关 | 对应按钮 |
| --- | --- |
| 访问模式 | 访问模式下拉 |
| Prompt 按钮 | Prompt 入口 |
| CUWin | CUWin · 桌面与浏览器 |
| 设计台 | 设计台 |
| AI 控制电脑 | AI 控制电脑 |
| 语音输入 | 语音输入按钮 + 设置箭头 |
| 提示词增强 | 提示词增强 |
| 搜索引擎 | `dsh-free-search` 插件的搜索引擎下拉（如 Bing） |
| 发送/提交 | 发送消息按钮（可在「一键优化」中取消勾选） |

「添加文件 / 选择模型 / 发送消息」为**核心按钮**，始终保留，不参与开关。

## 安装（小白步骤）

1. 在本页点绿色 **Code → Download ZIP**，下载后解压，得到 `dsh-custom-tools` 文件夹。
2. 打开 DSH → **设置 → 插件**（或插件管理页面）→ **添加插件 / 安装本地插件**。
3. 选择刚才解压出来的 `dsh-custom-tools` 文件夹（注意选文件夹本身，不要只选里面的某个文件）。
4. 启用插件，按提示刷新页面。
5. 在插件列表里点开 **dsh-custom-tools / 工具栏能力开关**，即可看到开关面板。

> 如果你是开发者，也可以直接把本目录放到 DSH 的插件目录后启用。

## 使用

1. 点 **一键优化** → 工具栏只保留常用 5 项，收拢为一行。
2. 想恢复某个按钮 → 勾选对应开关；想全部恢复 → 点 **全部显示**。
3. 装了新插件后多了新按钮 → 点 **重新扫描**；仍识别不到 → 在 **自定义补充** 里填名称与 CSS 选择器添加。
4. 误删了某个开关 → 点 **重新扫描**，它会进入「自动发现」，再点 **添至已知** 即可恢复。

勾选状态保存在浏览器 `localStorage`，**刷新、重开页面后依然生效**：

| 键 | 用途 |
| --- | --- |
| `dsh-custom-tools.visibility.v1` | 各开关的勾选状态 |
| `dsh-custom-tools.custom.v1` | 自定义补充的按钮项 |
| `dsh-custom-tools.auto.v1` | 自动发现的按钮项 |
| `dsh-custom-tools.known.v1` | 已知开关的增删记录 |
| `dsh-custom-tools.observed.v1` | 已识别开关项清单 |

## 兼容性与已知限制（重要）

- 本项目是**非官方社区插件**，与 DeepSeek 官方无关。
- 已适配 **DSH 0.3.0-rc.2 ～ 0.4.x（含 v0.4.0-rc.1）**；`package.json` 与插件索引的 `engines.dsh` 均为 `>=0.3.0-rc.2 <0.5.0-0`。
- 通过 DSH 内部的 `window.__ModuleLoader__` 加载，并注入 `@deepseek-ai/dsh-client-ui-plugin-manager`；部分按钮选择器依赖具体版本的 `aria-label` 与 CSS 类名（如 `iWlSmW_trigger`、`dvi-btn` 等）。**DSH 升级后可能失效**，届时可在「自定义补充」里更新 CSS 选择器，或等待本项目适配。
- 自动发现依据按钮的 `aria-label` / `title` / 稳定 `data-*` 属性；若某按钮没有任何可识别文本或属性，无法自动发现，需要手动补充选择器。
- 仅面向 DSH **Web 端**。

## 卸载

在 DSH 插件管理中停用/删除本插件即可，相关开关配置会自动清空。若需手动清理，可在浏览器控制台执行：

```js
localStorage.removeItem('dsh-custom-tools.visibility.v1')
localStorage.removeItem('dsh-custom-tools.custom.v1')
localStorage.removeItem('dsh-custom-tools.auto.v1')
localStorage.removeItem('dsh-custom-tools.known.v1')
localStorage.removeItem('dsh-custom-tools.observed.v1')
```

## 文件结构

```
dsh-custom-tools/
├── index.js                 # Host 侧入口（空实现，保证 bundle 正常加载）
├── client.js                # 客户端实现：扫描、开关、注入隐藏样式、设置面板
├── cordis.patch.yml         # Cordis 服务声明
├── package.json             # 包元数据与 DSH bundle 声明
├── icon.svg                 # 插件图标
├── locale/
│   ├── zh.json              # 中文文案
│   └── en.json              # 英文文案
├── docs/DETAIL.md           # 详细说明
└── LICENSE                  # MIT 许可
```

## 常见问题

**Q：勾选/取消勾选后按钮没变化？**
A：先点「重新扫描」；如果新按钮没有被识别，在「自定义补充」里填写它的 CSS 选择器。也可以按 F12 检查该按钮是否被其他样式覆盖。

**Q：刷新后设置丢失了？**
A：设置按浏览器 + 站点域名存于 `localStorage`，换浏览器、换端口或无痕模式会是独立的一份。

**Q：会不会影响正常使用？**
A：不会，只注入 `display: none !important` 隐藏按钮，不修改任何业务逻辑。

## 许可

[MIT](./LICENSE) · 欢迎 Issue 与 PR。

## 发布到 DSH「发现」插件市场（维护者参考）

DSH（0.3.x / 0.4.x）**不内置官方市场**，也没有提交审核入口；「发现」页由用户自行添加的**插件索引**（`index.json`）驱动。要让大家在「发现」里搜到本插件：

1. 把本目录作为公开 GitHub 仓库发布，并打一个版本标签（例如 `v1.0.0`），记下对应提交的 **40 位 SHA**。
2. 在 GitHub 仓库开启 **Settings → Pages**，根目录放一个 `index.json`：

   ```json
   {
     "format": 1,
      "title": { "en": "My DSH plugins", "zh": "我的 DSH 插件" },
      "plugins": [
        {
          "name": "dsh-custom-tools",
          "title": { "en": "Toolbar capability switches", "zh": "工具栏能力开关" },
          "description": "Hide toggled-off composer toolbar buttons.",
          "icon": "icon.svg",
          "author": "cardinfo",
          "homepage": "https://github.com/cardinfo/dsh-custom-tools#readme",
          "repository": { "url": "https://github.com/cardinfo/dsh-custom-tools" },
          "versions": [
            {
              "version": "1.0.0",
              "publishTimestamp": 1798126600,
              "source": {
                "type": "git",
                "url": "https://github.com/cardinfo/dsh-custom-tools",
                "commit": "<40 位提交 SHA>"
              },
               "engines": { "dsh": ">=0.3.0-rc.2 <0.5.0-0" }
            }
          ]
        }
      ]
    }
    ```

    `publishTimestamp` 为 Unix 秒；`icon` 相对 `index.json` 解析，因此把 `icon.svg` 与 `index.json` 放同一目录。也可用 DSH 源码中的 `@deepseek-ai/dsh-plugin-market-generator` 从仓库列表自动生成索引。
3. 使用者在 DSH 中打开 **插件 → 实验性插件 → 自定义插件索引**（`@deepseek-ai/dsh-experimental-plugin-market-bundle`），再点 **发现 → 添加索引源**，填入 `https://cardinfo.github.io/dsh-custom-tools/index.json` 即可搜索安装。

> 索引是第三方内容，DSH 只校验格式、不验证声明；使用者应只添加信任的索引源，并在安装确认框核对仓库与提交。若要把插件发布到 npm，直接执行 `npm publish`，索引中改用 `source: { "type": "npm" }`。
