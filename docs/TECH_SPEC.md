# Kestrel Rescue · 技术规格（TECH_SPEC）

## 1. 技术栈

- 作者侧：Rayu-Working 本地 **ChatGPT Codex CLI**（GPT-6.3 Astra）。参考演示作者使用「Codex 6.3 Astra + Gemini 4 Neon，Python + 原生 JavaScript」，不是独立引擎。
- 运行时：**Vite + TypeScript + Canvas2D（软件光栅）**，Vitest 单测。
- 发布：GitHub Pages，`base: '/kestrel-rescue/'`。
- 参考（MIT）：`tools/refs/sprite-stacking`（四视图切片、共享深度缓冲、材质高光、Bayer 抖动、旋翼下洗），`tools/refs/living-ascii`（高密度定向草丝与共享朝向风场思路）。

## 2. 渲染管线

```
逻辑缓冲 384×216
  color  Uint32Array   （ABGR 小端）
  depth  Float32Array  （共享深度，越大越近）
   │  地表（草/沙/雪/水） → 地面阴影 → 粒子/碎屑/烟 → 切片战机 → 火光
   ▼
5× 最近邻整数放大 → 全屏 Canvas（居中，黑边）
```

- **深度公式**：`depth = y * cos(E) + z * sin(E)`（E 为相机俯角）。所有物体、碎屑、尘雾、黑烟都按真实物理深度写入，**不加正偏置**，保证烟尘不会飘在座舱盖上方。
- **切片战机**：多关节部件（机身、左右翼尖倾转短舱、左右反向旋翼、机炮）。每个部件为体素切片，逐像素逆向映射（屏幕像素 → 部件局部体素），取最靠前体素写入共享深度；逐体素由邻域高度差求动态法线，按材质（玻璃 / 金属 / 缎面涂装）计算高光；地面投影随高度缩放与偏移。
- **切片展开**：按 `V` 时层间距从 1× 平滑过渡到 **2.15×**，直接露出各层 2D 切片。
- **风场表面**：草丝为多段折线（根固定、尖端滞后），方向 = 风场向量 + 自身相位；相邻草丝成簇明暗分组。

## 3. 防翻车细节

1. 下洗碎屑 / 尘雾 / 黑烟严格按 `y*cosE + z*sinE` 写入共享深度，不加正偏置。
2. 爆炸火光不做纯白加算：`V = m / (1 + 0.68 * m)` 柔压高光，配合世界锁定 `4×4 Bayer` 抖动，让迎火草尖呈暖金同时保住根部深色。
3. 抖动图案锁定世界坐标（不随时间或屏幕滚动跳变），避免闪烁与 H.264 糊化。

## 4. 目录结构（目标）

```
kestrel-rescue/
  index.html
  package.json / vite.config.ts / tsconfig.json
  src/
    main.ts
    core/        # 缓冲、深度、投影、Bayer、颜色工具
    render/      # 切片战机、粒子、火光
    wind/        # 统一向量风场
    biomes/      # grass / desert / arctic + 色板
    game/        # 状态机、输入、演示模式
  tests/         # Vitest
  docs/          # GDD / TECH_SPEC / PALETTE
  tools/refs/    # MIT 参考源码
```

## 5. 验收

- `pnpm typecheck`、`pnpm build`、`pnpm test` 全部通过。
- Playwright 预览构建产物：控制台 0 报错、0 404。
- 截图：草地双风眼、切片展开 + 爆炸、沙漠沙尘涡旋、极地雪粉露蓝冰。
