import { describe, expect, it } from "vitest";
import { notificationBody } from "./format";

describe("notificationBody", () => {
  it("uses the message text", () => {
    expect(notificationBody({ content_type: "text", content_text: " Hola " })).toBe("Hola");
  });

  it("labels media without a caption", () => {
    expect(notificationBody({ content_type: "image" })).toBe("📷 Foto");
    expect(notificationBody({ content_type: "audio", content_text: null })).toBe("🎤 Audio");
  });

  it("falls back for unknown types", () => {
    expect(notificationBody({ content_type: "sticker" })).toBe("Mensaje nuevo");
  });

  it("truncates long text", () => {
    const body = notificationBody({ content_type: "text", content_text: "a".repeat(300) });
    expect(body).toHaveLength(140);
    expect(body.endsWith("…")).toBe(true);
  });
});
