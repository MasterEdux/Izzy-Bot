import { describe, expect, it } from "vitest";
import { notificationBody, shouldNotify } from "./browser-notifications";

describe("shouldNotify", () => {
  const background = { hidden: true, focused: false };
  const foreground = { hidden: false, focused: true };

  it("notifies for customer messages while the tab is in the background", () => {
    expect(shouldNotify({ sender_type: "customer" }, background)).toBe(true);
  });

  it("notifies when the tab is visible but the window lost focus", () => {
    expect(
      shouldNotify({ sender_type: "customer" }, { hidden: false, focused: false }),
    ).toBe(true);
  });

  it("stays quiet while the user is looking at the app", () => {
    expect(shouldNotify({ sender_type: "customer" }, foreground)).toBe(false);
  });

  it("never notifies for our own agent or bot messages", () => {
    expect(shouldNotify({ sender_type: "agent" }, background)).toBe(false);
    expect(shouldNotify({ sender_type: "bot" }, background)).toBe(false);
  });
});

describe("notificationBody", () => {
  it("uses the message text", () => {
    expect(notificationBody({ content_type: "text", content_text: " Hola " })).toBe("Hola");
  });

  it("labels media without a caption", () => {
    expect(notificationBody({ content_type: "image" })).toBe("📷 Foto");
  });

  it("truncates long text", () => {
    const body = notificationBody({ content_type: "text", content_text: "a".repeat(300) });
    expect(body).toHaveLength(140);
    expect(body.endsWith("…")).toBe(true);
  });
});
