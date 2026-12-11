"use client";

import { useSyncExternalStore } from "react";
import { Bell, BellOff } from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "next-intl";

import {
  PREF_EVENT,
  getNotificationsEnabled,
  notificationsSupported,
  setNotificationsEnabled,
} from "@/lib/browser-notifications";
import { cn } from "@/lib/utils";

type ToggleState = "unsupported" | "on" | "off";

// Permission changes made in the browser's site settings don't fire an
// event, so re-read on focus as well as on our own preference event.
function subscribe(onChange: () => void) {
  window.addEventListener(PREF_EVENT, onChange);
  window.addEventListener("focus", onChange);
  return () => {
    window.removeEventListener(PREF_EVENT, onChange);
    window.removeEventListener("focus", onChange);
  };
}

function getSnapshot(): ToggleState {
  if (!notificationsSupported()) return "unsupported";
  return getNotificationsEnabled() && Notification.permission === "granted"
    ? "on"
    : "off";
}

const getServerSnapshot = (): ToggleState => "unsupported";

/**
 * Header bell that turns browser notifications for new messages on/off
 * on this device. Browsers only show the permission prompt in response
 * to a user gesture, which is why this is a button and not automatic.
 */
export function NotificationsToggle({ className }: { className?: string }) {
  const t = useTranslations("NotificationsToggle");
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  if (state === "unsupported") return null;
  const active = state === "on";

  const onClick = async () => {
    if (active) {
      setNotificationsEnabled(false);
      toast.success(t("disabled"));
      return;
    }
    let permission = Notification.permission;
    if (permission === "default") {
      permission = await Notification.requestPermission();
    }
    if (permission !== "granted") {
      toast.error(t("blocked"));
      return;
    }
    setNotificationsEnabled(true);
    toast.success(t("enabled"));
  };

  const label = active ? t("turnOff") : t("turnOn");

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={cn(
        "flex h-10 w-10 items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground",
        active ? "text-primary" : "text-muted-foreground",
        className,
      )}
    >
      {active ? <Bell className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
    </button>
  );
}
