export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { sendHeartbeat } = await import("@/lib/telemetry");
  const SIX_HOURS = 6 * 60 * 60 * 1000;
  void sendHeartbeat();
  setInterval(() => void sendHeartbeat(), SIX_HOURS).unref();

  const { cancelUnpaidOrders, remindUnpaidOrders } = await import("@/lib/unpaid-orders");
  const FIVE_MINUTES = 5 * 60 * 1000;
  const sweep = () => void cancelUnpaidOrders().then(remindUnpaidOrders).catch((err) => console.error("[UnpaidOrders] check failed:", err));
  sweep();
  setInterval(sweep, FIVE_MINUTES).unref();
}
