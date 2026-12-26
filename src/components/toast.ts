export type ToastKind = "info" | "success" | "warn" | "error";

export function showToast(message: string, kind: ToastKind = "info"): void {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    setTimeout(() => el.remove(), 260);
  }, 3000);
}
