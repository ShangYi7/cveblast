import type { ApiMap } from "../../shared/contracts";
/** HTTP 與瀏覽器實作共用此介面；呼叫端應傳入 AbortSignal 防止舊請求覆蓋新專案。 */
export interface GraphClient {
  request<K extends keyof ApiMap>(
    operation: K,
    input: ApiMap[K]["request"],
    signal?: AbortSignal,
  ): Promise<ApiMap[K]["response"]>;
}
export const graphClient: GraphClient = {
  async request(operation, input, signal) {
    const response = await fetch(`/api/${operation}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal,
    });
    if (!response.ok) {
      const error: unknown = await response.json();
      throw new Error(JSON.stringify(error));
    }
    return response.json();
  },
};
