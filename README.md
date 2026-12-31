# Breeze-plug-Suwayomi

Breeze 插件：连接自托管的 Suwayomi-Server，搜索漫画并在线阅读章节。

## 功能
- 指定 Suwayomi 漫画源 ID 后通过 GraphQL 搜索；源 ID 留空时搜索已加入书架的漫画。
- 展示封面、作者、画师、简介、标签和章节列表。
- 获取章节图片并提供在线阅读快照。
- 读取 Suwayomi 返回的章节已读状态及最后阅读页。
- 可配置服务器地址和可选的 HTTP Basic 用户名、密码。

> 当前版本只读取 Suwayomi 的阅读状态，尚未实现将 Breeze 阅读进度写回 Suwayomi。请勿将“读取进度”理解为双向同步。

## 设置
在 Breeze 插件设置中填写服务器地址：
- 同一台手机访问 Termux Suwayomi：\`http://127.0.0.1:4567\`
- 局域网其他设备访问：\`http://10.0.1.2:4567\`
- 若启用了 Suwayomi 认证，再填写用户名和密码。
- 漫画源 ID 留空时仅搜索书架。填写源 ID 后，使用该源的搜索接口。

## 构建
需要 Node.js 22+、pnpm 10+：
\`\`\`bash
pnpm install
pnpm build
\`\`\`
生成 \`manifest.json\` 和 \`dist/breeze-plugin-suwayomi.bundle.cjs\`。

## API
使用 \`POST /api/graphql\`；章节页列表通过 \`fetchChapterPages\` mutation 获取，图片地址按 Suwayomi 返回的相对路径解析。
