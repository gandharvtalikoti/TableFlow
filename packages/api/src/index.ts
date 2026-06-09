import { buildApp } from "./app.js";
import { config } from "./config.js";
import { startReceiptWorker } from "./workers/receiptWorker.js";

async function main(): Promise<void> {
  const app = await buildApp();

  // Start the background receipt-email worker alongside the HTTP server.
  const receiptWorker = startReceiptWorker(app.log);

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info({ signal }, "shutting down");
    try {
      await receiptWorker.stop();
      await app.close(); // triggers onClose hooks (db + redis)
      process.exit(0);
    } catch (err) {
      app.log.error(err, "error during shutdown");
      process.exit(1);
    }
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  try {
    await app.listen({ port: config.port, host: config.host });
  } catch (err) {
    app.log.error(err, "failed to start server");
    process.exit(1);
  }
}

void main();
