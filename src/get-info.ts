import type { InfoContract } from "breeze-plugin-kit";
import { PLUGIN_ID } from "./common";
export function buildPluginInfo(): InfoContract {
  return {
    name: "Suwayomi", uuid: PLUGIN_ID,
    iconUrl: "https://raw.githubusercontent.com/Suwayomi/Suwayomi-Server/master/server/src/main/resources/icon.png",
    describe: "连接自托管 Suwayomi-Server，搜索漫画并在线阅读章节。",
    version: "0.1.0", home: "https://github.com/h-lyf/Breeze-plug-Suwayomi",
    updateUrl: "https://api.github.com/repos/h-lyf/Breeze-plug-Suwayomi/releases/latest",
    npmName: "breeze-plugin-suwayomi", haveCloudFavorite: true, function: []
  };
}
