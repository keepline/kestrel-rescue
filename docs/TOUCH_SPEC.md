# 触屏摇杆与按键操作 Spec（GB-43 增强，交给 Codex）

Rayu 在手机上试玩 https://keepline.github.io/kestrel-rescue/ 后要求「加上摇杆和按键操作」。当前只有键盘和鼠标操作。请为触屏（手机/平板）以及桌面鼠标新增虚拟摇杆与屏幕按键。

## 0. 必须保留
- **桌面键盘操作完整保留**，行为不变：WASD/方向键飞行、Q/E 升降、Space 开火（按住连发）、鼠标左键点击地面瞄准开火、1/2/3 地貌、V 切片、P 巡航、H 提示。
- 现有 URL 参数行为保持：`?biome=`、`?slice=1`、`?clean=1`、`?demo=1`、`?t=`、`?boom=1`。**`?clean=1` 时隐藏全部 UI**（提示、摇杆、按钮、收起控件），用于干净截屏。
- 渲染管线、视觉效果不变。

## 1. 左下角虚拟摇杆
- 位于左下角（考虑 `env(safe-area-inset-*)`）。
- 使用 **Pointer Events** 实现，支持多点触控和**鼠标拖拽**；用 `setPointerCapture` 跟踪自己的 pointerId，与右侧按键同时按下互不冲突。
- **死区**（如半径的 ~12%）、**最大半径限制**（摇杆头不超出底座）、松手**回中**（可平滑回弹）。
- 输出**平滑归一化方向向量** (x, y)，长度 0..1：死区内为 0，死区外线性重映射到 0..1，再按拖动距离缩放速度。方向与屏幕一致（上 = 前进，与 W 相同）。
- 摇杆输入要**接管控制**（与按键一样从 launch/demo 切到 pilot）。
- 与键盘同时使用时，取两者合成向量并限制长度 ≤ 1。

## 2. 右侧功能按键
像素风、半透明、配色贴合游戏（钢青 #1f323b/#3a4350、浅灰高光、珊瑚红/信号橙 #f65b43 点缀），不遮挡画面中央的战机。所有现有玩法交互在触屏上都要有对应按键：
- **BOOM / 开火**（= Space，按下开火，按住连发）
- **SLICE 切片**（= V），激活时高亮
- **UP / DOWN 升降**（= E / Q，按住持续升降）
- **AUTO 巡航**（= P），巡航中高亮
- **HINT 提示**（= H）可做成小按钮
- **地貌切换 草 / 沙 / 雪**（= 1 / 2 / 3）紧凑切换按钮组，当前地貌高亮
- 按钮用 Pointer Events（touch + mouse），`pointerdown`/`pointerup`/`pointercancel` 正确处理按住状态，按钮上的触摸不能触发画布的开火。按钮按下时要有视觉反馈。
- 建议把屏幕按钮映射为与键盘相同的 code（如给 `held` 加/删 `Space`、`KeyE`、`KeyQ`，调用 `press('KeyV')` 等），复用现有逻辑。

## 3. 默认可见性与收起
- 摇杆与按键**默认可见**（手机和桌面打开都能立刻看到并使用）。
- 右上角（或角落）放一个极小的收起/显示控件按钮，切换显示/隐藏摇杆与按键。

## 4. 移动端适配
- `index.html` viewport 改为 `width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover`；加 `apple-mobile-web-app-capable` 等合适的 meta。
- CSS：`html, body { touch-action: none; overscroll-behavior: none; }`、`-webkit-user-select: none; user-select: none;`、`-webkit-touch-callout: none;`、`-webkit-tap-highlight-color: transparent;`，防止 iPhone Safari / 微信内置浏览器误触缩放、滚动或弹出文本选择框。
- 阻止双击缩放、双指捏合、长按菜单、页面滚动。
- **横屏与竖屏**都要布局合理：`384×216` 像素画布保持**整数倍最近邻缩放**且清晰；按钮不遮住画面中央主体。
  - 横屏：摇杆左下、按钮右下，尽量落在画布两侧或下缘。
  - 竖屏：整数倍缩放后画布上下会有留白，可把摇杆放在下方留白左侧、按钮放在下方留白右侧（如果下方留白足够）；若空间不够则缩小按钮但保持可点（≥ 40px）。
  - 注意现有 `scaleFor` 在竖屏可能因宽度/216 得 1× 或更小……请确认竖屏下缩放仍为整数且尽量大（例如竖屏时允许按宽度 384 计算得到 1×，这是允许的）。
- 监听 `resize` / `orientationchange` / `visualViewport` 重新布局。

## 5. 测试（Vitest）
- 补充单测：摇杆向量计算（死区内为 0、死区外线性重映射、最大半径限制长度 ≤ 1、方向正确）、摇杆与键盘合成、触屏按钮到键盘 code 的映射（BOOM→Space、SLICE→V、UP→E、DOWN→Q、草/沙/雪→Digit1/2/3、AUTO→P）、URL `clean=1` 隐藏 UI 的判定。把可测试逻辑放到不依赖 DOM 的纯 TS 模块。

## 6. 收尾
- 运行 `pnpm typecheck`、`pnpm test`、`pnpm build` 直到全部通过。
- 更新 README 的操作说明，加入触屏摇杆与按键。
- 可用 Playwright 截图自检横屏/竖屏布局。
- 不要删除 `pnpm-lock.yaml`，不要 git commit。
- 最后用简短中文总结：新增内容、按键布局、测试结果、已知限制。
