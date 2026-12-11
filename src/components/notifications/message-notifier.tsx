"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";
import {
  getNotificationsEnabled,
  notificationBody,
  notificationsSupported,
  shouldNotify,
} from "@/lib/browser-notifications";
import type { Message } from "@/types";

/**
 * MessageNotifier — headless. Mount ONCE in the dashboard shell.
 *
 * Listens for new rows in `messages` (RLS scopes the stream to the
 * caller's account) and raises a browser notification for inbound
 * customer messages while the tab is in the background. Clicking the
 * notification focuses the tab and opens that conversation.
 *
 * Every open tab runs its own listener; the notification `tag` is the
 * message id, so the browser collapses the duplicates into one.
 */
export function MessageNotifier() {
  const router = useRouter();
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  });

  useEffect(() => {
    if (!notificationsSupported()) return;

    const supabase = createClient();
    // conversation_id → display name, so a chatty thread costs one lookup.
    const names = new Map<string, string>();

    const contactName = async (conversationId: string): Promise<string> => {
      const cached = names.get(conversationId);
      if (cached) return cached;
      const { data } = await supabase
        .from("conversations")
        .select("contact:contacts(name, phone)")
        .eq("id", conversationId)
        .maybeSingle();
      const contact = (data as { contact?: { name?: string; phone?: string } | null } | null)
        ?.contact;
      const name = contact?.name || contact?.phone || "Cliente";
      names.set(conversationId, name);
      return name;
    };

    const channel = supabase
      .channel("message-notifier")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        async (payload) => {
          const message = payload.new as Message;
          if (!getNotificationsEnabled()) return;
          if (Notification.permission !== "granted") return;
          if (
            !shouldNotify(message, {
              hidden: document.hidden,
              focused: document.hasFocus(),
            })
          ) {
            return;
          }

          const title = await contactName(message.conversation_id);
          try {
            const n = new Notification(title, {
              body: notificationBody(message),
              icon: "/icon",
              tag: message.id,
            });
            n.onclick = () => {
              window.focus();
              routerRef.current.push(
                `/inbox?c=${encodeURIComponent(message.conversation_id)}`,
              );
              n.close();
            };
          } catch (err) {
            // Some mobile browsers only allow notifications via a service
            // worker and throw on the constructor — nothing to do there.
            console.warn("[MessageNotifier] could not show notification:", err);
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return null;
}
