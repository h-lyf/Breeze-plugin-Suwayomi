import type {
  InfoContract, SearchComicPayload, SearchResultContract, ComicDetailPayload,
  ComicDetailContract, ReadSnapshotPayload, ReadSnapshotContract,
  ChapterPayload, ChapterContentContract, FetchImageBytesPayload,
  SettingChangedPayload, SettingsBundleContract,
  FavoriteWorkflowStartPayload, FavoriteWorkflowContinuePayload, FavoriteWorkflowResult,
  ComicPagedListContract, PluginCloudFavoritePagesBundleContract, PluginHomeTab
} from "breeze-plugin-kit";
import { pluginConfig, runtime } from "breeze-plugin-kit";
import { PLUGIN_ID, DEFAULT_SERVER_URL, asString, asNumber, absoluteUrl, imageItem, metadata } from "./common";
import { buildPluginInfo } from "./get-info";

type Chapter = {
  id: number; url?: string; name?: string; chapterNumber?: number; uploadDate?: number;
  pageCount?: number; isRead?: boolean; lastPageRead?: number; sourceOrder?: number; isDownloaded?: boolean;
};
type Manga = {
  id: number; title: string; url?: string; sourceId?: number; thumbnailUrl?: string; initialized?: boolean;
  author?: string; artist?: string; description?: string; genre?: string[];
  status?: string; inLibrary?: boolean; chapters?: { nodes?: Chapter[] };
};

function settingText(value: unknown, fallback = ""): string {
  if (typeof value === "string") {
    const text = value.trim();
    if (!text) return fallback;
    try {
      const parsed = JSON.parse(text) as unknown;
      if (parsed && typeof parsed === "object" && "value" in parsed) {
        return settingText((parsed as { value?: unknown }).value, fallback);
      }
      if (typeof parsed === "string") return parsed;
    } catch {
      return text;
    }
    return text;
  }
  if (value && typeof value === "object") {
    const wrapped = value as { value?: unknown };
    if ("value" in wrapped) return settingText(wrapped.value, fallback);
    return fallback;
  }
  return value == null ? fallback : String(value);
}

