import type { ApiMap } from "../../shared/contracts";
import type { GraphClient } from "./graphClient";
/** 單一 worker 擁有 OPFS；畫面卸載應呼叫 close，釋放檔案鎖。 */
export function createBrowserGraphClient(): GraphClient & { close(): void } {
  if ("serviceWorker" in navigator)
    navigator.serviceWorker
      .register("/sw.js")
      .catch((error) => console.error("Offline shell unavailable", error));
  const worker = new Worker(
    new URL("../workers/graph.worker.ts", import.meta.url),
    { type: "module" },
  );
  let sequence = 0;
  const pending = new Map<
    number,
    {
      resolve: (value: unknown) => void;
      reject: (error: Error) => void;
      cleanup: () => void;
    }
  >();
  worker.onmessage = (
    event: MessageEvent<{ id: number; result?: unknown; error?: string }>,
  ) => {
    const task = pending.get(event.data.id);
    if (!task) return;
    pending.delete(event.data.id);
    task.cleanup();
    if (event.data.error) task.reject(new Error(event.data.error));
    else task.resolve(event.data.result);
  };
  worker.onerror = () => {
    for (const task of pending.values()) {
      task.cleanup();
      task.reject(new Error("WORKER_FAILED"));
    }
    pending.clear();
  };
  return {
    request<K extends keyof ApiMap>(
      operation: K,
      input: ApiMap[K]["request"],
      signal?: AbortSignal,
    ): Promise<ApiMap[K]["response"]> {
      return new Promise((resolve, reject) => {
        if (signal?.aborted) {
          reject(new DOMException("Aborted", "AbortError"));
          return;
        }
        const id = ++sequence;
        const abort = () => {
          pending.delete(id);
          reject(new DOMException("Aborted", "AbortError"));
        };
        signal?.addEventListener("abort", abort, { once: true });
        pending.set(id, {
          resolve: (value) => resolve(value as ApiMap[K]["response"]),
          reject,
          cleanup: () => signal?.removeEventListener("abort", abort),
        });
        worker.postMessage({ id, operation, input });
      });
    },
    close() {
      worker.terminate();
      for (const task of pending.values()) {
        task.cleanup();
        task.reject(new Error("CLIENT_CLOSED"));
      }
      pending.clear();
    },
  };
}
