import { runDelivery } from "./dispatcher";
import { processExpirations } from "@/lib/payments/expiry";

const runtime = globalThis as typeof globalThis & { sendportWorker?: boolean };

export function startWorker() {
  if (runtime.sendportWorker) return;
  runtime.sendportWorker = true;
  async function deliver() {
    let delay = 1500;
    try {
      const result = await runDelivery();
      if (result) delay = 750;
    } catch (err) { console.error("Delivery worker error", err); }
    setTimeout(deliver, delay);
  }
  async function expire() {
    try { await processExpirations(); }
    catch (err) { console.error("Subscription worker error", err); }
    setTimeout(expire, 3600000);
  }
  void deliver();
  void expire();
}