async function readSetting(key: string, fallback: string): Promise<string> {
  const raw = await pluginConfig.load(key, fallback);
  return settingText(raw, fallback);
}
async function config() {
  const serverUrl = (await readSetting("server.url", "")).trim().replace(/\/+$/, "");
  const username = await readSetting("server.username", "");
  const password = await readSetting("server.password", "");
  const sourceIds = (await readSetting("server.sourceId", ""))
    .split(/[，,;；\s]+/)
    .map((id) => id.trim())
    .filter(Boolean);
  if (!serverUrl) throw new Error("请先在插件设置中填写 Suwayomi 服务器地址");
  if (!/^https?:\/\//i.test(serverUrl)) throw new Error("服务器地址必须以 http:// 或 https:// 开头");
  return { serverUrl, username, password, sourceIds };
}
async function gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const cfg = await config();
  const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
  if (cfg.username || cfg.password) headers.authorization = "Basic " + Buffer.from(cfg.username + ":" + cfg.password).toString("base64");
  const response = await fetch(cfg.serverUrl + "/api/graphql", {
    method: "POST", headers, body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error("Suwayomi HTTP " + response.status + " " + response.statusText);
  const body = await response.json() as { data?: T; errors?: Array<{ message?: string }> };
  if (body.errors?.length) throw new Error(body.errors.map((e) => e.message || "GraphQL error").join("; "));
  if (!body.data) throw new Error("Suwayomi GraphQL 未返回 data");
  return body.data;
}
const mangaFields = "id title url sourceId thumbnailUrl initialized author artist description genre status inLibrary";
const chapterFields = "id url name chapterNumber uploadDate pageCount isRead lastPageRead sourceOrder isDownloaded";

async function loadManga(id: string): Promise<Manga> {
  const mangaId = Number(id);
  if (!Number.isSafeInteger(mangaId) || mangaId <= 0) {
    throw new Error("Suwayomi 漫画 ID 无效: " + id);
  }

  const query = "query MangaDetail($id: Int!) { manga(id: $id) { " + mangaFields +
    " chapters { nodes { " + chapterFields + " } } } }";
  const first = await gql<{ manga: Manga | null }>(query, { id: mangaId });
  if (!first.manga) throw new Error("Suwayomi 中找不到漫画: " + id);

  // 搜索结果只建立漫画记录，不保证已经从源站抓取详情和章节。
  // 首次进入详情时主动让 Suwayomi 初始化漫画资料及章节列表。
  if (!first.manga.initialized) {
    await gql<{ fetchMangaAndChapters: { manga: Manga } }>(
      "mutation InitializeManga($input: FetchMangaAndChaptersInput!) { " +
      "fetchMangaAndChapters(input: $input) { manga { id } } }",
      { input: { id: mangaId, fetchManga: true, fetchChapters: true } }
    );
  }

  // 初始化后重新查询，确保 Breeze 拿到的是数据库中最新的漫画资料和章节。
  const refreshed = await gql<{ manga: Manga | null }>(query, { id: mangaId });
  if (!refreshed.manga) throw new Error("Suwayomi 初始化后仍找不到漫画: " + id);
  return refreshed.manga;
}
function listItem(manga: Manga, baseUrl: string) {
  const id = String(manga.id);
  const coverPath = "/api/v1/manga/" + manga.id + "/thumbnail";
  return {
    source: PLUGIN_ID, id, title: manga.title || "未命名漫画",
    subtitle: [manga.author, manga.artist].filter(Boolean).join(" / "),
    finished: String(manga.status ?? "").toLowerCase().includes("completed"),
    likesCount: 0, viewsCount: 0, updatedAt: "",
    cover: imageItem(id, absoluteUrl(baseUrl, coverPath), manga.title || "cover", coverPath, { mangaId: id }),
    metadata: [metadata("author", "作者", manga.author), metadata("artist", "画师", manga.artist), metadata("tags", "标签", manga.genre)],
    raw: manga, extern: { mangaId: id }
  };
}
type CloudFavoritePayload = { page?: number; extern?: Record<string, unknown> };

async function getCloudFavoriteData(payload: CloudFavoritePayload = {}): Promise<ComicPagedListContract> {
  const cfg = await config();
  const page = Math.max(1, asNumber(payload.page, asNumber(payload.extern?.page, 1)));
  const pageSize = 30;
  const offset = (page - 1) * pageSize;
  const data = await gql<{ mangas: { nodes: Manga[]; totalCount: number } }>(
    "query CloudFavoriteMangas($first: Int!, $offset: Int!) { mangas(first: $first, offset: $offset, condition: { inLibrary: true }, orderBy: TITLE, orderByType: ASC) { nodes { " +
    mangaFields + " } totalCount } }",
    { first: pageSize, offset }
  );
  const items = (data.mangas?.nodes ?? []).map((m) => listItem(m, cfg.serverUrl));
  const totalCount = asNumber(data.mangas?.totalCount, items.length);
  return {
    source: PLUGIN_ID,
    extern: payload.extern ?? null,
    scheme: { version: "1.0.0", type: "cloudFavoriteFeed", card: "comicGrid" },
    data: { items, hasReachedMax: offset + items.length >= totalCount }
  } as ComicPagedListContract;
}

async function searchComic(payload: SearchComicPayload = {}): Promise<SearchResultContract> {
  const cfg = await config();
  const page = Math.max(1, asNumber(payload.page, 1));
  const keyword = asString(payload.keyword).trim();
  let mangas: Manga[] = [];
  let hasNextPage = false;
  let sourceIds = cfg.sourceIds;
  if (sourceIds.length === 0) {
    const sourceData = await gql<{ sources: { nodes: Array<{ id: string | number }> } }>(
      "query AllSources { sources(first: 1000) { nodes { id } } }"
    );
    sourceIds = (sourceData.sources?.nodes ?? []).map((source) => String(source.id)).filter(Boolean);
  }

  if (sourceIds.length > 0) {
    // 每个漫画源独立执行：单个源超时、离线或返回 GraphQL 错误，不应中断其他源。
    const uniqueSourceIds = Array.from(new Set(sourceIds));
    const settled = await Promise.allSettled(uniqueSourceIds.map(async (sourceId) => {
      const data = await gql<{ fetchSourceManga: { mangas: Manga[]; hasNextPage: boolean } }>(
        "mutation SearchSource($input: FetchSourceMangaInput!) { fetchSourceManga(input: $input) { mangas { " +
        mangaFields + " } hasNextPage } }",
        { input: { source: sourceId, type: "SEARCH", page, query: keyword } }
      );
      return data.fetchSourceManga ?? { mangas: [], hasNextPage: false };
    }));

    const failedSources: string[] = [];
    let successfulSources = 0;
    const seen = new Set<string>();
    for (let index = 0; index < settled.length; index++) {
      const result = settled[index];
      if (result.status === "rejected") {
        const reason = result.reason instanceof Error ? result.reason.message : String(result.reason ?? "未知错误");
        failedSources.push(uniqueSourceIds[index] + ": " + reason.slice(0, 160));
        continue;
      }
      successfulSources++;
      for (const manga of result.value.mangas ?? []) {
        const key = String(manga.id);
        if (!seen.has(key)) {
          seen.add(key);
          mangas.push(manga);
        }
      }
      hasNextPage = hasNextPage || Boolean(result.value.hasNextPage);
    }

    if (successfulSources === 0 && failedSources.length > 0) {
      throw new Error("所有漫画源均搜索失败。请检查 Suwayomi 源状态或稍后重试。详情：" +
        failedSources.slice(0, 5).join("；"));
    }
  }
  const items = mangas.map((m) => listItem(m, cfg.serverUrl));
  const paging = { page, pages: hasNextPage ? page + 1 : page, total: items.length, hasReachedMax: !hasNextPage };
  return {
    source: PLUGIN_ID, extern: payload.extern ?? null,
    scheme: { version: "1.0.0", type: "searchResult", source: PLUGIN_ID, list: "comicGrid" },
    data: { paging, items }, paging, items
  } as SearchResultContract;
}
async function getComicDetail(payload: ComicDetailPayload = {}): Promise<ComicDetailContract> {
  const cfg = await config();
  const comicId = asString(payload.comicId);
  if (!comicId) throw new Error("comicId 不能为空");
  const manga = await loadManga(comicId);
  const chapters = manga.chapters?.nodes ?? [];
  const series = chapters.map((chapter, index) => ({
    id: String(chapter.id), requestId: String(chapter.id), logicalKey: String(chapter.id),
    storageChapterId: String(chapter.id),
    name: chapter.name || ("第 " + (chapter.chapterNumber ?? index + 1) + " 话"),
    order: asNumber(chapter.sourceOrder, index),
    extern: { chapterId: String(chapter.id), isRead: Boolean(chapter.isRead), lastPageRead: asNumber(chapter.lastPageRead) }
  }));
  const coverPath = "/api/v1/manga/" + manga.id + "/thumbnail";
  const normal = {
    comicInfo: {
      id: comicId, title: manga.title,
      titleMeta: [{ name: "章节数: " + chapters.length, onTap: null, extern: {} }],
      creator: {
        id: "author", name: manga.author || "",
        avatar: imageItem("author", absoluteUrl(cfg.serverUrl, coverPath), "author", coverPath),
        onTap: null, extern: {}
      },
      description: manga.description || "",
      cover: imageItem(comicId, absoluteUrl(cfg.serverUrl, coverPath), manga.title, coverPath),
      metadata: [
        metadata("author", "作者", manga.author), metadata("artist", "画师", manga.artist),
        metadata("tags", "标签", manga.genre), metadata("status", "状态", manga.status)
      ],
      extern: { mangaId: comicId, sourceId: String(manga.sourceId ?? "") }
    },
    eps: series, recommend: [], totalViews: 0, totalLikes: 0, totalComments: 0,
    isFavourite: Boolean(manga.inLibrary), isLiked: false, allowComments: false, allowLike: false,
    allowCollected: true, allowDownload: true, extern: {}
  };
  return {
    source: PLUGIN_ID, comicId, extern: payload.extern ?? null,
    scheme: { version: "1.0.0", type: "comicDetail", source: PLUGIN_ID },
    data: { normal, raw: { comicInfo: manga, series } }
  } as ComicDetailContract;
}
async function fetchPages(chapterId: number) {
  const data = await gql<{ fetchChapterPages: { pages: string[]; chapter: Chapter } }>(
    "mutation FetchPages($input: FetchChapterPagesInput!) { fetchChapterPages(input: $input) { pages chapter { " +
    chapterFields + " } } }",
    { input: { chapterId } }
  );
  return data.fetchChapterPages;
}
async function buildSnapshot(comicId: string, chapterId: string) {
  const cfg = await config();
  const manga = await loadManga(comicId);
  const chapters = manga.chapters?.nodes ?? [];
  const selected = chapters.find((c) => String(c.id) === chapterId);
  if (!selected) throw new Error("找不到章节: " + chapterId);
  const fetched = await fetchPages(selected.id);
  const pages = fetched.pages.map((path, index) => imageItem(
    String(index), absoluteUrl(cfg.serverUrl, path), "第 " + (index + 1) + " 页", path,
    { mangaId: comicId, chapterId }
  ));
  const summaries = chapters.map((c, index) => ({
    id: String(c.id), requestId: String(c.id), logicalKey: String(c.id),
    storageChapterId: String(c.id),
    name: c.name || ("第 " + (c.chapterNumber ?? index + 1) + " 话"),
    order: asNumber(c.sourceOrder, index),
    extern: { isRead: Boolean(c.isRead), lastPageRead: asNumber(c.lastPageRead) }
  }));
  const current = summaries.find((c) => c.id === chapterId);
  if (!current) throw new Error("章节信息缺失");
  return { cfg, manga, pages, summaries, current };
}
async function getChapter(payload: ChapterPayload = {}): Promise<ChapterContentContract> {
  const comicId = asString(payload.comicId);
  const chapterId = asString(payload.chapterId);
  if (!comicId || !chapterId) throw new Error("comicId 和 chapterId 不能为空");
  const result = await buildSnapshot(comicId, chapterId);
  return {
    source: PLUGIN_ID, comicId, chapterId, extern: payload.extern ?? null,
    scheme: { version: "1.0.0", type: "chapterContent", source: PLUGIN_ID },
    data: {
      comic: { id: comicId, source: PLUGIN_ID, title: result.manga.title, extern: { mangaId: comicId } },
      chapter: { ...result.current, pages: result.pages },
      chapters: result.summaries
    }
  } as ChapterContentContract;
}
async function getReadSnapshot(payload: ReadSnapshotPayload = {}): Promise<ReadSnapshotContract> {
  const comicId = asString(payload.comicId);
  const chapterId = asString(payload.chapterId);
  if (!comicId || !chapterId) throw new Error("comicId 和 chapterId 不能为空");
  const result = await buildSnapshot(comicId, chapterId);
  return {
    source: PLUGIN_ID, extern: payload.extern ?? null,
    data: {
      comic: { id: comicId, source: PLUGIN_ID, title: result.manga.title, extern: { mangaId: comicId } },
      chapter: { ...result.current, pages: result.pages },
      chapters: result.summaries.map((c) => ({ id: c.id, name: c.name, order: c.order, extern: c.extern }))
    }
  } as ReadSnapshotContract;
}
async function fetchImageBytes(payload: FetchImageBytesPayload = {}): Promise<Uint8Array> {
  const url = asString(payload.url).trim();
  if (!url) throw new Error("图片 URL 为空");
  if (payload.taskGroupKey && await runtime.isTaskGroupCancelled(payload.taskGroupKey)) return new Uint8Array(0);
  const cfg = await config();
  const headers: Record<string, string> = { "x-rquickjs-host-offload-binary-v1": "1" };
  if (cfg.username || cfg.password) headers.authorization = "Basic " + Buffer.from(cfg.username + ":" + cfg.password).toString("base64");
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(payload.timeoutMs ?? 30000) });
  if (!response.ok) throw new Error("图片下载失败: HTTP " + response.status);
  return new Uint8Array(await response.arrayBuffer());
}

