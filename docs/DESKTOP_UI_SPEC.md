# DESKTOP_UI_SPEC · 桌面端界面尺寸与 UI 交互规范化

需求来源：Rayu 2026-12-17 22:33（Asia/Shanghai）：「按照游戏标准规范化界面的尺寸和ui交互，先适配桌面端游戏标准后期再适配手机端」。

本次只做**桌面端**（鼠标 + 键盘、fine pointer）的规范化。手机端布局留到后期，**不得破坏**已经上线的触屏摇杆与屏幕按键。不要开始 Phase 1 战斗/营救，不要加标题画面或新玩法。

## 0. 必须保持不变
- 像素风格：逻辑画布 384×216、最近邻整数倍放大、共享深度缓冲、现有派生调色板。
- 不要把任何 ArtStation 参考图喂给生成流程（#NoAI），不要引入外部图片或字体文件。
- 现有键盘/鼠标操作：WASD/方向键飞行、Q/E 升降、空格开火（按住连发）、鼠标左键点地面瞄准开火、1/2/3 地貌、V 切片、P 巡航、H 提示。
- `?clean=1` 继续隐藏全部 UI（包括新增的桌面 HUD 和暂停层）。
- 触屏端（coarse pointer）的摇杆、BOOM 操作盘、地貌按钮、HINT、收起按钮的现有布局与行为保持不变。
- 现有 40 个 Vitest 测试必须继续通过。不要修改 `pnpm-lock.yaml`，不要 git commit。

## 1. 桌面 / 触屏 UI 模式
新增纯函数（放在不依赖 DOM 的模块，例如 `src/game/input.ts`）：

```ts
export function uiMode(search: string, coarsePointer: boolean): 'desktop' | 'touch'
```

- `?desktop=1` → 强制 desktop；`?touch=1` → 强制 touch（两者同时出现时 desktop 优先）。用于测试与调试。
- 否则 `coarsePointer`（`matchMedia('(pointer: coarse)').matches`）为 true → touch，否则 → desktop。
- 监听 `(pointer: coarse)` 的 change 事件，插拔鼠标/触屏时重新判定。
- 在 `<html>` 或 `<body>` 上设置 `data-ui="desktop"` / `data-ui="touch"`，CSS 据此切换。

**桌面模式**：不显示虚拟摇杆 `#stick`、屏幕操作盘 `.actions`、收起按钮 `#toggle`，也不显示现在那种网页尺寸的地貌大按钮和 HINT 大按钮。
**触屏模式**：保持当前触屏 UI 原样（包括 `pointer: coarse` 下的触屏提示文案）。

## 2. 设备像素整数缩放（Retina 清晰）
当前问题：canvas 后备存储按 CSS 像素设置，`scaleFor` 也按 CSS 像素取整，Retina Mac（dpr 2）上像素会发糊或大小不均。

改为：
- 设 `dpr = window.devicePixelRatio || 1`，视口 CSS 尺寸 `cssW`、`cssH`（沿用 visualViewport 优先）。
- canvas 后备存储：`canvas.width = Math.round(cssW * dpr)`，`canvas.height = Math.round(cssH * dpr)`；canvas 的 CSS 尺寸固定为 `cssW × cssH`（`canvas.style.width/height`）。
- 整数倍率按**设备像素**选取：`zoom = Math.max(1, Math.floor(Math.min(canvas.width / 384, canvas.height / 216)))`。可以新增纯函数 `viewportScale(cssW, cssH, dpr)`，返回 `{ backingW, backingH, zoom, left, top }`，其中 `left/top` 为设备像素下的居中偏移（向下取整）。保留 `scaleFor` 以免破坏现有测试，或让它内部调用新函数（dpr=1）。
- 绘制：把 384×216 缓冲以 `drawImage(buffer, left, top, 384*zoom, 216*zoom)` 画到设备像素坐标，`imageSmoothingEnabled = false`，letterbox 颜色仍为 `#090f14`，保持 16:9 居中。
- 鼠标瞄准换算要改到同一坐标系：`clientX/clientY` 是 CSS 像素，先乘 dpr 得到设备像素，再 `(deviceX - left) / zoom` 得到逻辑坐标。确保点击位置与落点一致。
- `--letterbox` 等触屏布局用到的 CSS 变量继续以 **CSS 像素**表示（`top / dpr`），以免触屏竖屏布局被 dpr 放大。
- 监听 `resize`、`orientationchange`、`visualViewport` resize；dpr 变化（窗口拖到另一块屏幕、浏览器缩放）也要重新计算，可用 `matchMedia(`(resolution: ${dpr}dppx)`)` 监听一次后重挂。
- 期望结果：1920×1080 @ dpr 1 → ×5，铺满窗口；1440×900 @ dpr 1 → ×3（1152×648）；1440×900 @ dpr 2 → 设备像素 2880×1800，×7（2688×1512 设备像素，CSS 1344×756）；1280×720 @ dpr 1 → ×3。每个逻辑像素对应整数个设备像素，像素保持正方形。

