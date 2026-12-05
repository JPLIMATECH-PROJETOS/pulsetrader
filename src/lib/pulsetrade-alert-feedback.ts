import { playAlertTone } from "@/lib/pulsetrade-audio";

// Native notifications are optional. Their permission/constructor failures must
// never escape into market polling, which would dismiss a valid in-app popup.
export async function sendDeviceNotification(title: string, message: string): Promise<void> {
  try {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const NotificationAPI = window.Notification;
    if (NotificationAPI.permission !== "granted") return;

    if ("serviceWorker" in navigator) {
      try {
        const registration = await navigator.serviceWorker.getRegistration();
        if (registration) {
          await registration.showNotification(title, { body: message });
          return;
        }
      } catch {
        // Try the desktop API when no usable worker registration is available.
      }
    }
    new NotificationAPI(title, { body: message });
  } catch {
    // Mobile browsers may expose Notification but reject its constructor.
    // The on-screen popup is already shown and does not need this API.
  }
}

export function deliverAlertFeedback(title: string, message: string, side: "BUY" | "SELL"): void {
  try {
    playAlertTone(side);
  } catch {
    // Audio support is independent of the popup and other device effects.
  }
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(side === "BUY" ? [150, 80, 150] : [300, 100, 300]);
    }
  } catch {
    // Unsupported vibration must not suppress the popup or notifications.
  }
  void sendDeviceNotification(title, message);
}
