"use client";

import { useEffect, useState } from "react";
import { formatLastSeen } from "@/lib/chat/presence";
import { cn } from "@/lib/utils";

/**
 * The line under the other person's name in a chat header, WhatsApp-style:
 * "Typing..." first, then "Online", then "Last seen today at 4:32 pm", else
 * the usual label (status unknown, or private on either side). Each change
 * fades in (opacity only, off for reduced motion).
 */
export function PresenceSubtitle({ typing, presence, fallback, className }) {
  const [, setDay] = useState(0);
  const lastSeen = !typing && presence?.visible && !presence.online ? formatLastSeen(presence.at) : null;

  // "today" becomes "yesterday" at midnight without a reload: one timer to the
  // next local midnight, only while a last seen is on screen.
  useEffect(() => {
    if (!lastSeen) return undefined;
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    const id = setTimeout(() => setDay((d) => d + 1), midnight.getTime() - now.getTime());
    return () => clearTimeout(id);
  }, [lastSeen]);

  let state = "none";
  let text = fallback;
  let tone = "text-gray-500";
  if (typing) {
    state = "typing";
    text = "Typing...";
    tone = "text-primaryGreen motion-safe:animate-pulse";
  } else if (presence?.visible && presence.online) {
    state = "online";
    text = "Online";
    tone = "text-primaryGreen";
  } else if (lastSeen) {
    state = "last-seen";
    text = lastSeen;
  }

  return (
    // under 360 px the longest line ("Last seen yesterday at 11:45 pm") cannot fit: wrap rather than cut the time
    <p className={cn("truncate [@media(max-width:359px)]:whitespace-normal", className, tone)} data-presence={state}>
      <span key={text} className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
        {text}
      </span>
    </p>
  );
}
