import type { ContentType, Message } from "@/types";

/**
 * Browser (Web Notifications API) alerts for new inbound messages.
 *
 * The on/off choice is per device, so it lives in localStorage — the
 * same way the appearance settings do. The OS-level permission is
 * separate and owned by the browser: "enabled" here only means the
 * user opted in; a notification is shown only when both are true.
 */

const STORAGE_KEY = "wacrm:message-notifications";
/** Fired on window when the preference changes, so every mounted
 *  consumer (header toggle, notifier) stays in sync within a tab. */
export const PREF_EVENT = "wacrm:message-notifications-change";

export function notificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function getNotificationsEnabled(): boolean {
  if (!notificationsSupported()) return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "on";
  } catch {
    return false;
  }
}

export function setNotificationsEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
  } catch {
    /* storage blocked — the choice just won't persist */
  }
  window.dispatchEvent(new Event(PREF_EVENT));
}

/**
 * Only customer messages notify (never our own agent / bot replies),
 * and only while the user isn't looking at the app — when the tab is
 * focused the inbox already shows the message live.
 */
export function shouldNotify(
  message: Pick<Message, "sender_type">,
  page: { hidden: boolean; focused: boolean },
): boolean {
  if (message.sender_type !== "customer") return false;
  return page.hidden || !page.focused;
}

const MEDIA_LABELS: Record<ContentType, string> = {
  text: "Mensaje",
  image: "📷 Foto",
  document: "📄 Documento",
  audio: "🎤 Audio",
  video: "🎥 Video",
  location: "📍 Ubicación",
  template: "Plantilla",
  interactive: "↩ Respuesta",
};

const MAX_BODY = 140;

export function notificationBody(
  message: Pick<Message, "content_type" | "content_text">,
): string {
  const text = message.content_text?.trim();
  const body = text || MEDIA_LABELS[message.content_type] || "Mensaje nuevo";
  return body.length > MAX_BODY ? `${body.slice(0, MAX_BODY - 1)}…` : body;
}
