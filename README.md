# TOON STRIKE · 玩具镇保卫战

基于 HTML5 Canvas + Three.js 的网页射击小游戏，纯静态资源，双击/静态服务器即可运行，无需构建。

## 运行

方式一：本地静态服务器（推荐）

```bash
node server.mjs
# 打开 http://localhost:5173
```

方式二：Python 静态服务器

```bash
python -m http.server 5173
```

> ES Module 与 importmap 需要通过 HTTP 访问，直接以 `file://` 打开可能被浏览器拦截。

## 操作

- 鼠标移动瞄准，左键射击
- `R` 换弹
- 冲刺、武器切换、金币与连击等机制见游戏内 HUD 提示

## 目录结构

```text
index.html          入口页面与 importmap
css/style.css       界面样式
js/                 游戏逻辑（主循环、敌人、武器、音效、地图等）
vendor/three.module.js  Three.js 运行时单文件（离线可玩，无需 npm install）
server.mjs          本地静态服务器
package.json        依赖声明（three ^0.160.0）
```

## 部署到 GitHub Pages

1. 把本仓库推送到 GitHub。
2. 仓库 → **Settings** → **Pages** → Build and deployment：
   - Source 选 `Deploy from a branch`
   - Branch 选 `main`，目录选 `/ (root)`，保存
3. 等待约 1 分钟，访问 `https://<用户名>.github.io/<仓库名>/` 即可在线游玩。

## 重新获取 Three.js

```bash
npm install
# node_modules/three/build/three.module.js 与 vendor/three.module.js 保持同版本
```

License: ISC
