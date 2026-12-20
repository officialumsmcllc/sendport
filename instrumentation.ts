export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.SENDPORT_WORKER === "enabled" &&
      process.env.NEXT_PHASE !== "phase-production-build") {
    const { startWorker } = await import("./lib/email/worker");
    startWorker();
  }
}
