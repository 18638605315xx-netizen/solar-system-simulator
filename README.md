# 天枢

三维太阳系模拟器（React、TanStack Start、Three.js）。

仓库：https://github.com/18638605315xx-netizen/solar-system-simulator

## 运行

```bash
npm install
npm run dev
```

开发服务器：http://127.0.0.1:8080

## 仓库里有什么

- 完整 TypeScript / React 源码：`src/`、`scripts/`、`server/`、`package.json`。
- 太阳系场景在 `src/components/solar` 与 `src/lib/solar`（含界面 `hud.tsx` 和天体目录 `bodies.ts`）。
- 未纳入：`node_modules`、`dist`、`.git`、`.env`。

## 资源

行星贴图、航天器 GLB、星空、近地天体网格和音频在 `public/__cursor/assets/` 下的 `planets`、`craft`、`sky`、`neo`、`audio`，移动端缩小图在 `public/__cursor/assets/m`。这些文件从已发布站点 https://topaz-urban-umbra-tiger.grok.me 取回。该目录不进入主发布包，由应用资源目录单独提供，页面按 `/__cursor/assets/...` 加载。
