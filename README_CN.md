# 管腔器械清理训练程序（Meta Quest 3S / WebXR）

这是一个可在 Meta Quest 3S 的 Quest Browser 中运行的 WebXR 原型，用于演示“管腔器械清理”的 VR 培训流程。它包含：

- VR 手柄射线交互：选择注射器、管腔刷、水枪、酶洗槽、超声机、气枪、检查灯等工具。
- 管腔模型操作：对准透明管腔并按住扳机，按步骤完成冲洗、刷洗、漂洗和干燥训练。
- 中文 VR 面板：显示当前步骤、工具要求、风险提示、得分和进度。
- 错误反馈：工具选择错误、目标未对准、过早确认会扣分并记录。
- 训练记录导出：导出 JSON，方便后续接入 LMS、院内培训系统或考核表。

> 医疗安全说明：本项目是培训软件原型，不是临床清洗消毒规范。真实流程、工具、刷径、清洗剂浓度、水温、时间、水质、设备参数和质控要求，必须按器械厂家 IFU、本院 SOP、感染控制制度和当地监管要求执行。

## 目录结构

```text
LumenCleanerQuestWebXR/
  data/procedure.zh-CN.json   # 流程步骤，可按本院 SOP 修改
  src/main.js                 # Three.js / WebXR 训练逻辑
  src/styles.css              # 桌面端状态面板样式
  index.html                  # 入口页面
  package.json                # 开发和构建命令
```

## 在电脑上预览

需要 Node.js 18 或更高版本。

```bash
cd /Users/cuixiansheng/Documents/Codex/2026-04-18-meta-quest-3s-2/LumenCleanerQuestWebXR
npm install
npm run dev
```

浏览器打开终端显示的本地地址，例如 `http://localhost:5173`。桌面预览操作：

- 数字键 `1-8`：选择工具。
- 空格：执行当前步骤。
- Enter 或右侧按钮：确认当前步骤。
- R：重新开始。

如果当前电脑没有 npm，也可以把整个文件夹放到任意静态 Web 服务中运行。`index.html` 已配置 import map，会从 CDN 加载 Three.js；但不要直接双击本地文件打开，因为浏览器通常会拦截 `procedure.zh-CN.json` 的读取。

## 在 Meta Quest 3S 上运行

Quest Browser 进入沉浸式 WebXR 通常需要 HTTPS。推荐两种方式：

1. 正式演示：构建后部署到 HTTPS 静态站点。

```bash
npm run build
```

把 `dist/` 上传到 GitHub Pages、Cloudflare Pages、Netlify、院内 HTTPS Web 服务等。然后在 Quest 3S 的浏览器打开网址，点击“Enter VR / 进入 VR”按钮。

2. 局域网测试：使用 HTTPS 开发服务。

```bash
npm run dev:https
```

让电脑和 Quest 3S 连接同一个 Wi-Fi，在 Quest Browser 访问 `https://电脑局域网IP:5173`。如果浏览器提示证书风险，测试环境可手动继续；正式培训建议使用可信 HTTPS 证书。

## Quest 手柄操作

- 指向工具模型，按扳机：选择工具。
- 指向透明管腔模型，按住扳机：执行冲洗、刷洗、漂洗、干燥等计时步骤。
- 指向绿色“确认”球，按扳机：完成需要确认的步骤。
- 训练完成后，在电脑端或浏览器面板中点击“导出训练记录”获取 JSON。

## 修改清理流程

编辑 `data/procedure.zh-CN.json`。每个步骤支持这些字段：

```json
{
  "id": "brush_lumen",
  "title": "匹配刷径刷洗管腔",
  "instruction": "选择管腔刷，沿同一方向完全通过管腔。",
  "requiredTool": "brush",
  "requiredTarget": "lumen",
  "minSeconds": 8,
  "successCriteria": "刷洗覆盖全长。",
  "riskNote": "刷径必须匹配 IFU 推荐规格。"
}
```

`requiredTool` 可用值：

- `none`
- `syringe`
- `brush`
- `waterJet`
- `enzymeBath`
- `ultrasonic`
- `airGun`
- `inspectionLight`

`requiredTarget` 可用值：

- `lumen`：必须对准管腔模型并按住扳机。
- `confirm`：必须触发确认。
- `none`：选择正确工具后按住扳机即可计时。

## 后续升级建议

- 替换真实 3D 模型：把当前程序生成的管腔与工具模型替换为 GLB/GLTF 资产。
- 加入考核规则：把错误类型、扣分、关键步骤“一票否决”写入 JSON 或后台接口。
- 增加多人教学：加入 WebSocket 或 WebRTC，让教师端实时查看学员步骤。
- 接入院内记录：把 `buildLog()` 生成的 JSON 发送到 LMS、数据库或质控系统。
- 原生 APK 版本：使用 Unity 2022.3.15f1+ 或 Unity 6.1+，启用 Android Build Support、OpenXR 和 Meta XR 相关功能，再把本项目的流程 JSON 与状态机迁移成 C# 脚本。

## 文件入口

主要逻辑在：

```text
/Users/cuixiansheng/Documents/Codex/2026-04-18-meta-quest-3s-2/LumenCleanerQuestWebXR/src/main.js
```

流程配置在：

```text
/Users/cuixiansheng/Documents/Codex/2026-04-18-meta-quest-3s-2/LumenCleanerQuestWebXR/data/procedure.zh-CN.json
```
