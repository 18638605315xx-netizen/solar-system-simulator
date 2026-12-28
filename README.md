# 日轨

三维太阳系模拟器（React、TanStack Start、Three.js）。

## 本地运行

```bash
npm install
node scripts/restore-assets.mjs
npm run dev
```

开发服务器：<http://127.0.0.1:8080>

## 说明

- 源码在 `src/`，太阳系场景在 `src/components/solar` 与 `src/lib/solar`。
- 贴图、星空和航天器模型在 `public/`。
- 不要提交 `node_modules`、`dist`、`.env`。

## 恢复二进制资源

`public/` 下的贴图、星空、音频和航天器模型（png、jpg、glb、bin、mp3、ogg 等）体积较大，仓库中以 ASCII Base64 分片保存在 `vendor/assets/chunks/`，清单为 `vendor/assets/manifest.json`（原始相对路径 → 有序分片）。这样可以避免二进制字节在以纯文本推送时被破坏。

克隆后在仓库根目录执行：

```bash
node scripts/restore-assets.mjs
```

脚本会按清单拼接分片、Base64 解码，并写回原来的 `public/` 路径（自动创建目录），从而恢复贴图、星空和航天器模型。
