// NOTE: 先設定環境再載入 Vite 與伺服器，避免靜態 import 提前讀取開發模式。
process.env.NODE_ENV = "production";
const { startServer } = await import("./http");
const service = await startServer({ production: true });
console.log("CVEBlast http://127.0.0.1:8787");
let closing = false;
/** 只關閉本次啟動的服務，並等候查詢與資料庫釋放。 */
function close(): void {
  if (closing) return;
  closing = true;
  service.close().then(
    () => process.exit(0),
    (error: unknown) => {
      console.error(error);
      process.exit(1);
    },
  );
}
process.on("SIGINT", close);
process.on("SIGTERM", close);
export {};
