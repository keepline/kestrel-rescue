# Kestrel Rescue · 风眼营救

在前哨草坡、荒漠哨站和极地雷达站之间试飞双倾转旋翼无人机。等它自动升空后，试着贴近溪面悬停，再按住 E 拉高。草丝、波纹和扬尘会随两侧旋翼的下洗变化。

[GitHub Pages 预定地址](https://keepline.github.io/kestrel-rescue/) · [草地双风眼](screenshots/grass.png) · [切片与爆炸](screenshots/slice-boom.png) · [沙漠](screenshots/desert.png) · [极地](screenshots/arctic.png)

![草地低空悬停](screenshots/grass.png)

## 本地运行

使用 Node.js 22.12+ 或 24 LTS 和 pnpm。本地验证使用 Node.js 24.12 与 pnpm 11。

```sh
pnpm install
pnpm dev
```

打开 [本地开发页](http://localhost:5173/kestrel-rescue/)。如果端口已占用，使用 Vite 输出的地址。生产构建的资源基路径为 `/kestrel-rescue/`。

| 命令 | 功能 |
| --- | --- |
| `pnpm typecheck` | 使用严格模式检查源码和测试 |
| `pnpm test` | 运行 Vitest，包括风场、投影、光照、飞行状态及整帧渲染 |
| `pnpm build` | 检查类型并生成 `dist/` |
| `pnpm preview` | 在 [本地预览页](http://localhost:4173/kestrel-rescue/) 检查生产构建 |

## 操作

启动后约五秒完成起旋、起飞和低空悬停。拖动摇杆、按飞行键、切换地貌、切片、提示或开火即可接管。若在起飞前接管，按住 UP 或 E 升空。

桌面端默认隐藏摇杆和屏幕操作盘。画面左上角可点选地貌，右上角可切换提示和全屏，底部显示单行快捷键。按 Esc 暂停或继续，暂停时仍可按 F 切换全屏。全屏功能取决于浏览器支持和授权。

触屏端支持多点触控和鼠标操作。左手拖动摇杆，推得越远飞得越快，松手回中。右手可同时按住升降键和 BOOM，或直接点按画面瞄准。右上角的手柄图标可收起或恢复控件，画面大小保持不变。HINT 单独开关提示，留白不足时提示自动隐藏。

竖屏时，地貌、HINT 和手柄按钮在画面上方，摇杆和操作盘在下方。横屏时，左侧栏放地貌和摇杆，右侧栏放 HINT、手柄按钮和操作盘。游戏会避开刘海和底部手势区，在能放下控件的前提下选最大的整数倍率。窄侧栏的操作盘改为两列，BOOM 横跨底行。详见[手机端布局规范](docs/MOBILE_UI_SPEC.md)。

界面跟随浏览器报告的主指针类型切换。可用 [`?touch=1`](http://localhost:5173/kestrel-rescue/?touch=1) 强制显示触屏控件，或用 [`?desktop=1`](http://localhost:5173/kestrel-rescue/?desktop=1) 强制使用桌面界面。两者同时指定时桌面优先。

| 屏幕操作 | 键盘 / 鼠标 | 动作 |
| --- | --- | --- |
| 左下摇杆 | WASD 或方向键 | 向对应方向飞行并转向，可以混合输入 |
| DOWN / UP | Q / E | 按住下降 / 上升，联动短舱角度和转速 |
| BOOM | 空格 | 向机头前方射击，按住连发 |
| 点按画面 | 鼠标左键 | 瞄准地面射击，按住可拖动瞄准并连发 |
| 左上角 草 / 沙 / 雪 | 1 / 2 / 3 | 切换草地 / 沙漠 / 极地 |
| SLICE | V | 将机身切片间距在 1× 和 2.15× 之间平滑切换 |
| H / HINT | H | 隐藏或显示操作提示 |
| AUTO | P | 开启或退出持续自动巡航 |
| — | Esc | 暂停 / 继续（桌面） |
| 右上角全屏图标 | F | 进入 / 退出全屏（桌面） |

[手机横屏](screenshots/touch-landscape.png) · [手机竖屏](screenshots/touch-portrait.png)

## 演示与验收

在页面地址后追加以下参数，可通过 `&` 组合。下列链接使用本地预览端口。

- [草地悬停](http://localhost:4173/kestrel-rescue/?biome=grass&t=4.15&clean=1)
- [切片展开与周期爆炸](http://localhost:4173/kestrel-rescue/?slice=1&boom=1&t=4.15&clean=1)
- [沙尘涡旋](http://localhost:4173/kestrel-rescue/?biome=desert&t=4.15&clean=1)
- [蓝冰与飞雪](http://localhost:4173/kestrel-rescue/?biome=arctic&t=4.15&clean=1)

`t` 指定演示起始秒数，载入后继续播放。加上 `demo=1` 可持续巡航。`clean=1` 强制隐藏全部界面，包括桌面 HUD、暂停面板和触屏控件，方便截取纯净画面。浏览器控制台可读取 `window.__kestrel` 的只读字段，包括地貌、飞行模式、暂停状态、高度、转速、切片开关与间距、草丝数和实时帧率。草丝数按视口内落在陆地上的草根统计，未扣除机体等物体遮挡。

## 实现范围

Phase 0 使用 TypeScript 和 Canvas 2D 软件光栅化。地表、战机和烟尘共享物理深度缓冲。三种地貌共用春风、反向旋翼涡和爆炸冲击波。战机、植被、前哨及特效均由程序生成，运行时无需外部图片、字体或音频。

384×216 逻辑画面按设备像素整数倍最近邻放大并居中，桌面 HUD 同步缩放。1920×1080（DPR 1）为 5×，1440×900 和 1280×720（DPR 1）均为 3×。在 1440×900 的 Retina 屏幕（DPR 2）上，画布为 2880×1800 设备像素，游戏画面放大 7×，占 1344×756 CSS 像素。

调整窗口、旋转设备或切换显示器时会重新计算倍率。最小为 1×，当可用区域不足 384×216 设备像素时，画面边缘会被裁切。

当前版本提供飞行、下洗与开火演示。地表循环铺设，敌方 AI、人员营救流程、关卡结算和音效留待后续阶段。
