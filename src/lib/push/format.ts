import type { ContentType } from "@/types";

/**
 * Text shown in a new-message push notification. Shared by the webhook
 * (which builds the payload) and its tests.
 */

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

export function notificationBody(message: {
  content_type: string;
  content_text?: string | null;
}): string {
  const text = message.content_text?.trim();
  const body =
    text || MEDIA_LABELS[message.content_type as ContentType] || "Mensaje nuevo";
  return body.length > MAX_BODY ? `${body.slice(0, MAX_BODY - 1)}…` : body;
}