async function setMangaLibraryStatus(comicId: string, inLibrary: boolean): Promise<boolean> {
  if (!/^\d+$/.test(comicId)) throw new Error("漫画 ID 格式无效，无法映射到 Suwayomi 漫画");
  const mangaId = Number(comicId);
  if (!Number.isSafeInteger(mangaId) || mangaId < 0) throw new Error("Suwayomi 漫画 ID 超出有效范围");

  const current = await gql<{ manga: { id: number; inLibrary?: boolean } | null }>(
    "query FavoriteMangaState($id: Int!) { manga(id: $id) { id inLibrary } }",
    { id: mangaId }
  );
  if (!current.manga) throw new Error("Suwayomi 中找不到漫画 ID: " + comicId);
  if (Boolean(current.manga.inLibrary) === inLibrary) return false;

  const updated = await gql<{ updateManga: { manga: { id: number; inLibrary?: boolean } } | null }>(
    "mutation SetMangaLibraryStatus($input: UpdateMangaInput!) { updateManga(input: $input) { manga { id inLibrary } } }",
    { input: { id: mangaId, patch: { inLibrary } } }
  );
  const actual = updated.updateManga?.manga?.inLibrary;
  if (typeof actual !== "boolean" || actual !== inLibrary) {
    throw new Error("Suwayomi 未确认书架状态已更新");
  }
  return true;
}

