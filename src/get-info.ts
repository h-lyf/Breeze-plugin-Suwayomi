import type { InfoContract } from "breeze-plugin-kit";
import { PLUGIN_ID } from "./common";

export function buildPluginInfo(): InfoContract {
  return {
    name: "Suwayomi",
    uuid: PLUGIN_ID,
    iconUrl: "https://raw.githubusercontent.com/Suwayomi/Suwayomi-Server/master/server/src/main/resources/icon.png",
    describe: "连接自托管 Suwayomi-Server，搜索漫画、阅读章节并同步云收藏到 Suwayomi 书架。",
    version: "0.1.0",
    home: "https://github.com/h-lyf/Breeze-plugin-Suwayomi",
    updateUrl: "https://api.github.com/repos/h-lyf/Breeze-plugin-Suwayomi/releases/tags/dev",
    npmName: "breeze-plugin-suwayomi",
    haveCloudFavorite: true,
    function: []
  };
}
