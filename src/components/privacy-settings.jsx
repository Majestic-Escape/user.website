"use client";

// Profile → Privacy: WhatsApp's "Last seen and online" for guest-host chat.
// On (the default): people you message see when you're online and when you
// were last online. Off: they don't, and (WhatsApp's rule) you don't see
// theirs either. Kept by the chat service (majestic-chat CLAUDE.md,
// "Presence"); this page only reads and writes the caller's own switch.

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Switch } from "@/components/ui/switch";
import { LoadError } from "@/components/ui/load-error";
import { readStoredToken } from "@/lib/session";
import { goToLogin } from "@/lib/auth-return";
import { isMessagingDisabledResponse, markMessagingDisabled } from "@/lib/use-messaging-enabled";

const CHAT_URL = process.env.NEXT_PUBLIC_CHAT_URL || "http://localhost:3001";
const SETTINGS_URL = `${CHAT_URL}/api/chat/presence/settings`;
const TIMEOUT_MS = 10_000;

class RequestError extends Error {
  constructor(status) {
    super(`presence settings ${status}`);
    this.status = status;
  }
}

/** GET (no body) or PUT { sharePresence }; resolves to the saved boolean. */
async function request(body) {
  const token = readStoredToken();
  if (!token) throw new RequestError(401);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(SETTINGS_URL, {
      method: body ? "PUT" : "GET",
      cache: "no-store",
      signal: ctrl.signal,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await res.json().catch(() => null);
    // Switched off by an admin meanwhile: the route guard takes the page over.
    if (res.status === 503 && isMessagingDisabledResponse(data)) markMessagingDisabled();
    if (!res.ok || data?.success !== true || typeof data.data?.sharePresence !== "boolean") throw new RequestError(res.status);
    return data.data.sharePresence;
  } catch (error) {
    throw error instanceof RequestError ? error : new RequestError(0); // network / timeout
  } finally {
    clearTimeout(timer);
  }
}

export default function PrivacySettings() {
  const router = useRouter();
  const id = useId();
  const [share, setShare] = useState(null); // null = loading
  const [loadFailure, setLoadFailure] = useState(null); // null, or the HTTP status of a failed load (0 = network)
  const [retrying, setRetrying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null); // null | "busy" (too many changes) | "failed"
  const alive = useRef(true);
  useEffect(() => {
    // set here too: React (dev, Strict Mode) runs this cleanup once before the real mount
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const value = await request();
      if (!alive.current) return;
      setShare(value);
      setLoadFailure(null);
    } catch (error) {
      if (!alive.current) return;
      setLoadFailure(error.status);
    } finally {
      if (alive.current) setRetrying(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const change = async (next) => {
    if (saving || share === null) return; // one save at a time
    const before = share;
    setShare(next); // the switch moves at once; put back if the save fails
    setSaving(true);
    setSaveError(null);
    try {
      const saved = await request({ sharePresence: next });
      if (alive.current) setShare(saved);
    } catch (error) {
      if (!alive.current) return;
      setShare(before);
      if (error.status === 401 || error.status === 403) {
        setLoadFailure(error.status);
      } else {
        setSaveError(error.status === 429 ? "busy" : "failed");
      }
    } finally {
      if (alive.current) setSaving(false);
    }
  };

  const shell = (body) => (
    <div className="mx-auto w-full max-w-2xl px-5 pb-16 pt-4 font-poppins md:px-6 md:pt-10">
      {/* phones: the top bar carries the title (components/nav/guest-phone-bar) */}
      <h1 className="sr-only font-bricolage text-[32px] font-semibold leading-tight text-absoluteDark md:not-sr-only md:mb-4 md:block">
        Privacy
      </h1>
      {body}
    </div>
  );

  if (loadFailure !== null) {
    const signedOut = loadFailure === 401 || loadFailure === 403;
    return shell(
      <div className="py-8">
        {signedOut ? (
          <LoadError
            title="Your session has expired"
            message="Log in again to change your privacy settings."
            retryLabel="Log in"
            onRetry={() => goToLogin(router)}
          />
        ) : (
          <LoadError
            title="Couldn't load your privacy settings"
            message="Check your connection and try again."
            retrying={retrying}
            onRetry={() => {
              setRetrying(true);
              load();
            }}
          />
        )}
      </div>,
    );
  }

  return shell(
    <section aria-labelledby={`${id}-label`} aria-busy={share === null || saving} className="border-b border-gray-200 py-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          {/* the whole label toggles the switch: a big target for a small control */}
          <label id={`${id}-label`} htmlFor={`${id}-switch`} className="block cursor-pointer text-base font-semibold text-absoluteDark">
            Last seen and online
          </label>
          <p id={`${id}-help`} className="mt-1 text-[15px] text-stone">
            Let people you message see when you&apos;re online and when you were last online. If you turn this off,
            you won&apos;t see theirs either.
          </p>
        </div>
        {share === null ? (
          <span aria-hidden="true" className="mt-1 h-5 w-9 shrink-0 animate-pulse rounded-full bg-gray-200 motion-reduce:animate-none" />
        ) : (
          <Switch
            id={`${id}-switch`}
            checked={share}
            onCheckedChange={change}
            // not `disabled` (that would drop keyboard focus); presses are ignored while saving
            aria-disabled={saving}
            aria-describedby={`${id}-help`}
            className="mt-1 data-[state=checked]:bg-primaryGreen aria-disabled:cursor-default aria-disabled:opacity-70"
          />
        )}
      </div>
      {saveError ? (
        <p role="alert" className="mt-3 text-sm text-red-700 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
          {saveError === "busy"
            ? "That's a lot of changes in a row. Try again in a minute."
            : "Couldn't save that change. Check your connection and try again."}
        </p>
      ) : null}
    </section>,
  );
}