async function startFavoriteAction(payload: FavoriteWorkflowStartPayload): Promise<FavoriteWorkflowResult> {
  const comicId = asString(payload.comicId).trim();
  if (!comicId) {
    return { status: "failed", favorited: false, committed: false, message: "comicId 不能为空", errorCode: "INVALID_COMIC_ID" };
  }

  if (payload.action !== "add" && payload.action !== "removeAll") {
    return {
      status: "failed",
      message: "Suwayomi 书架不支持收藏夹移动或按目标移除操作",
      errorCode: "UNSUPPORTED_ACTION"
    };
  }

  try {
    const changed = await setMangaLibraryStatus(comicId, payload.action === "add");
    return {
      status: "completed",
      favorited: payload.action === "add",
      committed: changed
    };
  } catch (error) {
    return {
      status: "failed",
      favorited: false,
      committed: false,
      message: error instanceof Error ? error.message : String(error),
      errorCode: "SUWAYOMI_LIBRARY_UPDATE_FAILED"
    };
  }
}

async function continueFavoriteAction(_payload: FavoriteWorkflowContinuePayload): Promise<FavoriteWorkflowResult> {
  return {
    status: "failed",
    message: "Suwayomi 书架操作不需要额外交互，请重新点击云收藏",
    errorCode: "UNEXPECTED_CONTINUATION"
  };
}

