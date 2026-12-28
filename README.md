# 日轨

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

## 仓库里还没有什么

`public/` 下的行星贴图、航天器 GLB、星空和音频大约 60MB，是二进制。当前 GitHub 接口按纯文本写入会破坏这些字节，因此还没有放进仓库。

`scripts/restore-assets.mjs` 已在仓库里，但 `vendor/assets/` 分片还没推送。现在运行它会失败。克隆后要看到贴图和模型，需要自己把 `public/planets`、`public/craft`、`public/sky`、`public/neo`、`public/audio` 放回去。
