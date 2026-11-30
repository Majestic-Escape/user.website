"use client";

import { useEffect, useState } from "react";
import { socketManager } from "@/lib/socket";

/**
 * Online / last seen of the other person in the open thread (WhatsApp's line
 * under the name; see socketManager.watchPresence). null = unknown: show the
 * usual label. The state is keyed by conversation, so a switch to another
 * thread never shows the previous person's status for even one frame.
 */
export function usePresence(conversationId) {
  const [entry, setEntry] = useState({ id: null, state: null });

  useEffect(() => {
    if (!conversationId) return undefined;
    return socketManager.watchPresence(conversationId, (state) => setEntry({ id: conversationId, state }));
  }, [conversationId]);

  return entry.id === conversationId ? entry.state : null;
}
