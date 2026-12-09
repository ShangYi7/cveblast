import { createBrowserGraphClient } from "./services/browserGraphClient";
import type { GraphClient } from "./services/graphClient";
declare global {
  interface Window {
    cveblastEngine: GraphClient & { close(): void };
  }
}
// NOTE: 此入口只驗證引擎與離線持久化，不替代正式工作台 UI 驗收。
window.cveblastEngine = createBrowserGraphClient();
const messages = {
  en: {
    title: "CVEBlast · Engine diagnostics",
    loading: "Loading OPFS…",
    failed: "Engine query failed",
  },
  "zh-TW": {
    title: "CVEBlast · 引擎診斷",
    loading: "正在載入 OPFS…",
    failed: "引擎查詢失敗",
  },
};
let language: "en" | "zh-TW" = "en";
const output = document.getElementById("result")!;
async function refresh() {
  output.textContent = messages[language].loading;
  try {
    const summary = await window.cveblastEngine.request("summary", {});
    output.textContent = JSON.stringify(summary, null, 2);
  } catch (error) {
    output.textContent = `${messages[language].failed}: ${error instanceof Error ? error.message : String(error)}`;
  }
}
document.getElementById("language")!.onclick = () => {
  language = language === "en" ? "zh-TW" : "en";
  document.documentElement.lang = language;
  document.getElementById("title")!.textContent = messages[language].title;
  document.getElementById("language")!.textContent =
    language === "en" ? "繁中" : "EN";
  void refresh();
};
window.addEventListener("pagehide", () => window.cveblastEngine.close());
void refresh();