## 3. 桌面 HUD 归属于游戏画面
- 桌面 HUD 锚定到缩放后的游戏画面矩形（playfield），而不是窗口四角。
- HUD 以逻辑像素为单位布局，再乘以与画面相同的缩放倍数：例如一个容器宽 384、高 216 逻辑像素，定位到 playfield 左上角，`transform: scale(zoom / dpr)`、`transform-origin: 0 0`。这样 HUD 的 1 个逻辑像素 = 画面的 1 个逻辑像素。
- 沿用现有像素按钮风格（阶梯切角、亮上沿、暗底座、按下态），但按逻辑像素缩小为紧凑尺寸。
- HUD 紧凑地放在画面四角，不遮挡画面中央主体，不在窗口角落漂浮网页尺寸控件。
- 建议布局（可微调，但必须满足以上）：
  - 左上：小型像素地貌指示 `1 草` `2 沙` `3 雪`（每个约 20×9 逻辑像素，当前地貌高亮），可点击切换；看起来是状态指示/小标签，不是手机按钮。
  - 右上：小型 `H` 提示开关、全屏按钮（像素图标），高度约 9 逻辑像素。
  - 左下或下方居中：紧凑键盘提示条，单行，例如 `WASD/方向 飞行 · Q E 升降 · 空格/左键 开火 · 1 2 3 地貌 · V 切片 · P 巡航 · H 提示 · Esc 暂停 · F 全屏`，字高约 5–7 逻辑像素，半透明深色底 `#0b1922a6`。H 可开关。
- 桌面 HUD 的文字可以用等宽字体按逻辑像素缩放；若字体缩放后不够锐利，可以接受，但尺寸必须随整数倍率一起变化。

## 4. 桌面交互
- 键盘和鼠标仍是主要操作，鼠标点击瞄准保持。
- 紧凑键盘提示可用 H 开关（沿用 `game.hints`）。
- 地貌切换保留 1/2/3，HUD 小指示同步高亮。
- **Esc 暂停/继续**：暂停时冻结模拟（不推进 `game.time`、飞行、风场与粒子），画面停在当前帧，画面中央显示像素风「已暂停 · 按 Esc 继续」小面板；继续后恢复。暂停期间按飞行键不移动。不要做标题画面。触屏模式下 Esc 可以同样生效，但不要改变触屏布局。
- **F 全屏**：切换浏览器全屏（Fullscreen API），右上小按钮也可切换；按钮状态随 `fullscreenchange` 更新。浏览器不支持或拒绝时静默忽略，不报错。
- 新增按键不要破坏现有 `commands` 行为；暂停时仍可切换全屏。

## 5. 测试（Vitest）
- `uiMode`：默认 fine → desktop、coarse → touch；`?desktop=1`、`?touch=1` 覆盖；两者同时存在时的优先级。
- 设备像素整数缩放：1920×1080 dpr1 → zoom 5、后备 1920×1080；1440×900 dpr1 → zoom 3；1440×900 dpr2 → 后备 2880×1800、zoom 7；1280×720 dpr1 → zoom 3；dpr 1.25 / 1.5 等小数 dpr 下 backing 为整数且 zoom 为整数；居中偏移正确。
- 桌面与触屏 UI 可见性判定：桌面隐藏摇杆/操作盘/收起按钮，触屏显示；`clean=1` 两种模式都隐藏全部 UI。
- 暂停状态切换（Esc）若抽成纯逻辑，也加测试。

## 6. 收尾
- 运行 `pnpm typecheck`、`pnpm test`、`pnpm build` 直到全部通过。
- 更新 README 操作说明：桌面端不再显示摇杆和屏幕按键（可用 `?touch=1` 强制显示），新增 Esc 暂停、F 全屏，说明 Retina 按设备像素整数缩放。
- 不要删除 `pnpm-lock.yaml`，不要 git commit。
- 最后用简短中文总结：改动内容、桌面 HUD 布局、各分辨率倍率、测试结果、已知限制。
