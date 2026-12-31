# Breeze-plugin-Suwayomi

Breeze 插件：连接自托管的 [Suwayomi-Server](https://github.com/Suwayomi/Suwayomi-Server)，在 Breeze 中搜索、收藏并阅读 Suwayomi 中的漫画。

- GitHub 仓库：[h-lyf/Breeze-plugin-Suwayomi](https://github.com/h-lyf/Breeze-plugin-Suwayomi)
- 开发版下载：[Development Build](https://github.com/h-lyf/Breeze-plugin-Suwayomi/releases/tag/dev)
- 插件包标识：`breeze-plugin-suwayomi`

## 功能

- **漫画搜索**：按配置的一个或多个 Suwayomi 漫画源搜索；漫画源 ID 留空时自动获取服务器中的漫画源并搜索全部源。
- **多源容错**：多个漫画源分别请求，单个源搜索失败时仍会返回其他成功源的结果；只有全部源都失败时才报告整体错误。
- **漫画详情**：展示封面、作者、画师、简介、标签、状态和章节列表。
- **首次打开自动初始化**：搜索结果对应的漫画尚未初始化时，尝试让 Suwayomi 获取漫画详情和章节，再读取最新资料。
- **章节阅读**：获取章节页列表和图片，在 Breeze 中阅读。
- **阅读状态读取**：读取 Suwayomi 返回的章节已读状态及最后阅读页。
- **云收藏同步**：在 Breeze 中添加云收藏时，将漫画加入 Suwayomi 书架；取消收藏时将漫画从 Suwayomi 书架移除。
- **Suwayomi 书架页面**：通过插件云收藏页面查看 Suwayomi 书架中的漫画。
- **连接测试**：在插件能力入口测试服务器连接，并查看服务器返回的漫画源。

> **阅读进度说明：** 当前版本可以读取 Suwayomi 的章节已读状态和最后阅读页，但尚未实现将 Breeze 的阅读进度写回 Suwayomi，因此不是双向阅读进度同步。
>
> **云收藏说明：** 当前支持添加和取消书架收藏；Suwayomi 书架不支持 Breeze 收藏夹之间的移动操作。

## 安装

### 方式一：通过 URL 网络安装（推荐）

可以直接在 Breeze 中使用插件 bundle 地址安装，无需先下载文件：

```text
https://github.com/h-lyf/Breeze-plugin-Suwayomi/releases/download/dev/breeze-plugin-suwayomi.bundle.cjs
```

安装步骤：

1. 打开 Breeze 的「发现」页面。
2. 点击右上角设置，进入「插件商店」。
3. 选择「浏览与安装」→「网络安装」。
4. 将上面的完整 URL 粘贴到输入框中，确认安装。
5. 安装完成后进入插件设置，填写 Suwayomi 服务器地址。

> 这是指向 `dev` 开发版的固定下载地址。每次开发版成功发布后，链接会继续指向更新后的 bundle；开发版属于滚动更新版本，可能包含尚未验证的改动。

### 方式二：从 GitHub Release 下载后安装

1. 打开 [Development Build](https://github.com/h-lyf/Breeze-plugin-Suwayomi/releases/tag/dev)。
2. 下载 `breeze-plugin-suwayomi.bundle.cjs`。
3. 在 Breeze 的插件商店中选择本地安装，并选择下载的 bundle 文件。
4. 安装完成后进入插件设置，填写 Suwayomi 服务器地址。

安装完成后，确保 Breeze 所在设备可以访问 Suwayomi-Server。

## 设置

### 服务器地址

填写 Suwayomi-Server 的基础地址，不要在末尾添加 `/api/graphql`。

| 使用场景 | 地址示例 |
| --- | --- |
| Breeze 与 Suwayomi 在同一台设备 | `http://127.0.0.1:4567` |
| 其他设备通过局域网访问 Suwayomi | `http://设备局域网 IP:4567` |
| 局域网地址示例 | `http://10.0.1.2:4567` |

请确保运行 Breeze 的设备能够访问该地址，并且 Suwayomi 服务端允许来自该设备的连接。

### 用户名和密码

如果 Suwayomi 启用了 HTTP Basic 认证，在设置中填写用户名和密码；未启用认证时留空即可。

### 漫画源 ID

- **留空**：自动获取服务器中的漫画源，并搜索所有源。
- **填写一个 ID**：只搜索指定漫画源。
- **填写多个 ID**：搜索指定的多个漫画源。

多个 ID 可以使用英文逗号、中文逗号、分号或空格分隔，例如：

```text
6286738698187452081, 1234567890123456789
```

漫画源 ID 可在 Suwayomi 的漫画源列表中查看，也可以使用插件的“测试 Suwayomi 连接”能力查看服务器返回的源列表。

## 云收藏行为

| Breeze 操作 | Suwayomi 行为 |
| --- | --- |
| 添加云收藏 | 将对应漫画设置为已加入书架（`inLibrary: true`） |
| 取消云收藏 | 将对应漫画设置为未加入书架（`inLibrary: false`） |
| 查看插件云收藏页面 | 分页读取 Suwayomi 书架中的漫画 |

云收藏操作通过 Suwayomi GraphQL API 更新书架状态。漫画必须已经存在于 Suwayomi 数据库中，插件使用 Suwayomi 漫画 ID 对应漫画。

## 首次打开漫画详情

Suwayomi 搜索源返回的漫画记录不一定已经包含完整详情和章节。插件打开详情时会先检查漫画的 `initialized` 状态；如果尚未初始化，会调用 Suwayomi 的 `fetchMangaAndChapters` 获取详情和章节，然后重新读取漫画资料。

该初始化操作受 Suwayomi 服务端权限配置影响。如果服务端拒绝该 GraphQL mutation，请检查 Suwayomi 的认证和权限设置，并确认当前账户允许执行漫画抓取操作。

## API 使用

插件通过 Suwayomi GraphQL API 与服务端交互：

- GraphQL 地址：`POST /api/graphql`
- 搜索漫画：`fetchSourceManga`
- 查询漫画、章节：`manga`
- 初始化漫画和章节：`fetchMangaAndChapters`
- 获取章节页列表：`fetchChapterPages`
- 更新书架状态：`updateManga`
- 查询漫画源：`sources`

封面和章节图片使用 Suwayomi REST API 或 GraphQL 返回的图片路径：

- 漫画封面：`/api/v1/manga/{mangaId}/thumbnail`
- 章节图片：使用 `fetchChapterPages` 返回的页面路径。

## 项目生成说明

**本插件的全部项目内容均由 ChatGPT 生成。** 包括插件源代码、构建与发布配置，以及 README 等项目文档。项目需求和功能方向由使用者提出，再由 ChatGPT 根据需求编写和修改实现。

## 本地构建

环境要求：

- Node.js 22 或更高版本
- pnpm 10 或更高版本

执行：

```bash
pnpm install
pnpm build
```

构建流程会先执行 TypeScript 类型检查，再生成 `manifest.json` 并打包插件。主要产物：

- `manifest.json`
- `dist/breeze-plugin-suwayomi.bundle.cjs`

## 开发版发布

推送到 `main` 分支后，GitHub Actions 会自动：

1. 安装依赖并执行完整构建。
2. 将固定的 `dev` 标签移动到最新提交。
3. 创建或更新名为 **Development Build** 的 GitHub 预发布版本。
4. 替换 Release 中的 `manifest.json` 和插件 bundle 附件。

构建状态可在 [GitHub Actions](https://github.com/h-lyf/Breeze-plugin-Suwayomi/actions) 查看。
