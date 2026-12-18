# Ego Lite 真实产品登录后深层采图与扒壳指南（v4）

> **v4 硬规定：严禁只抓一张登录页（邮箱/密码表单）就充当全片的“真实产品铁证”！** 观众想看的是产品真正跑起来的核心画布、任务流、弹窗与协作信箱。本指南规范如何通过 `scripts/ego_extract_product.mjs` 驱动 **Ego Lite（`ego-browser`）** 完成**登录后深层工作台多视图采集**，并遵守完事即退出浏览器的资源释放约定。

---

## 一、核心原则：为什么必须「深层工作台采图」？

在 v4 的 **「界面内部微距穿行（Inside-the-UI Camera Travel）」** 架构中，真实高清截图不再只是斜着摆 1 秒的装饰品，而是直接作为 `createWorkspaceMacroStage` 的舞台底座：
1. **真实工作台全景图（`01_workspace_main.png`）**：登录后产品最核心的画布/看板/聊天区，用于镜头 `2.2×` 贴脸微距特写 → `1.0×` 拉远露全局上下文；
2. **核心交互状态图（`02_workspace_detail.png` / `03_workspace_inbox.png`）**：点击菜单、展开侧栏、切到协作信箱/数据视图后抓拍的高清画面，既能做实时框选（`boxSelect`），又能直接喂给片尾 `buildVisualCallbackWall` 当真实视觉回收缩略图；
3. **品牌基因与 Chrome 锚点（`product-truth.json`）**：精确提取真实色板、圆角、矢量 Logo `<svg>`、侧边栏图标与顶栏操作文案。

---

## 二、登录后多视图采图剧本（`walkthrough` 模式 · 推荐默认）

当产品已有登录态（Ego Lite 共享用户真实会话）或提供公开演示账号（如页面明确标出的 demo 账号）时，编写 `02-原始素材/capture-plan.json`：

```json
{
  "productName": "Acme",
  "baseUrl": "https://app.example.com/",
  "spaceName": "pv-capture-demo",
  "viewport": { "width": 1440, "height": 900 },
  "cleanCss": true,
  "allowDemoLogin": true,
  "steps": [
    {
      "id": "open_app",
      "action": "goto",
      "url": "https://app.example.com/",
      "waitMs": 2200,
      "skipAuthHandoff": true
    },
    {
      "id": "click_enter_workspace",
      "action": "click",
      "selector": "button:has-text('进入工作台')",
      "label": "enter demo workspace",
      "optional": true,
      "waitMs": 2800
    },
    {
      "id": "workspace_main",
      "action": "snapshot",
      "extractTokens": true,
      "screenshot": "01_workspace_main.png",
      "kind": "workspace"
    },
    {
      "id": "open_inbox",
      "action": "click",
      "selector": "text=信箱",
      "label": "open team inbox view",
      "optional": true,
      "waitMs": 1500,
      "screenshot": "02_workspace_inbox.png",
      "kind": "workspace"
    }
  ]
}
```

### v4 新增剧本能力
- `viewport`：可选设置统一高清视口比例（如 `1440×900` 或 `1600×900` 16:9，避免截图被裁切变形）；
- `optional: true`：当某一步（如登录按钮）在已登录态下不存在时优雅跳过而不中断后续采图；
- `skipAuthHandoff: true`：仅在页面自带公开演示账号且剧本显式配置了登录点击步骤时跳过自动中断（**严禁用于绕过未知密码、权限或 CAPTCHA**！）；
- `kind: "workspace" | "dialog" | "dashboard" | "login"`：标注每张截图语义，供 `validate_beat_sheet.py` 校验是否成功拿到登录后的真实工作台画面。

运行命令：
```bash
node .agents/skills/product-launch-pv/scripts/ego_extract_product.mjs walkthrough \
  --plan projects/<项目名>/.../02-原始素材/capture-plan.json \
  --out projects/<项目名>/.../02-原始素材 \
  --quit-ego
```

---

## 三、登录态、安全红线与浏览器资源释放规范

1. **严禁绕过认证或验证码**：遇到需要用户个人密码、SSO、2FA 或 CAPTCHA 时，脚本自动调用 `await task.handOff()` 交给用户手工登录，完成后传入 `--space-id <ID>` 续跑；绝不猜测密码，绝不绕过验证码。
2. **统一使用 Ego Lite**：优先本地驱动 `/Applications/ego lite.app`；若当前处于无 Aqua GUI 的 SSH Background 会话，可传入 `--remote <gui-host>` 远程驱动登录态 Ego Lite 并自动 `rsync` 回收截图与清理远端临时目录。
3. **采集完立刻释放资源**：脚本 `finally` 块强制 `await task.finish({ keep: [] })`，加 `--quit-ego` 退出 Ego Lite 应用，确认无常驻 Helper 残留。
