import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deliverAlertFeedback, sendDeviceNotification } from "@/lib/pulsetrade-alert-feedback";
import { playAlertTone } from "@/lib/pulsetrade-audio";

vi.mock("@/lib/pulsetrade-audio", () => ({ playAlertTone: vi.fn() }));

beforeEach(() => {
  vi.mocked(playAlertTone).mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("mobile alert feedback isolation", () => {
  it("does not propagate a granted-but-unsupported mobile notification constructor", async () => {
    const construct = vi.fn(() => {
      throw new TypeError("Illegal constructor");
    });
    class MobileNotification {
      static permission = "granted";
      constructor() {
        construct();
      }
    }
    vi.stubGlobal("Notification", MobileNotification);
    await expect(sendDeviceNotification("signal", "price")).resolves.toBeUndefined();
    expect(construct).toHaveBeenCalledOnce();
  });

  it("does not attempt native notifications when permission is denied", async () => {
    const construct = vi.fn();
    class DeniedNotification {
      static permission = "denied";
      constructor() {
        construct();
      }
    }
    vi.stubGlobal("Notification", DeniedNotification);
    await sendDeviceNotification("signal", "price");
    expect(construct).not.toHaveBeenCalled();
  });

  it("uses the service worker notification API supported by mobile browsers", async () => {
    const showNotification = vi.fn().mockResolvedValue(undefined);
    const construct = vi.fn();
    class NativeNotification {
      static permission = "granted";
      constructor() {
        construct();
      }
    }
    vi.stubGlobal("Notification", NativeNotification);
    vi.stubGlobal("navigator", {
      serviceWorker: { getRegistration: vi.fn().mockResolvedValue({ showNotification }) },
    });
    await sendDeviceNotification("signal", "price");
    expect(showNotification).toHaveBeenCalledWith("signal", { body: "price" });
    expect(construct).not.toHaveBeenCalled();
  });

  it("does not propagate failed worker lookup and failed native notification", async () => {
    class UnsupportedNotification {
      static permission = "granted";
      constructor() {
        throw new TypeError("Illegal constructor");
      }
    }
    const getRegistration = vi.fn().mockRejectedValue(new Error("restricted"));
    vi.stubGlobal("Notification", UnsupportedNotification);
    vi.stubGlobal("navigator", { serviceWorker: { getRegistration } });
    await expect(sendDeviceNotification("signal", "price")).resolves.toBeUndefined();
    expect(getRegistration).toHaveBeenCalledOnce();
  });

  it("keeps audio and native notifications independent from vibration failures", () => {
    const construct = vi.fn();
    class NativeNotification {
      static permission = "granted";
      constructor() {
        construct();
      }
    }
    vi.stubGlobal("Notification", NativeNotification);
    vi.stubGlobal("navigator", {
      vibrate: vi.fn(() => {
        throw new Error("unsupported");
      }),
    });
    expect(() => deliverAlertFeedback("signal", "price", "SELL")).not.toThrow();
    expect(playAlertTone).toHaveBeenCalledWith("SELL");
    expect(construct).toHaveBeenCalledOnce();
  });

  it("keeps vibration working even when audio fails", () => {
    vi.mocked(playAlertTone).mockImplementation(() => {
      throw new Error("audio denied");
    });
    vi.stubGlobal("Notification", undefined);
    const vibrate = vi.fn();
    vi.stubGlobal("navigator", { vibrate });
    expect(() => deliverAlertFeedback("signal", "price", "BUY")).not.toThrow();
    expect(vibrate).toHaveBeenCalledWith([150, 80, 150]);
  });
});