async function getPluginCloudFavoritePagesBundle(): Promise<PluginCloudFavoritePagesBundleContract> {
  const tabs: PluginHomeTab[] = [{
    id: "cloudFavorite",
    title: "Suwayomi 书架",
    scene: {
      title: "Suwayomi 书架",
      source: PLUGIN_ID,
      body: {
        type: "pluginPagedComicList",
        request: { fnPath: "getCloudFavoriteData", core: {}, extern: {} }
      }
    }
  }];
  return {
    source: PLUGIN_ID,
    scheme: { version: "1.0.0", type: "cloudFavoritePagesBundle" },
    data: { tabs }
  };
}

async function getInfo(): Promise<InfoContract> { return buildPluginInfo(); }
async function getSettingsBundle(): Promise<SettingsBundleContract> {
  const values = {
    "server.url": await readSetting("server.url", DEFAULT_SERVER_URL),
    "server.username": await readSetting("server.username", ""),
    "server.password": await readSetting("server.password", ""),
    "server.sourceId": await readSetting("server.sourceId", "")
  };
  return {
    source: PLUGIN_ID,
    scheme: { version: "1.0.0", type: "settings", sections: [{
      title: "Suwayomi 服务器",
      fields: [
        { key: "server.url", kind: "text", label: "服务器地址", fnPath: "onSettingChanged", persist: true },
        { key: "server.username", kind: "text", label: "用户名（可选）", fnPath: "onSettingChanged", persist: true },
        { key: "server.password", kind: "password", label: "密码（可选）", fnPath: "onSettingChanged", persist: true },
        { key: "server.sourceId", kind: "text", label: "漫画源 ID（可填多个，逗号分隔；留空使用所有源）", fnPath: "onSettingChanged", persist: true }
      ]
    }] },
    data: { canShowUserInfo: false, values }
  } as SettingsBundleContract;
}
async function onSettingChanged(payload: SettingChangedPayload<unknown> = { key: "", value: "" } as SettingChangedPayload<unknown>) {
  await pluginConfig.save(payload.key, settingText(payload.value, ""));
  return {};
}
async function getCapabilitiesBundle() {
  return {
    source: PLUGIN_ID,
    scheme: { version: "1.0.0", type: "capabilities", actions: [
      { key: "testConnection", title: "测试 Suwayomi 连接", fnPath: "testConnection" }
    ] },
    data: {}
  };
}
async function testConnection() {
  const data = await gql<{ sources: { totalCount?: number; nodes: Array<{ id: number; name: string; lang: string }> } }>(
    "query TestConnection { sources(first: 100) { totalCount nodes { id name lang } } }"
  );
  return { ok: true, sourceCount: data.sources?.totalCount ?? data.sources?.nodes?.length ?? 0, sources: data.sources?.nodes ?? [] };
}
export default { getInfo, searchComic, getComicDetail, getChapter, getReadSnapshot, fetchImageBytes, startFavoriteAction, continueFavoriteAction, getPluginCloudFavoritePagesBundle, getCloudFavoriteData, getSettingsBundle, getCapabilitiesBundle, onSettingChanged, testConnection };
