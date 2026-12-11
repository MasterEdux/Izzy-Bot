"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "next-intl";

import {
  disablePush,
  enablePush,
  getPushState,
  type PushState,
} from "@/lib/push/client";
import { cn } from "@/lib/utils";

/**
 * Header bell that turns new-message push notifications on/off for this
 * device. Browsers only show the permission prompt in response to a user
 * gesture, which is why this is a button and not automatic.
 */
export function NotificationsToggle({ className }: { className?: string }) {
  const t = useTranslations("NotificationsToggle");
  const [state, setState] = useState<PushState>("unsupported");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      getPushState()
        .then((s) => !cancelled && setState(s))
        .catch(() => undefined);
    };
    refresh();
    // Permission can change in the browser's site settings without any
    // event, so re-check when the user comes back to the tab.
    window.addEventListener("focus", refresh);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", refresh);
    };
  }, []);

  if (state === "unsupported") return null;

  const active = state === "on";

  const onClick = async () => {
    if (state === "ios-install") {
      toast.info(t("iosInstall"), { duration: 10_000 });
      return;
    }
    if (state === "blocked") {
      toast.error(t("blocked"), { duration: 10_000 });
      return;
    }
    setBusy(true);
    try {
      const next = active ? await disablePush() : await enablePush();
      setState(next);
      if (next === "on") toast.success(t("enabled"));
      else if (next === "blocked") toast.error(t("blocked"), { duration: 10_000 });
      else if (active) toast.success(t("disabled"));
    } catch (err) {
      console.error("[NotificationsToggle]", err);
      toast.error(err instanceof Error ? err.message : t("failed"));
    } finally {
      setBusy(false);
    }
  };

  const label = active ? t("turnOff") : t("turnOn");

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={cn(
        "flex h-10 w-10 items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground disabled:opacity-60",
        active ? "text-primary" : "text-muted-foreground",
        className,
      )}
    >
      {busy ? (
        <Loader2 className="h-5 w-5 animate-spin" />
      ) : active ? (
        <Bell className="h-5 w-5" />
      ) : (
        <BellOff className="h-5 w-5" />
      )}
    </button>
  );
}
