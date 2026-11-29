# 回潮线

《回潮线》是原创横版动作闯关游戏。回收员用钩索跨过旧港的断桥，冲过巡逻机，拿到动力芯后赶往撤离点。涨潮会淹没低位路线，电能碎片则是可以重复挑战的收集目标。

[浏览器试玩](https://fate788.github.io/personal-blog/demos/tideline/index.html?v=1.0) · [直达第二关](https://fate788.github.io/personal-blog/demos/tideline/index.html?v=1.0&stage=2) · [作品页](https://fate788.github.io/personal-blog/projects/tideline/index.html)

![回潮线实机截图](docs/preview.webp)

## 操作

| 动作 | 键鼠 | 触屏 |
| --- | --- | --- |
| 移动 | A/D 或左右方向键 | 左侧方向键 |
| 跳跃 | 空格、上方向键或 W | 跳跃 |
| 钩索 | J | 钩索 |
| 冲刺 | K | 冲刺 |
| 暂停、重开 | Esc、R | 顶栏按钮 |

关卡有检查点，可以在失误后继续。本地记录分别保存最快通关时间和最多碎片数。两关都可从关卡菜单直接挑战。

## 构建与测试

需要 Node.js 22 或更新版本，无额外依赖。

```sh
npm test
npm run build
```

双击 `dist/index.html` 试玩，场景图片位于同目录下的 `media`。程序按固定时间步更新动作和碰撞，Canvas 绘制独立于关卡与规则。测试覆盖跳跃、钩索跨沟、冲刺击破、撤离门槛、涨潮、检查点恢复和两关通关。

港区远景是为此游戏生成的插画。场景几何、角色、动作、关卡和视觉特效均为项目制作。游戏可静音体验。
