"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { socketManager } from "@/lib/socket";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  Search, 
  Send, 
  Loader2, 
  MessageCircle, 
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  X,
  Home,
  User,
  Shield,
  MapPin,
  ExternalLink,
  WifiOff,
  Wifi,
  Check,
  CheckCheck,
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { usePageVisibility } from "@/hooks/usePageVisibility";
import { Skeleton } from "@/components/ui/skeleton";
import { LoadError } from "@/components/ui/load-error";
import { ImageWithSkeleton } from "@/components/ui/image-with-skeleton";
import { getInitialPropertyDetails, setCachedProperty } from "@/lib/propertyDetailsCache";
import { toast } from "sonner";
import SwipeToReply from "@/components/chat/SwipeToReply";
import QuotedMessage from "@/components/chat/QuotedMessage";
import ReplyPreviewBar from "@/components/chat/ReplyPreviewBar";
import ChatComposerField, { DESKTOP_COMPOSER_CLASS } from "@/components/chat/ChatComposerField";
import ScrollToLatest from "@/components/chat/ScrollToLatest";
import SendStatus from "@/components/chat/SendStatus";
import { PresenceSubtitle } from "@/components/chat/PresenceSubtitle";
import { usePresence } from "@/hooks/usePresence";
import { useReplyTo } from "@/hooks/useReplyTo";
import { useSendLifecycle } from "@/hooks/useSendLifecycle";
import { useConnectionBadge } from "@/hooks/useConnectionBadge";
import { useComposerDrafts } from "@/hooks/useComposerDrafts";
import { MAX_MESSAGE_LENGTH } from "@/lib/chat/reply";
import { holdThreadPosition, isNearBottom } from "@/lib/chat/threadPosition";
import { createKeyboardViewport } from "@/lib/chat/keyboardViewport";
import {
  getCachedConversations,
  setCachedConversations,
  readUserIdFromStoredToken,
} from "@/lib/conversationsCache";
import MessagesSkeleton from "./MessagesSkeleton";
import { goToLogin } from "@/lib/auth-return";
import { getCachedThread, setCachedThread } from "@/lib/chat/threadCache";
import { clearSession } from "@/lib/session";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

// The host's first name as the chat server has it now — it reads the name
// from the host's account whenever it serves the conversation, so a rename
// shows on the next fetch. The listing's copy (cached for up to 7 days) is
// only the fallback, then "Host".
function hostFirstName(conv, propertyDetails) {
  const live = conv?.participants?.find((p) => p?.role === "host")?.firstName;
  if (typeof live === "string" && live.trim()) return live.trim();
  return propertyDetails?.[conv?.propertyId]?.host?.firstName || "Host";
}

export default function MessagesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const conversationIdFromUrl = searchParams.get('conversationId');
  const [token, setToken] = useState(null);
  const [userId, setUserId] = useState(null);
  // Read the session cache once, synchronously, before the first paint. The
  // auth effect below sets `userId` too late to seed initial state, so we decode
  // the same token here. On a revisit this means the list renders on frame one
  // instead of flashing a loader while /api/chat/conversations round-trips.
  const [bootstrap] = useState(() => {
    const cachedUserId = readUserIdFromStoredToken();
    return {
      userId: cachedUserId,
      // "guest" scopes this to /messages. The same userId has a separate,
      // different list under "host" for /host/inbox — sharing a key would let
      // one surface paint the other's threads.
      conversations: getCachedConversations(cachedUserId, "guest") ?? [],
    };
  });

  const [conversations, setConversations] = useState(bootstrap.conversations);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState("");
  // Only block on a genuinely cold start. With cached conversations we render
  // them immediately and revalidate in the background.
  const [loading, setLoading] = useState(bootstrap.conversations.length === 0);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState("connecting"); // 'connecting' | 'connected' | 'disconnected' | 'error'
  const [searchQuery, setSearchQuery] = useState("");
  const [isMobileView, setIsMobileView] = useState(false);
  const [filter, setFilter] = useState("all");
  const [showReservation, setShowReservation] = useState(true);
  const [showPropertyInfo, setShowPropertyInfo] = useState(true);
  const [tripDetailsExpanded, setTripDetailsExpanded] = useState(true);
  const [propertyDetails, setPropertyDetails] = useState(() => getInitialPropertyDetails());
  // Property ids with a request currently in the air — see fetchPropertyDetails.
  const inFlightPropertiesRef = useRef(new Set());
  // Properties whose details request FAILED. A failed row used to stay a
  // skeleton forever; it now settles on the same fallbacks the row already has
  // ("Host", "Property") and is retried only when the user asks (Try again, or
  // opening the conversation) — never on a timer.
  const [failedProperties, setFailedProperties] = useState({});
  // The conversation LIST failed to load (and there is nothing cached to show).
  // Without this the page said "No messages yet" — which reads as "my messages
  // are gone".
  const [listError, setListError] = useState(false);
  const [listRetrying, setListRetrying] = useState(false);
  // Bumped by "Try again" when init() failed before the socket was set up, to run it again in full.
  const [initNonce, setInitNonce] = useState(0);
  // True while that re-run is in flight: the error screen stays mounted (button and focus kept)
  // instead of swapping to the full-page loading view.
  const quietInitRef = useRef(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [typingUsers, setTypingUsers] = useState(new Map()); // Map<conversationId, Set<userId>>

  // Track page visibility - only mark messages as read when page is visible
  const isPageVisible = usePageVisibility();

  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);
  // Where the reader is, as of the last scroll event: a message that arrives
  // while they are up in the thread must not drag it to the bottom.
  const nearBottomRef = useRef(true);
  const [showScrollToLatest, setShowScrollToLatest] = useState(false);
  const [newBelow, setNewBelow] = useState(false);
  const handleThreadScroll = useCallback(() => {
    const sc = messagesContainerRef.current;
    if (!sc) return;
    const near = isNearBottom(sc);
    nearBottomRef.current = near;
    setShowScrollToLatest(!near);
    if (near) setNewBelow(false);
  }, []);
  const selectedConversationRef = useRef(null);
  // Seeded from the same cache as state so `init()` can tell a cold start from
  // a revalidate without depending on effect ordering.
  const conversationsRef = useRef(bootstrap.conversations);
  const desktopInputRef = useRef(null);
  const mobileInputRef = useRef(null);
  const shouldRefocusRef = useRef(false);
  const typingTimeoutRef = useRef(null);
  const isTypingRef = useRef(false);
  const isMobileViewRef = useRef(false);
  const programmaticBackRef = useRef(false);
  const chatUrl = process.env.NEXT_PUBLIC_CHAT_URL || "http://localhost:3001";

  // Bumped on every RE-connect so the open thread is re-fetched and merged
  // (echoes missed while offline, outside the socket's recovery window).
  const [reconnectTick, setReconnectTick] = useState(0);
  const hasConnectedOnceRef = useRef(false);

  // Header badge: silent for the initial handshake / an already-connected
  // singleton; only a lost connection is shown.
  const connectionBadge = useConnectionBadge();
  const composerBlocked = connectionBadge === "offline" || connectionBadge === "error";
  // The host's online / last seen under their name (WhatsApp-style).
  const hostPresence = usePresence(selectedConversation?.id);

  // The composer text belongs to the thread it was typed in: stashed when
  // another thread is opened, restored when this one is opened again.
  useComposerDrafts({ conversationId: selectedConversation?.id, value: newMessage, setValue: setNewMessage, userId });

  // Quote / reply. The two branches (mobile / desktop) mount one composer each
  // — the refs are cross-named historically, so take whichever is live.
  const otherFirstName = hostFirstName(selectedConversation, propertyDetails);
  const { replyTo, startReply, cancelReply, restoreReply, scrollToMessage, onComposerKeyDown, labelFor } = useReplyTo({
    conversationId: selectedConversation?.id,
    userId,
    otherName: otherFirstName,
    getInput: () => desktopInputRef.current || mobileInputRef.current,
    getScroller: () => messagesContainerRef.current,
  });

  // Send lifecycle: optimistic bubble → ack; definitive rejections restore the
  // draft, anything ambiguous keeps the bubble retryable under the same id.
  const {
    send: sendViaLifecycle,
    retry: retrySend,
    discard: discardSend,
    notifyServerMessage,
    reconcileHistory,
  } = useSendLifecycle({
    userId,
    conversationId: selectedConversation?.id,
    getSocket: () => socketRef.current || null,
    messages,
    setMessages,
    onRejected: ({ text, replyTo: ref, code, error }) => {
      toast.error(error || "Message not sent");
      setNewMessage((cur) => (cur ? cur : text));
      if (code !== "MESSAGE_NOT_FOUND" && ref) restoreReply(ref);
    },
  });
  // Socket handlers are bound once inside init(); reach the latest hook
  // functions through refs so they never go stale.
  const notifyServerMessageRef = useRef(notifyServerMessage);
  notifyServerMessageRef.current = notifyServerMessage;
  const reconcileHistoryRef = useRef(reconcileHistory);
  reconcileHistoryRef.current = reconcileHistory;

  // Keep refs in sync with state
  useEffect(() => {
    selectedConversationRef.current = selectedConversation;
  }, [selectedConversation]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  // Join every conversation's room whenever the list changes. The shared
  // socket is normally connected before this page has its list (and before
  // its "connect" handler exists), so joining from the connect event alone
  // left every thread but the open one silent: no live previews or unread
  // counts in the list until the next reconnect. The manager dedupes joins
  // and queues them while there is no connection.
  useEffect(() => {
    conversations.forEach((conv) => socketManager.joinRoom(conv.id));
  }, [conversations]);

  // Persist on every change rather than only after the initial fetch, so
  // socket-driven updates (new message, read receipts, unread counts) are what
  // the next visit paints — otherwise the cache would go stale the moment a
  // message arrived and the instant render would show the wrong preview.
  useEffect(() => {
    if (userId && conversations.length > 0) {
      setCachedConversations(userId, "guest", conversations);
    }
  }, [userId, conversations]);

  useEffect(() => {
    isMobileViewRef.current = isMobileView;
  }, [isMobileView]);

  // Handle browser back button on mobile: go to conversation list instead of leaving the page
  useEffect(() => {
    const handlePopState = () => {
      if (programmaticBackRef.current) {
        programmaticBackRef.current = false;
        return;
      }
      if (isMobileViewRef.current && selectedConversationRef.current) {
        setSelectedConversation(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Refocus input after message is sent
  useEffect(() => {
    if (shouldRefocusRef.current && newMessage === "") {
      const inputRef = isMobileView ? mobileInputRef : desktopInputRef;
      if (inputRef.current) {
        requestAnimationFrame(() => {
          inputRef.current.focus();
        });
      }
      shouldRefocusRef.current = false;
    }
  }, [newMessage, isMobileView]);

  // Auto-focus input when conversation is selected
  useEffect(() => {
    if (selectedConversation && !loadingMessages) {
      const inputRef = isMobileView ? mobileInputRef : desktopInputRef;
      if (inputRef.current) {
        setTimeout(() => {
          inputRef.current?.focus();
        }, 100);
      }
    }
  }, [selectedConversation?.id, loadingMessages, isMobileView]);

  // Fetch property details for a conversation.
  //
  // The `propertyDetails[propertyId]` guard alone was not enough: it reads a
  // value captured in this closure, so when the list mounts and fires one call
  // per conversation, several conversations sharing a property (a host with
  // repeat threads, or the same listing enquired about twice) all saw an empty
  // map and each issued its own request for the same id. `inFlightPropertiesRef`
  // dedupes across those concurrent callers, so the list costs exactly one
  // request per *distinct* property.
  const fetchPropertyDetails = async (propertyId) => {
    if (!propertyId || propertyDetails[propertyId]) return;
    if (inFlightPropertiesRef.current.has(propertyId)) return;

    inFlightPropertiesRef.current.add(propertyId);
    try {
      const res = await fetch(`${API_BASE_URL}/properties/${propertyId}`);
      const json = await res.json().catch(() => ({}));
      if (json.success && json.data) {
        setPropertyDetails(prev => ({
          ...prev,
          [propertyId]: json.data
        }));
        setCachedProperty(propertyId, json.data);
        setFailedProperties((prev) => {
          if (!prev[propertyId]) return prev;
          const { [propertyId]: _ok, ...rest } = prev;
          return rest;
        });
      } else {
        // A listing that no longer exists (404) is settled, not a failure worth a
        // banner: retrying cannot bring it back. Anything else may be transient.
        setFailedProperties((prev) => (prev[propertyId] ? prev : { ...prev, [propertyId]: res.status === 404 ? "gone" : true }));
      }
    } catch (err) {
      console.error("Error fetching property:", err);
      setFailedProperties((prev) => (prev[propertyId] ? prev : { ...prev, [propertyId]: true }));
    } finally {
      // Always release, so a transient failure can be retried on the next
      // render pass instead of wedging that property as permanently "loading".
      inFlightPropertiesRef.current.delete(propertyId);
    }
  };

  // Prevent page scroll and hide footer on mount. The lists and the thread are
  // the only scrollers here. Locking <body> alone does not do it: globals.css
  // gives <html> overflow-x: hidden, which makes <html> (not <body>) the page's
  // scroller, so on phones the page itself scrolled under the conversation
  // list — a fling past its end moved the screen instead, and the way back up
  // took an extra fling.
  useEffect(() => {
    const html = document.documentElement;
    const prevHtmlOverflow = html.style.overflow;
    html.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    const footer = document.querySelector('footer');
    if (footer) footer.style.display = 'none';
    
    return () => {
      html.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = '';
      if (footer) footer.style.display = '';
    };
  }, []);

  // Hide bottom navigation when in mobile chat view
  useEffect(() => {
    if (isMobileView && selectedConversation) {
      // Hide bottom navigation when viewing a chat on mobile
      const bottomNav = document.querySelector('nav.fixed.bottom-0');
      if (bottomNav) bottomNav.style.display = 'none';
      
      return () => {
        if (bottomNav) bottomNav.style.display = '';
      };
    }
  }, [isMobileView, selectedConversation]);

  // Check mobile view
  useEffect(() => {
    const checkMobile = () => setIsMobileView(window.innerWidth < 1024);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Handle mobile viewport height for keyboard
  const [mobileViewportHeight, setMobileViewportHeight] = useState("100vh");
  const initialViewportHeight = useRef(null);
  const isKeyboardOpenRef = useRef(false);
  const isManualToggleRef = useRef(false);
  const inputFocusedRef = useRef(false);
  const lastKeyboardStateRef = useRef(false);
  
  // Set initial viewport height once on mount (before any keyboard opens)
  useEffect(() => {
    if (typeof window !== "undefined" && initialViewportHeight.current === null) {
      // Use screen height as baseline since it doesn't change with keyboard
      initialViewportHeight.current = window.screen.height * 0.85; // Approximate usable viewport
      // Or use innerHeight if visualViewport not available
      if (window.visualViewport) {
        initialViewportHeight.current = window.visualViewport.height;
      } else {
        initialViewportHeight.current = window.innerHeight;
      }
    }
  }, []);
  
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isMobileView || !selectedConversation) return;

    // Capture initial height when entering chat (keyboard should be closed)
    // Only set if we don't have a value yet or if current viewport is larger (keyboard closed)
    const currentVpHeight = window.visualViewport?.height || window.innerHeight;
    if (initialViewportHeight.current === null || currentVpHeight > initialViewportHeight.current) {
      initialViewportHeight.current = currentVpHeight;
    }

    // Keeps the message box above the keyboard on Android Chrome (lib/chat/keyboardViewport)
    const keyboardViewport = createKeyboardViewport();

    const updateHeight = () => {
      if (window.visualViewport) {
        const currentHeight = window.visualViewport.height;

        // Detect keyboard open/close (keyboard is open if viewport shrinks by more than 150px)
        const heightDiff = initialViewportHeight.current - currentHeight;
        const keyboardNowOpen = heightDiff > 150;
        setMobileViewportHeight(`${keyboardViewport.height(keyboardNowOpen)}px`);
        const wasKeyboardOpen = isKeyboardOpenRef.current;
        const keyboardStateChanged = keyboardNowOpen !== wasKeyboardOpen;
        
        // Only auto-toggle if keyboard state actually changed
        if (keyboardStateChanged) {
          // Update keyboard state first
          isKeyboardOpenRef.current = keyboardNowOpen;
          lastKeyboardStateRef.current = keyboardNowOpen;
          
          // Only auto-toggle if not a manual toggle
          if (!isManualToggleRef.current) {
            if (keyboardNowOpen) {
              // Keyboard just opened - auto-collapse
              setShowPropertyInfo(false);
              // Stay pinned to the bottom while the keyboard animates — but
              // only if the reader was there; a thread scrolled up keeps its
              // place (see lib/chat/threadPosition).
              holdThreadPosition(() => messagesContainerRef.current);
            } else {
              // Keyboard just closed - auto-expand
              setShowPropertyInfo(true);
            }
          }
          // Always reset manual toggle flag when keyboard state changes
          isManualToggleRef.current = false;
        }
      } else {
        setMobileViewportHeight(`${window.innerHeight}px`);
      }
    };

    // Backup: Use focus/blur events for keyboard detection (more reliable on some Android devices)
    const handleFocusIn = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
        inputFocusedRef.current = true;

        // Keep the thread where the reader was while the keyboard opens
        // (pinned to the bottom only if it already was there).
        holdThreadPosition(() => messagesContainerRef.current);

        // Small delay to let viewport resize event fire first
        setTimeout(() => {
          const keyboardStateChanged = !lastKeyboardStateRef.current;
          if (inputFocusedRef.current && !isKeyboardOpenRef.current) {
            // Keyboard likely opened via focus
            isKeyboardOpenRef.current = true;
            lastKeyboardStateRef.current = true;
            if (keyboardStateChanged && !isManualToggleRef.current) {
              setShowPropertyInfo(false);
            }
            if (keyboardStateChanged) {
              isManualToggleRef.current = false;
            }
          }
        }, 300);
      }
    };

    const handleFocusOut = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
        inputFocusedRef.current = false;
        // Small delay to check if focus moved to another input
        setTimeout(() => {
          const keyboardStateChanged = lastKeyboardStateRef.current;
          if (!inputFocusedRef.current && isKeyboardOpenRef.current) {
            // Keyboard likely closed via blur
            isKeyboardOpenRef.current = false;
            lastKeyboardStateRef.current = false;
            if (keyboardStateChanged && !isManualToggleRef.current) {
              setShowPropertyInfo(true);
            }
            if (keyboardStateChanged) {
              isManualToggleRef.current = false;
            }
          }
        }, 300);
      }
    };

    // Initial check
    updateHeight();

    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", updateHeight);
      window.visualViewport.addEventListener("scroll", updateHeight);
    }
    window.addEventListener("resize", updateHeight);
    
    // Add focus/blur listeners as backup
    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("focusout", handleFocusOut);

    // Lock body scroll
    const scrollY = window.scrollY;
    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.overflow = "hidden";

    return () => {
      if (window.visualViewport) {
        window.visualViewport.removeEventListener("resize", updateHeight);
        window.visualViewport.removeEventListener("scroll", updateHeight);
      }
      window.removeEventListener("resize", updateHeight);
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("focusout", handleFocusOut);
      keyboardViewport.dispose();

      // Restore body scroll
      document.body.style.position = "";
      document.body.style.top = "";
      document.body.style.left = "";
      document.body.style.right = "";
      document.body.style.overflow = "";
      window.scrollTo(0, scrollY);
      
      // Reset keyboard state on unmount but keep initial height
      isKeyboardOpenRef.current = false;
      inputFocusedRef.current = false;
    };
  }, [isMobileView, selectedConversation]);

  // Handle manual toggle of property info
  const handleTogglePropertyInfo = () => {
    isManualToggleRef.current = true;
    setShowPropertyInfo(prev => !prev);
  };

  // Reset dropdown to expanded when conversation changes
  useEffect(() => {
    if (selectedConversation) {
      setShowPropertyInfo(true);
      isManualToggleRef.current = false;
      lastKeyboardStateRef.current = false;
      isKeyboardOpenRef.current = false;
    }
  }, [selectedConversation?.id]);

  // Scroll to bottom of messages - only on initial load or new messages
  const scrollToBottom = (smooth = false) => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ 
        behavior: smooth ? 'smooth' : 'auto',
        block: 'end'
      });
    }
  };

  const scrollToLatest = () => {
    setNewBelow(false);
    scrollToBottom(true);
  };

  // Follow the thread: instantly on the first render of a thread; smoothly
  // for a new message when the reader was at the bottom or sent it; not at
  // all when they were reading older messages (the control above offers the
  // way down and says something new is waiting).
  const prevMessagesLength = useRef(0);
  useEffect(() => {
    if (messages.length === 0) return;
    const prev = prevMessagesLength.current;
    prevMessagesLength.current = messages.length;
    if (prev === 0) {
      scrollToBottom(false);
      return;
    }
    if (messages.length <= prev) return;
    const last = messages[messages.length - 1];
    const own = !!last && !!userId && String(last.senderId) === String(userId);
    if (own || nearBottomRef.current) {
      scrollToBottom(true);
    } else {
      setNewBelow(true);
      setShowScrollToLatest(true);
    }
  }, [messages.length]);

  // Reset message count when conversation changes
  useEffect(() => {
    prevMessagesLength.current = 0;
    nearBottomRef.current = true;
    setNewBelow(false);
    setShowScrollToLatest(false);
  }, [selectedConversation?.id]);

  // Scroll to bottom when conversation is selected
  useEffect(() => {
    if (selectedConversation && messages.length > 0) {
      // Small delay to ensure DOM is ready
      setTimeout(() => {
        scrollToBottom(false);
      }, 100);
    }
  }, [selectedConversation?.id]);

  // Initialize auth
  useEffect(() => {
    let storedToken = localStorage.getItem("token");
    if (!storedToken) {
      goToLogin(router);
      return;
    }
    
    try {
      storedToken = JSON.parse(storedToken);
    } catch (e) {}
    
    setToken(storedToken);

    try {
      const payload = JSON.parse(atob(storedToken.split(".")[1]));
      setUserId(payload.userId);
    } catch (e) {
      goToLogin(router);
    }
  }, [router]);

  // Load conversations and connect socket
  const unsubscribeConnectionRef = useRef(null);
  const handlersRef = useRef(null);
  const refreshConversationsRef = useRef(null);
  // Message ids already counted towards a list badge (bounded)
  const seenMessageIdsRef = useRef(new Set());
  const rememberSeen = (id) => {
    if (!id || seenMessageIdsRef.current.has(id)) return false;
    seenMessageIdsRef.current.add(id);
    if (seenMessageIdsRef.current.size > 1000) {
      seenMessageIdsRef.current = new Set([...seenMessageIdsRef.current].slice(-500));
    }
    return true;
  };
  const initCalledRef = useRef(false); // Prevent duplicate init in StrictMode
  
  // Clear stale sessionStorage on mount (in case of hard refresh)
  useEffect(() => {
    // Reset init state on fresh mount
    initCalledRef.current = false;
  }, []);
  
  useEffect(() => {
    if (!token || !userId) return;

    // Prevent duplicate fetch in React StrictMode and mobile remounts
    if (initCalledRef.current) {
      console.log("[Messages] Init already called, skipping duplicate");
      return;
    }
    
    // Additional check: prevent rapid re-initialization within 2 seconds
    const lastInitTime = sessionStorage.getItem('messages_last_init');
    const now = Date.now();
    if (lastInitTime && (now - parseInt(lastInitTime, 10)) < 2000) {
      console.log("[Messages] Init called too recently, skipping (mobile protection)");
      // Only skip a true duplicate: this mount already registered its socket
      // handlers. A populated list is not that — a hard reload within 2 s
      // (no unmount cleanup, so the flag survives; the list comes from the
      // sessionStorage cache) used to skip init() and leave the page without
      // socket handlers or a connection subscription: stuck on "connecting",
      // send disabled, no real-time messages until the next reload.
      if (handlersRef.current) {
        return;
      }
    }
    
    initCalledRef.current = true;
    sessionStorage.setItem('messages_last_init', now.toString());

    // Silent list refresh used after a reconnect and when the server announces
    // a conversation we have not seen; joins any new room. Never touches
    // `loading` and never replaces the list with nothing.
    refreshConversationsRef.current = async () => {
      try {
        const res = await fetch(`${chatUrl}/api/chat/conversations?role=guest`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          clearSession();
          goToLogin(router);
          return;
        }
        const fresh = await res.json();
        if (!fresh.success) {
          // Only worth telling the user when there is nothing on screen.
          if (conversationsRef.current.length === 0) setListError(true);
          return;
        }
        const list = (fresh.data || [])
          .filter((conv) => conv.lastMessage)
          .sort((a, b) => {
            const timeA = a.lastMessage?.sentAt ? new Date(a.lastMessage.sentAt) : new Date(0);
            const timeB = b.lastMessage?.sentAt ? new Date(b.lastMessage.sentAt) : new Date(0);
            return timeB - timeA;
          });
        setListError(false);
        if (list.length === 0 && conversationsRef.current.length > 0) return;
        setConversations(list);
        list.forEach((conv) => {
          socketManager.joinRoom(conv.id);
          if (conv.propertyId) fetchPropertyDetails(conv.propertyId);
        });
      } catch (err) {
        console.error("[Messages] Conversation refresh failed:", err);
        if (conversationsRef.current.length === 0) setListError(true);
      }
    };

    async function init() {
      // True once the list request answered: a later failure (socket setup)
      // must not turn a genuinely empty inbox into an error screen.
      let listAnswered = false;
      try {
        // Revalidate silently when we already painted a cached list — flipping
        // `loading` here would tear it down and reintroduce the very flash this
        // cache exists to remove.
        if (conversationsRef.current.length === 0 && !quietInitRef.current) setLoading(true);

        // Connection state first: the shared socket is usually up already, and
        // Send must not wait for the list round trip to become usable.
        if (!unsubscribeConnectionRef.current) {
          unsubscribeConnectionRef.current = socketManager.onConnectionChange((state) => {
            setConnectionStatus(state);
          });
        }

        // A deep-linked thread that is already in the cached list opens now;
        // the fresh list below confirms it (or closes it if it is gone).
        const cachedTarget = conversationIdFromUrl
          ? conversationsRef.current.find((c) => c.id === conversationIdFromUrl)
          : null;
        if (cachedTarget && !selectedConversationRef.current) setSelectedConversation(cachedTarget);

        const res = await fetch(`${chatUrl}/api/chat/conversations?role=guest`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          // The account's session is gone (signed out everywhere, banned,
          // expired): nothing cached for it may stay on this device.
          clearSession();
          goToLogin(router);
          return;
        }
        // A non-JSON reply (gateway error page) is a failure like any other.
        const data = await res.json().catch(() => null);

        if (!data?.success) {
          if (conversationsRef.current.length === 0) setListError(true);
        } else {
          listAnswered = true;
          setListError(false);
          const allConvs = data.data || [];
          
          // Server already filters by role=guest — only need to filter empty convos
          const guestConversations = allConvs.filter((conv) => conv.lastMessage);
          
          // Sort by last message time (most recent first)
          const sortedConversations = guestConversations.sort((a, b) => {
            const timeA = a.lastMessage?.sentAt ? new Date(a.lastMessage.sentAt) : new Date(0);
            const timeB = b.lastMessage?.sentAt ? new Date(b.lastMessage.sentAt) : new Date(0);
            return timeB - timeA;
          });
          
          setConversations(sortedConversations);
          
          // Auto-select conversation from URL if provided
          if (conversationIdFromUrl) {
            const targetConv = sortedConversations.find(c => c.id === conversationIdFromUrl);
            if (!targetConv && cachedTarget && selectedConversationRef.current?.id === cachedTarget.id) {
              setSelectedConversation(null);
            }
            if (targetConv) {
              setSelectedConversation(targetConv);
              // Clear the URL param to avoid re-selecting on refresh. Through
              // the native History API, which Next syncs into usePathname /
              // useSearchParams without a navigation: router.replace() fetched
              // the route again and, in WebKit, remounted this page a moment
              // later — the deep-linked thread was deselected and the list
              // shown (every later message arrived with the thread closed).
              window.history.replaceState(window.history.state, '', '/messages');
            }
          }
          
          sortedConversations.forEach(conv => {
            if (conv.propertyId) {
              fetchPropertyDetails(conv.propertyId);
            }
          });
        }

        const socket = socketManager.getSocket(token);
        if (!socket) return;

        // (connection state is subscribed at the top of init)

        const handleConnect = () => {
          const reconnect = hasConnectedOnceRef.current;
          if (reconnect) setReconnectTick((t) => t + 1);
          hasConnectedOnceRef.current = true;
          // Join the rooms of every conversation we know (the current list,
          // not the snapshot from the first load); on a reconnect also refresh
          // the list — nothing the server pushed while we were away arrived.
          conversationsRef.current.forEach((conv) => {
            socketManager.joinRoom(conv.id);
          });
          if (reconnect) refreshConversationsRef.current?.();
        };

        const handleDisconnect = () => {
          // Connection state is now managed by socketManager
        };
        
        const handleNewMessage = (msgData) => {
          const currentConversation = selectedConversationRef.current;
          
          // Only process messages for guest conversations
          const isGuestConversation = conversationsRef.current.some(
            (conv) => conv.id === msgData.conversationId
          );
          
          if (!isGuestConversation) return;

          notifyServerMessageRef.current?.(msgData.message);
          // A logical message bumps the local badge once, however many times
          // its event arrives (retries re-broadcast) and never for our own
          // sends from another tab or device.
          const countsAsUnread = msgData.message.senderId !== userId && rememberSeen(msgData.message.id);

          if (currentConversation && msgData.conversationId === currentConversation.id) {
            setMessages(prev => {
              // Check if message already exists by id OR by clientMessageId (for optimistic updates)
              const existingIndex = prev.findIndex(m => 
                m.id === msgData.message.id || 
                (msgData.message.clientMessageId && (m.id === msgData.message.clientMessageId || m.clientMessageId === msgData.message.clientMessageId))
              );
              
              if (existingIndex !== -1) {
                // Replace optimistic message with server message
                const updated = [...prev];
                updated[existingIndex] = msgData.message;
                return updated;
              }
              return [...prev, msgData.message];
            });
          }
          
          setConversations(prev => {
            const updated = prev.map(conv => {
              if (conv.id === msgData.conversationId) {
                return {
                  ...conv,
                  lastMessage: {
                    content: msgData.message.content?.text || '',
                    senderId: msgData.message.senderId,
                    sentAt: msgData.message.createdAt,
                  },
                  unreadCount: {
                    ...conv.unreadCount,
                    [userId]: currentConversation?.id === msgData.conversationId
                      ? 0
                      : (conv.unreadCount?.[userId] || 0) + (countsAsUnread ? 1 : 0),
                  },
                };
              }
              return conv;
            });
            // Sort by last message time
            return updated.sort((a, b) => {
              const timeA = a.lastMessage?.sentAt ? new Date(a.lastMessage.sentAt) : new Date(0);
              const timeB = b.lastMessage?.sentAt ? new Date(b.lastMessage.sentAt) : new Date(0);
              return timeB - timeA;
            });
          });
        };

        // Listen for read receipts
        const handleMessageRead = (readData) => {
          const { conversationId, messageIds, userId: readerId, timestamp } = readData;
          // Read by me in another tab or on another device: the server has
          // zeroed that thread's unread, so the row here must not keep it.
          if (readerId === userId) {
            setConversations((prev) =>
              prev.map((conv) =>
                conv.id === conversationId && (conv.unreadCount?.[userId] || 0) > 0
                  ? { ...conv, unreadCount: { ...conv.unreadCount, [userId]: 0 } }
                  : conv
              )
            );
          }
          if (selectedConversationRef.current?.id === conversationId) {
            setMessages((prev) =>
              prev.map((msg) =>
                messageIds.includes(msg.id) && !(msg.readBy || []).some((r) => r.userId === readerId)
                  ? {
                      ...msg,
                      readBy: [...(msg.readBy || []), { userId: readerId, readAt: timestamp }],
                    }
                  : msg
              )
            );
          }
        };

        // Listen for typing updates
        const handleTypingUpdate = (data) => {
          const { conversationId, userId: typingUserId, isTyping } = data;
          // Update typing users map for ALL conversations (not just selected)
          setTypingUsers((prev) => {
            const updated = new Map(prev);
            const convTypingUsers = updated.get(conversationId) || new Set();
            
            if (isTyping) {
              convTypingUsers.add(typingUserId);
            } else {
              convTypingUsers.delete(typingUserId);
            }
            
            if (convTypingUsers.size > 0) {
              updated.set(conversationId, convTypingUsers);
            } else {
              updated.delete(conversationId);
            }
            
            return updated;
          });
        };

        // A conversation this page does not know yet (a new inquiry, a thread
        // created on another device) announces itself through the unread push
        // (`conversationId` is additive on that event): refresh the list and
        // join its room instead of waiting for a reload.
        const handleUnreadUpdate = (data) => {
          const id = data?.conversationId;
          if (!id || conversationsRef.current.some((c) => c.id === id)) return;
          refreshConversationsRef.current?.();
        };

        handlersRef.current = { handleConnect, handleDisconnect, handleNewMessage, handleMessageRead, handleTypingUpdate, handleUnreadUpdate };
        // The shared socket is usually connected before this handler exists;
        // the next "connect" it sees is then a RE-connect (thread and list
        // must be re-fetched), not the first one.
        hasConnectedOnceRef.current = socket.connected;
        socket.on("connect", handleConnect);
        socket.on("disconnect", handleDisconnect);
        socket.on("message:new", handleNewMessage);
        socket.on("message:read", handleMessageRead);
        socket.on("typing:update", handleTypingUpdate);
        socket.on("unread:update", handleUnreadUpdate);

        // Initial connection status is handled by socketManager.onConnectionChange

        socketRef.current = socket;
      } catch (err) {
        console.error("Init error:", err);
        setConnectionStatus("error");
        if (!listAnswered && conversationsRef.current.length === 0) setListError(true);
      } finally {
        quietInitRef.current = false;
        setLoading(false);
        setListRetrying(false);
      }
    }

    init();

    return () => {
      // Reset init flag on cleanup (for hot reload, not StrictMode)
      // Note: In StrictMode, cleanup runs before second mount, so we don't reset here
      // The flag prevents the second mount from fetching again
      
      // Clear the mobile protection flag on unmount so fresh page loads work
      sessionStorage.removeItem('messages_last_init');
      
      // Unsubscribe from connection state changes
      if (unsubscribeConnectionRef.current) {
        unsubscribeConnectionRef.current();
        unsubscribeConnectionRef.current = null;
      }
      if (socketRef.current) {
        // Remove exactly our handlers. off(event) with no handler would also
        // strip the socket manager's own listeners from the shared singleton.
        const s = socketRef.current;
        const h = handlersRef.current;
        if (h) {
          s.off("connect", h.handleConnect);
          s.off("disconnect", h.handleDisconnect);
          s.off("message:new", h.handleNewMessage);
          s.off("message:read", h.handleMessageRead);
          s.off("typing:update", h.handleTypingUpdate);
          s.off("unread:update", h.handleUnreadUpdate);
        }
        handlersRef.current = null;
        socketManager.releaseSocket();
      }
    };
  }, [token, userId, chatUrl, initNonce]);

  // Load messages when conversation is selected
  useEffect(() => {
    if (!selectedConversation || !token) return;

    // A slow fetch for the thread the user just left must not land on the
    // one now open: switching Nisha → Aishwar while Nisha's history was still
    // in flight painted Nisha's messages under Aishwar's header until
    // Aishwar's own response replaced them. The cleanup marks this request
    // stale and its result (and its loading flag) is dropped.
    let stale = false;
    const conversationId = selectedConversation.id;

    // Paint the thread as it was last seen (this device, this account) and
    // revalidate; otherwise clear it so no other thread's messages linger.
    const cached = getCachedThread(userId || bootstrap.userId, "guest", conversationId);
    setMessages(cached ? (reconcileHistoryRef.current ? reconcileHistoryRef.current(cached) : cached) : []);

    async function loadMessages() {
      setLoadingMessages(!cached);
      try {
        const res = await fetch(
          `${chatUrl}/api/chat/conversations/${conversationId}/messages?limit=50`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const data = await res.json();
        if (stale) return;

        if (data.success && data.data) {
          const sortedMessages = (data.data.data || []).sort((a, b) =>
            new Date(a.createdAt) - new Date(b.createdAt)
          );
          sortedMessages.forEach((m) => notifyServerMessageRef.current?.(m));
          setMessages(reconcileHistoryRef.current ? reconcileHistoryRef.current(sortedMessages) : sortedMessages);
        }

        // Through the manager so the room is tracked (deduped, re-joined
        // after a reconnect) instead of a bare emit it never learns about.
        socketManager.joinRoom(conversationId);
      } catch (err) {
        if (!stale) console.error("Load messages error:", err);
      } finally {
        if (!stale) setLoadingMessages(false);
      }
    }

    loadMessages();
    return () => {
      stale = true;
    };
  }, [selectedConversation?.id, token, chatUrl, userId]);

  // Keep the open thread's device copy current: history, live messages and
  // read receipts are what the next visit paints first. Only this thread's
  // server messages are kept (threadCache filters by conversation and drops
  // local, unsent copies).
  const cacheConversationId = selectedConversation?.id;
  useEffect(() => {
    if (!cacheConversationId || loadingMessages) return;
    setCachedThread(userId || bootstrap.userId, "guest", cacheConversationId, messages);
  }, [messages, cacheConversationId, loadingMessages, userId, bootstrap.userId]);

  // After a reconnect, re-fetch the open thread and merge it into what is on
  // screen: server copies replace optimistic ones (by id / clientMessageId),
  // missed messages are appended, unresolved local sends are kept.
  const reconnectConversationId = selectedConversation?.id;
  useEffect(() => {
    if (!reconnectTick || !reconnectConversationId || !token) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `${chatUrl}/api/chat/conversations/${reconnectConversationId}/messages?limit=50`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const data = await res.json();
        if (cancelled || !data.success || !data.data) return;
        const fetched = data.data.data || [];
        fetched.forEach((m) => notifyServerMessageRef.current?.(m));
        setMessages((prev) => {
          const byKey = new Map();
          const keyOf = (m) => m.clientMessageId || m.id;
          for (const m of prev) byKey.set(keyOf(m), m);
          for (const m of fetched) byKey.set(keyOf(m), m);
          return [...byKey.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
        });
      } catch (err) {
        console.error("Reconnect refetch error:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reconnectTick, reconnectConversationId, token, chatUrl]);

  // Track messages we've already marked as read to prevent infinite loops
  const markedAsReadRef = useRef(new Set());

  // Reset marked as read when conversation changes
  useEffect(() => {
    markedAsReadRef.current = new Set();
  }, [selectedConversation?.id]);

  // Mark messages as read when viewing conversation (handles new incoming messages)
  // Only mark as read when page is visible (not in background tab)
  useEffect(() => {
    // Don't mark as read if page is not visible (tab in background)
    if (!isPageVisible) return;
    if (!selectedConversation || !messages.length || !socketRef.current || !socketRef.current.connected) return;

    // IMPORTANT: Only process messages that belong to the CURRENT conversation
    // This prevents stale message IDs from being sent when switching conversations
    const currentConversationMessages = messages.filter(
      (m) => m.conversationId === selectedConversation.id
    );

    if (currentConversationMessages.length === 0) return;

    const unreadMessageIds = currentConversationMessages
      .filter(
        (m) =>
          m.senderId !== userId &&
          !(m.readBy || []).some((r) => r.userId === userId) &&
          !markedAsReadRef.current.has(m.id) // Don't re-mark messages we've already sent read receipt for
      )
      .map((m) => m.id);

    if (unreadMessageIds.length > 0) {
      // Mark these as "sent read receipt" immediately to prevent re-sending
      unreadMessageIds.forEach(id => markedAsReadRef.current.add(id));

      socketRef.current.emit("message:read", {
        conversationId: selectedConversation.id,
        messageIds: unreadMessageIds,
      });

      // Update local unread count
      setConversations((prev) =>
        prev.map((conv) =>
          conv.id === selectedConversation.id
            ? {
                ...conv,
                unreadCount: { ...conv.unreadCount, [userId]: 0 },
              }
            : conv
        )
      );
      // The badge follows the server's unread:update push for this read (sent
      // to the reader's user room); a REST refresh here only raced it.
    }
  }, [selectedConversation?.id, messages, userId, isPageVisible]);

  // Typing indicator functions - defined before sendMessage
  const emitTypingStart = useCallback(() => {
    if (!socketRef.current || !selectedConversation || isTypingRef.current) return;
    isTypingRef.current = true;
    socketRef.current.emit("typing:start", { conversationId: selectedConversation.id });
  }, [selectedConversation]);

  const emitTypingStop = useCallback(() => {
    if (!socketRef.current || !selectedConversation || !isTypingRef.current) return;
    isTypingRef.current = false;
    socketRef.current.emit("typing:stop", { conversationId: selectedConversation.id });
  }, [selectedConversation]);

  const handleInputChange = useCallback((value) => {
    setNewMessage(value);
    
    // Emit typing start
    if (value.trim()) {
      emitTypingStart();
      
      // Clear existing timeout
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      
      // Auto-stop typing after 3 seconds of inactivity
      typingTimeoutRef.current = setTimeout(() => {
        emitTypingStop();
      }, 3000);
    } else {
      // Input is empty, stop typing
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      emitTypingStop();
    }
  }, [emitTypingStart, emitTypingStop]);

  // Cleanup typing timeout on unmount or conversation change
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      emitTypingStop();
    };
  }, [selectedConversation?.id, emitTypingStop]);

  const sendMessage = async () => {
    // same gate as the send button: typing is allowed while reconnecting,
    // sending is not (the draft simply stays in the composer)
    if (!newMessage.trim() || !selectedConversation || sending || connectionStatus !== "connected") return;

    // Stop typing indicator when sending
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    emitTypingStop();

    setSending(true);
    const text = newMessage.trim();
    const quoted = replyTo;
    cancelReply();

    try {
      // Optimistic bubble + emit with ack timeout; see useSendLifecycle
      sendViaLifecycle({ text, replyTo: quoted });

      // Mark that we should refocus after message is cleared
      shouldRefocusRef.current = true;
      setNewMessage("");
      
      // Direct focus for desktop - more reliable than useEffect
      if (!isMobileView && desktopInputRef.current) {
        setTimeout(() => {
          desktopInputRef.current?.focus();
        }, 0);
      }
    } catch (error) {
      console.error("Error sending message:", error);
    } finally {
      setSending(false);
    }
  };

  const handleSelectConversation = (conv) => {
    // Swap the thread out in the same render as the header: otherwise the new
    // thread's header paints once over the previous thread's messages before
    // the load effect clears them.
    if (conv.id !== selectedConversationRef.current?.id) {
      // Last-seen copy of the thread (if any) paints now; the load effect
      // below revalidates it.
      const cached = getCachedThread(userId || bootstrap.userId, "guest", conv.id);
      setMessages(cached ? (reconcileHistoryRef.current ? reconcileHistoryRef.current(cached) : cached) : []);
      if (token) setLoadingMessages(!cached); // the load effect below takes it from here
    }
    setSelectedConversation(conv);
    setShowReservation(true);
    setShowPropertyInfo(true);
    // Don't clear typing users - we track per conversation now
    if (conv.propertyId && !propertyDetails[conv.propertyId]) {
      fetchPropertyDetails(conv.propertyId);
    }
    // Push a history entry on mobile so the browser back button returns to the list
    if (isMobileViewRef.current) {
      history.pushState({ conversationSelected: true }, '');
    }
  };

  const handleBackToList = () => {
    setSelectedConversation(null);
    // Sync browser history when navigating back via the arrow button
    if (isMobileViewRef.current && history.state?.conversationSelected) {
      programmaticBackRef.current = true;
      history.back();
    }
  };

  // "Settled" = the details are here OR their request failed: either way the row
  // renders with real data / the row's own fallbacks instead of a skeleton.
  const isPropertyLoaded = (conv) =>
    Boolean(conv && (propertyDetails[conv.propertyId] || failedProperties[conv.propertyId]));

  // Some rows are showing fallbacks because their property request failed.
  const hasFailedProperties = conversations.some(
    (conv) => conv.propertyId && failedProperties[conv.propertyId] === true && !propertyDetails[conv.propertyId],
  );
  // One request per DISTINCT failed property (fetchPropertyDetails dedupes),
  // and only when the user presses the button.
  const retryFailedProperties = () => {
    const ids = [...new Set(conversations.map((c) => c.propertyId).filter((id) => id && failedProperties[id] === true && !propertyDetails[id]))];
    setFailedProperties((prev) => {
      const next = { ...prev };
      ids.forEach((id) => delete next[id]); // settled "gone" listings stay settled
      return next;
    });
    ids.forEach((id) => fetchPropertyDetails(id));
  };
  const retryConversations = async () => {
    if (listRetrying) return;
    setListRetrying(true);
    // init() never reached the socket setup (the first request threw): refetching
    // the list alone would leave Send disabled and no live updates until a reload,
    // so run init() again in full.
    if (!handlersRef.current) {
      initCalledRef.current = false;
      quietInitRef.current = true;
      sessionStorage.removeItem('messages_last_init');
      setInitNonce((n) => n + 1);
      return; // init()'s finally clears listRetrying
    }
    try {
      await refreshConversationsRef.current?.();
    } finally {
      setListRetrying(false);
    }
  };

  // Only the first name, for privacy (see hostFirstName).
  const getHostName = (conv) => hostFirstName(conv, propertyDetails);

  // Get property info from cached details
  const getPropertyInfo = (conv) => {
    const property = propertyDetails[conv.propertyId];
    return {
      title: property?.title || 'Property',
      image: property?.images?.[0] || property?.photos?.[0] || null,
      type: property?.propertyType || property?.type || 'Entire home',
      hostName: getHostName(conv),
      hostImage: property?.host?.profilePicture || null,
      location: getPropertyLocation(property),
      price: property?.basePrice || property?.price?.base || null,
    };
  };

  const getPropertyLocation = (property) => {
    if (!property) return "";
    const city = property.address?.city || property.city;
    const state = property.address?.state || property.state;
    const parts = [city, state].filter(Boolean);
    return parts.join(", ");
  };

  const formatTime = (date) => {
    if (!date) return '';
    const d = new Date(date);
    const now = new Date();
    const diff = now - d;
    
    if (diff < 86400000) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    } else if (diff < 604800000) {
      return d.toLocaleDateString([], { weekday: 'short' });
    }
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  const formatMessageTime = (date) => {
    if (!date) return "";
    return new Date(date).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  const formatMessageDate = (date) => {
    if (!date) return "";
    const d = new Date(date);
    const now = new Date();
    
    // Compare calendar days, not time difference
    const messageDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffTime = today - messageDate;
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) {
      return d.toLocaleDateString([], { weekday: "long" });
    }
    return d.toLocaleDateString([], {
      weekday: "long",
      month: "short",
      day: "numeric",
    });
  };

  // Group messages by date
  const groupedMessages = messages.reduce((groups, message) => {
    const date = formatMessageDate(message.createdAt);
    if (!groups[date]) groups[date] = [];
    groups[date].push(message);
    return groups;
  }, {});

  const filteredConversations = conversations.filter(conv => {
    if (searchQuery) {
      const propInfo = getPropertyInfo(conv);
      const searchLower = searchQuery.toLowerCase();
      const matchesHost = propInfo.hostName.toLowerCase().includes(searchLower);
      const matchesProperty = propInfo.title.toLowerCase().includes(searchLower);
      if (!matchesHost && !matchesProperty) {
        return false;
      }
    }
    if (filter === "unread") {
      return (conv.unreadCount?.[userId] || 0) > 0;
    }
    return true;
  });

  const totalUnread = conversations.reduce((sum, conv) => sum + (conv.unreadCount?.[userId] || 0), 0);

  // Helper to check if someone is typing in a conversation
  const isConversationTyping = (convId) => {
    const typingSet = typingUsers.get(convId);
    return typingSet && typingSet.size > 0;
  };

  // Cold start only — with a cached list we render it immediately and
  // revalidate behind the scenes, so this branch is skipped entirely on a
  // revisit. Same component as page.jsx's Suspense fallback so there is one
  // loading appearance for this route, not three.
  if (loading) {
    return <MessagesSkeleton />;
  }


  // Reservation sidebar. Rendered by a plain function call, not as a nested
  // component: a component type created inside render is a new type on every
  // render, so React unmounted and remounted the whole panel on each
  // keystroke in the composer — the property photo went back through its
  // skeleton and blinked while typing.
  const renderReservationSidebar = () => {
    if (!selectedConversation || !showReservation) return null;

    const propInfo = getPropertyInfo(selectedConversation);
    const loaded = isPropertyLoaded(selectedConversation);

    return (
      <div className="w-[280px] border-l bg-white flex-shrink-0 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-3 h-[52px] border-b flex items-center justify-between flex-shrink-0">
          <h3 className="font-semibold text-sm">Reservation</h3>
          <button
            onClick={() => setShowReservation(false)}
            className="p-1 hover:bg-gray-100 rounded-full"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-3">
          {/* Property Image & Status */}
          <div className="relative rounded-lg overflow-hidden bg-gray-100 aspect-video mb-3">
            <div className="absolute top-2 left-2 z-10 bg-primaryGreen text-white text-[10px] px-2 py-0.5 rounded-full font-medium">
              ENQUIRY SENT
            </div>
            {!loaded ? (
              <Skeleton className="w-full h-full" />
            ) : propInfo.image ? (
              <ImageWithSkeleton
                src={propInfo.image}
                alt={propInfo.title}
                fill
                className="object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-lightGreen to-primaryGreen/20 flex items-center justify-center">
                <Home className="w-6 h-6 text-primaryGreen/50" />
              </div>
            )}
          </div>

          {/* Ready to book */}
          <div className="mb-3">
            <h4 className="font-semibold text-sm mb-1">Ready to book?</h4>
            <p className="text-xs text-gray-500 mb-2">Host lets guests book instantly.</p>
            <Button
              variant="outline"
              className="w-full h-9 text-sm border-primaryGreen text-primaryGreen hover:bg-gray-50"
              onClick={() => router.push(`/stay/${selectedConversation.propertyId}`)}
            >
              Book now
            </Button>
          </div>

          <hr className="my-3" />

          {/* Trip Details - Collapsible */}
          <div>
            <button
              onClick={() => setTripDetailsExpanded(!tripDetailsExpanded)}
              className="w-full flex items-center justify-between py-1"
            >
              <h4 className="font-semibold text-sm">Trip Details</h4>
              <ChevronDown className={`w-4 h-4 transition-transform ${tripDetailsExpanded ? 'rotate-180' : ''}`} />
            </button>

            {tripDetailsExpanded && (
              <div className="space-y-3 mt-2">
                {/* Property Info */}
                <Link
                  href={`/stay/${selectedConversation.propertyId}`}
                  className="flex items-start gap-2 p-2 rounded-lg hover:bg-gray-50 transition-colors group"
                >
                  <div className="flex-1">
                    {loaded ? (
                      <p className="font-medium text-xs group-hover:text-primaryGreen">
                        {propInfo.title}
                      </p>
                    ) : (
                      <Skeleton className="h-3 w-32" />
                    )}
                    <p className="text-[10px] text-gray-500 mt-0.5">
                      View listing
                    </p>
                  </div>
                  <ChevronRight className="w-3 h-3 text-gray-400 group-hover:text-primaryGreen" />
                </Link>

                {/* Host Info */}
                <div className="flex items-center gap-2 p-2 rounded-lg bg-gray-50">
                  {loaded ? (
                    <Avatar className="w-8 h-8">
                      {propInfo.hostImage ? (
                        <AvatarImage src={propInfo.hostImage} alt={propInfo.hostName} />
                      ) : null}
                      <AvatarFallback className="bg-primaryGreen text-white text-xs">
                        {propInfo.hostName.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  ) : (
                    <Skeleton className="w-8 h-8 rounded-full flex-shrink-0" />
                  )}
                  <div className="flex-1">
                    {loaded ? (
                      <p className="font-medium text-xs">Hosted by {propInfo.hostName}</p>
                    ) : (
                      <Skeleton className="h-3 w-28" />
                    )}
                    <p className="text-[10px] text-gray-500 mt-0.5">Property host</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };


  // Mobile Chat View
  if (isMobileView && selectedConversation) {
    const propInfo = getPropertyInfo(selectedConversation);
    const loaded = isPropertyLoaded(selectedConversation);

    return (
      <div
        className="fixed inset-x-0 top-0 bg-white flex flex-col font-poppins z-[9999]"
        style={{
          height: mobileViewportHeight,
          maxHeight: mobileViewportHeight,
        }}
      >
        {/* Chat Header */}
        <div className="bg-white border-b flex-shrink-0">
          {/* Host Info Row */}
          <div className="flex items-center gap-3 px-4 py-3">
            <button onClick={handleBackToList} className="p-1 hover:bg-gray-100 rounded-full flex-shrink-0">
              <ArrowLeft className="w-5 h-5" />
            </button>
            {loaded ? (
              <Avatar className="w-10 h-10 flex-shrink-0">
                {propInfo.hostImage ? (
                  <AvatarImage src={propInfo.hostImage} alt={propInfo.hostName} />
                ) : null}
                <AvatarFallback className="bg-primaryGreen text-white">
                  {propInfo.hostName.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
            ) : (
              <Skeleton className="w-10 h-10 rounded-full flex-shrink-0" />
            )}
            <div className="flex-1 min-w-0">
              {loaded ? (
                <h2 className="font-semibold text-sm truncate">{propInfo.hostName}</h2>
              ) : (
                <Skeleton className="h-4 w-24" />
              )}
              <PresenceSubtitle
                typing={isConversationTyping(selectedConversation?.id)}
                presence={hostPresence}
                fallback="Property Host"
                className="text-xs"
              />
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="text-gray-500 hover:text-gray-700 flex-shrink-0"
              onMouseDown={(e) => {
                // Prevent default to avoid stealing focus from input (keeps keyboard open)
                e.preventDefault();
              }}
              onClick={handleTogglePropertyInfo}
            >
              {showPropertyInfo ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </Button>
          </div>
          
          {/* Property Context Card - Collapsible */}
          {showPropertyInfo && (
            <div className="px-4 pb-4">
              <div className="bg-lightGreen/30 rounded-xl p-3">
                <div className="flex items-center gap-2 mb-2">
                  <Home className="h-4 w-4 text-primaryGreen" />
                  <span className="text-xs font-medium text-primaryGreen uppercase tracking-wide">
                    Your Inquiry
                  </span>
                </div>
                <div className="flex gap-3">
                  {/* Property Image */}
                  <div className="relative h-16 w-20 rounded-lg overflow-hidden flex-shrink-0 bg-gray-200">
                    {!loaded ? (
                      <Skeleton className="w-full h-full" />
                    ) : propInfo.image ? (
                      <ImageWithSkeleton
                        src={propInfo.image}
                        alt={propInfo.title}
                        fill
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex items-center justify-center h-full">
                        <Home className="h-6 w-6 text-gray-400" />
                      </div>
                    )}
                  </div>

                  {/* Property Details */}
                  <div className="flex-1 min-w-0">
                    {loaded ? (
                      <h4 className="font-semibold text-sm truncate text-gray-900">
                        {propInfo.title}
                      </h4>
                    ) : (
                      <Skeleton className="h-4 w-32" />
                    )}
                    {loaded && propInfo.type && (
                      <p className="text-xs text-gray-600 mt-0.5">
                        {propInfo.type}
                      </p>
                    )}
                    {loaded && propInfo.location && (
                      <p className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                        <MapPin className="h-3 w-3" />
                        {propInfo.location}
                      </p>
                    )}
                    {loaded && propInfo.price && (
                      <p className="text-xs font-medium text-primaryGreen mt-1">
                        ₹{propInfo.price.toLocaleString()}/night
                      </p>
                    )}
                  </div>
                </div>

                {/* View Property Button */}
                <Link
                  href={`/stay/${selectedConversation.propertyId}`}
                  className="mt-3 flex items-center justify-center gap-1 w-full py-2 text-xs font-medium text-primaryGreen border border-primaryGreen rounded-lg hover:bg-primaryGreen hover:text-white transition-colors"
                >
                  <ExternalLink className="h-3 w-3" />
                  View Property
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Messages */}
        <div className="relative flex-1 flex flex-col min-h-0">
        <div
          ref={messagesContainerRef}
          data-chat-messages="true"
          className="flex-1 overflow-y-auto overflow-x-hidden p-4 space-y-4 bg-gray-50"
          onScroll={handleThreadScroll}
          style={{
            minHeight: 0,
            overscrollBehavior: "contain",
            WebkitOverflowScrolling: "touch",
          }}
        >
          {loadingMessages ? (
            <div className="flex items-center justify-center h-32">
              <Loader2 className="w-6 h-6 animate-spin text-primaryGreen" />
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full">
              <MessageCircle className="w-12 h-12 text-gray-300 mb-4" />
              <p className="text-gray-500">No messages yet. Start the conversation!</p>
            </div>
          ) : (
            (() => {
              // Find the latest own message that has been read by the other person
              const allOwnMessages = messages.filter(m => m.senderId === userId);
              const latestReadOwnMessageId = allOwnMessages
                .filter(m => (m.readBy || []).some(r => r.userId !== m.senderId))
                .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0]?.id;
              
              return Object.entries(groupedMessages).map(([date, dateMessages]) => (
              <div key={date}>
                <div className="flex justify-center my-4">
                  <span className="text-xs text-gray-500 bg-white px-3 py-1 rounded-full shadow-sm">
                    {date}
                  </span>
                </div>
                {dateMessages.map((message, index) => {
                  const isOwn = message.senderId === userId;
                  // Only show "Read by" for the latest read message from current user
                  const isLatestReadMessage = message.id === latestReadOwnMessageId;
                  const readByName = isOwn && isLatestReadMessage ? propInfo.hostName.split(' ')[0] : null;
                  
                  // Check if we should show sender info (first message or different sender from previous)
                  const prevMessage = index > 0 ? dateMessages[index - 1] : null;
                  const showSenderInfo = !isOwn && (!prevMessage || prevMessage.senderId !== message.senderId);

                  return (
                    <div
                      key={message.id}
                      className={`flex flex-col mb-2 ${isOwn ? "items-end" : "items-start"}`}
                    >
                      {/* Time shown above for own messages */}
                      {isOwn && (
                        <span className="text-[11px] text-gray-400 mb-1 mr-1">
                          {formatMessageTime(message.createdAt)}
                        </span>
                      )}
                      
                      {/* Sender info for received messages */}
                      {showSenderInfo && (
                        <div className="flex items-center gap-2 mb-1 ml-10">
                          <span className="text-[11px] text-gray-500">
                            {propInfo.hostName} · Host {formatMessageTime(message.createdAt)}
                          </span>
                        </div>
                      )}
                      
                      <SwipeToReply
                        messageId={message.id}
                        own={isOwn}
                        authorName={isOwn ? "you" : propInfo.hostName}
                        onReply={() => startReply(message)}
                        avatar={!isOwn && (
                          <Avatar className="w-8 h-8 mr-2 flex-shrink-0 self-end">
                            {propInfo.hostImage ? (
                              <AvatarImage src={propInfo.hostImage} />
                            ) : null}
                            <AvatarFallback className="bg-primaryGreen text-white text-xs">
                              {propInfo.hostName.charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                        )}
                      >
                        <div
                          className={`inline-block max-w-full ${
                            isOwn
                              ? "bg-primaryGreen text-white"
                              : "bg-white shadow-sm border border-gray-100"
                          } rounded-2xl px-4 py-2`}
                        >
                          {message.replyTo && (
                            <QuotedMessage
                              replyTo={message.replyTo}
                              own={isOwn}
                              authorLabel={labelFor(message.replyTo.senderId)}
                              onJump={scrollToMessage}
                            />
                          )}
                          <p className="text-sm whitespace-pre-wrap break-words">
                            {message.content?.text}
                          </p>
                        </div>
                      </SwipeToReply>
                      {isOwn && <SendStatus message={message} onRetry={retrySend} onDiscard={discardSend} />}

                      {/* Read by indicator - only for latest read message */}
                      {isOwn && readByName && (
                        <p className="text-[11px] text-gray-400 mt-1 mr-1">
                          Read by {readByName}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ));
            })()
          )}
          <div ref={messagesEndRef} />
        </div>
        <ScrollToLatest visible={showScrollToLatest} hasNew={newBelow} onClick={scrollToLatest} />
        </div>

        {/* Input */}
        <div 
          className="p-4 border-t bg-white flex-shrink-0"
          style={{ touchAction: 'none' }}
          onTouchMove={(e) => e.preventDefault()}
        >
          <ReplyPreviewBar
            replyTo={replyTo}
            authorLabel={replyTo ? labelFor(replyTo.senderId) : ""}
            onCancel={cancelReply}
            length={newMessage.length}
          />
          {/* items-end, not items-center: as the field grows past one line
              the send button stays pinned to its bottom edge (WhatsApp-style),
              not re-centred in the whole grown height. */}
          <div className="flex items-end gap-2">
            <ChatComposerField
              ref={desktopInputRef}
              value={newMessage}
              maxLength={MAX_MESSAGE_LENGTH}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (onComposerKeyDown(e)) return;
                if (e.key === 'Enter' && !e.shiftKey) sendMessage();
              }}
              onFocus={() => {
                // Keyboard opens: stay pinned to the bottom if the reader was
                // there, otherwise keep the thread where it is.
                holdThreadPosition(() => document.querySelector('[data-chat-messages="true"]'));
              }}
              placeholder="Type a message..."
              disabled={sending || composerBlocked}
              className={DESKTOP_COMPOSER_CLASS}
            />
            <Button
              onClick={sendMessage}
              onMouseDown={(e) => e.preventDefault()}
              disabled={!newMessage.trim() || sending || connectionStatus !== "connected"}
              size="icon"
              className="h-10 w-10 rounded-full bg-primaryGreen hover:bg-brightGreen"
            >
              {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            </Button>
          </div>
        </div>

        {/* Details Bottom Sheet Modal */}
        {showDetailsModal && (
          <>
            <div 
              className="fixed inset-0 bg-black/50 z-[100]"
              onClick={() => setShowDetailsModal(false)}
            />
            
            <div className="fixed inset-x-0 bottom-0 bg-white rounded-t-2xl z-[101] max-h-[85vh] flex flex-col animate-slide-up">
              <div className="flex justify-center pt-3 pb-2">
                <div className="w-10 h-1 bg-gray-300 rounded-full" />
              </div>
              
              <button 
                onClick={() => setShowDetailsModal(false)}
                className="absolute top-4 right-4 p-1 hover:bg-gray-100 rounded-full"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex-1 overflow-y-auto px-5 pb-8">
                <h2 className="text-lg font-semibold font-bricolage mb-4">Trip details</h2>
                
                <Link
                  href={`/stay/${selectedConversation.propertyId}`}
                  onClick={() => setShowDetailsModal(false)}
                  className="flex gap-3 p-3 border rounded-xl hover:bg-gray-50 transition-colors mb-6"
                >
                  <div className="relative w-16 h-16 rounded-lg overflow-hidden flex-shrink-0 bg-gray-100">
                    {!loaded ? (
                      <Skeleton className="w-full h-full" />
                    ) : propInfo.image ? (
                      <ImageWithSkeleton
                        src={propInfo.image}
                        alt={propInfo.title}
                        fill
                        className="object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-lightGreen flex items-center justify-center">
                        <Home className="w-6 h-6 text-primaryGreen/50" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    {loaded ? (
                      <p className="font-medium text-sm">{propInfo.title}</p>
                    ) : (
                      <Skeleton className="h-4 w-32" />
                    )}
                    <p className="text-xs text-gray-500 mt-0.5">
                      <span className="text-primaryGreen">Enquiry sent</span>
                    </p>
                    {loaded && propInfo.type && (
                      <p className="text-xs text-gray-500 truncate">{propInfo.type}</p>
                    )}
                    <p className="text-xs text-primaryGreen font-medium mt-1 flex items-center">
                      Show reservation <ChevronRight className="w-3 h-3 ml-0.5" />
                    </p>
                  </div>
                </Link>

                <h3 className="text-base font-semibold mb-3">In this conversation</h3>
                <div className="space-y-3 mb-6">
                  <div className="flex items-center gap-3">
                    {loaded ? (
                      <Avatar className="w-11 h-11">
                        {propInfo.hostImage ? (
                          <AvatarImage src={propInfo.hostImage} alt={propInfo.hostName} />
                        ) : null}
                        <AvatarFallback className="bg-primaryGreen text-white">
                          {propInfo.hostName.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    ) : (
                      <Skeleton className="w-11 h-11 rounded-full flex-shrink-0" />
                    )}
                    <div>
                      {loaded ? (
                        <p className="font-medium text-sm">{propInfo.hostName}</p>
                      ) : (
                        <Skeleton className="h-4 w-24" />
                      )}
                      <p className="text-xs text-gray-500 mt-0.5">Host</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-3">
                    <Avatar className="w-11 h-11">
                      <AvatarFallback className="bg-primaryGreen text-white">
                        <User className="w-5 h-5" />
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="font-medium text-sm">You</p>
                      <p className="text-xs text-gray-500">Guest</p>
                    </div>
                  </div>
                </div>

                <h3 className="text-base font-semibold mb-3">Things to keep in mind</h3>
                <div className="space-y-3 text-sm text-gray-600">
                  <div className="flex items-start gap-2">
                    <Shield className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
                    <p>To protect your payment, always communicate and pay through Majestic Escape.</p>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    );
  }


  // Desktop View (and the phone conversation list). Exactly the visible
  // screen, less the fixed header and (phones) the bottom tab bar, so the
  // list's first and last rows can always be scrolled fully into view.
  return (
    <div className="h-[var(--visible-vh)] pt-12 md:pt-[76px] pb-[var(--guest-tab-bar-h)] md:pb-0 w-full bg-white font-poppins flex overflow-hidden">
      {/* Conversation List */}
      <div
        className={`${
          selectedConversation ? "hidden md:flex" : "flex"
        } flex-col w-full md:w-[380px] border-r overflow-hidden bg-white`}
      >
        {/* Header */}
        <div className="p-4 border-b bg-white">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bricolage font-semibold">Messages</h2>
            {(connectionBadge === "connecting" || connectionBadge === "reconnecting") && (
              <Badge variant="outline" className="text-blue-500 border-blue-500">
                <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                {connectionBadge === "reconnecting" ? "Reconnecting…" : "Connecting"}
              </Badge>
            )}
            {connectionBadge === "error" && (
              <Badge variant="outline" className="text-red-500 border-red-500">
                <WifiOff className="w-3 h-3 mr-1" />
                Error
              </Badge>
            )}
            {connectionBadge === "offline" && (
              <Badge variant="outline" className="text-orange-500 border-orange-500">
                <WifiOff className="w-3 h-3 mr-1" />
                Offline
              </Badge>
            )}
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search conversations..."
              className="pl-8 bg-gray-50 border-none rounded-lg focus-visible:ring-2 focus-visible:ring-brightGreen/30 text-sm focus-visible:ring-offset-0"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Filters */}
        <div className="p-2 border-b">
          <div className="flex gap-1 px-2">
            <Button
              variant={filter === "all" ? "default" : "ghost"}
              size="sm"
              className={`rounded-full px-4 text-sm font-medium ${
                filter === "all"
                  ? "bg-primaryGreen text-white hover:bg-primaryGreen/90"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
              onClick={() => setFilter("all")}
            >
              All
            </Button>
            <Button
              variant={filter === "unread" ? "default" : "ghost"}
              size="sm"
              className={`rounded-full px-4 text-sm font-medium ${
                filter === "unread"
                  ? "bg-primaryGreen text-white hover:bg-primaryGreen/90"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
              onClick={() => setFilter("unread")}
            >
              Unread
              {totalUnread > 0 && (
                <span className={`ml-1.5 text-xs px-1.5 py-0.5 rounded-full ${
                  filter === "unread" ? "bg-white/20" : "bg-primaryGreen text-white"
                }`}>
                  {totalUnread}
                </span>
              )}
            </Button>
          </div>
        </div>

        {/* Conversation List — overscroll stays in the list: no page
            pull-to-refresh or rubber-banding of the screen at either end. */}
        <div className="flex-1 overflow-y-auto overscroll-y-contain">
          {listError && conversations.length === 0 ? (
            <LoadError
              title="Couldn't load your messages"
              message="We couldn't reach your conversations. Check your connection and try again."
              onRetry={retryConversations}
              retrying={listRetrying}
            />
          ) : filteredConversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 px-4">
              <MessageCircle className="w-12 h-12 text-gray-300 mb-4" />
              <p className="text-gray-500 text-center">
                {searchQuery
                  ? "No conversations found"
                  : filter === "unread"
                  ? "No unread messages. You're all caught up!"
                  : "No messages yet. Start a conversation by messaging a host about a property."}
              </p>
            </div>
          ) : (
            <div className="p-2 space-y-2">
              {hasFailedProperties && (
                <LoadError
                  variant="banner"
                  message="Some conversation details couldn't load."
                  onRetry={retryFailedProperties}
                  className="rounded-lg border"
                />
              )}
              {filteredConversations.map((conv) => {
                const unreadCount = conv.unreadCount?.[userId] || 0;
                const propInfo = getPropertyInfo(conv);
                const propertyLoaded = isPropertyLoaded(conv);

                return (
                  <Card
                    key={conv.id}
                    className={`p-3 cursor-pointer border-none shadow-none rounded-xl transition-colors duration-150 select-none ${
                      selectedConversation?.id === conv.id
                        ? "bg-lightGreen/40"
                        : "bg-gray-50 [@media(hover:hover)]:hover:bg-lightGreen/20 active:bg-lightGreen/30"
                    }`}
                    onClick={() => handleSelectConversation(conv)}
                  >
                    <div className="flex gap-3">
                      {propertyLoaded ? (
                        <Avatar className="h-12 w-12 flex-shrink-0">
                          <AvatarImage src={propInfo.hostImage} />
                          <AvatarFallback className="bg-primaryGreen/10 text-primaryGreen">
                            {propInfo.hostName
                              .split(" ")
                              .map((n) => n[0])
                              .join("")
                              .toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      ) : (
                        <Skeleton className="h-12 w-12 rounded-full flex-shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-start">
                          {propertyLoaded ? (
                            <span className="font-medium text-sm truncate">
                              {propInfo.hostName}
                            </span>
                          ) : (
                            <Skeleton className="h-4 w-24" />
                          )}
                          {/* Gated on the same flag as the rest of the row.
                              The timestamp comes straight off the conversation
                              so it used to render while the name, property and
                              avatar were still skeletons — which read as a
                              half-broken row rather than a loading one. A row
                              is now either entirely real or entirely
                              placeholder. */}
                          {propertyLoaded ? (
                            <span className="text-xs text-gray-500 whitespace-nowrap ml-2">
                              {formatTime(conv.lastMessage?.sentAt)}
                            </span>
                          ) : (
                            <Skeleton className="h-3 w-10 ml-2 flex-shrink-0" />
                          )}
                        </div>
                        {/* Property Context Badge */}
                        {propertyLoaded ? (
                          <div className="flex items-center gap-1.5 mt-1">
                            {propInfo.image ? (
                              <div className="relative h-5 w-5 rounded overflow-hidden flex-shrink-0">
                                <ImageWithSkeleton
                                  src={propInfo.image}
                                  alt=""
                                  fill
                                  className="object-cover"
                                />
                              </div>
                            ) : (
                              <Home className="h-4 w-4 text-primaryGreen flex-shrink-0" />
                            )}
                            <p className="text-xs text-primaryGreen font-medium truncate">
                              {propInfo.title}
                            </p>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 mt-1">
                            <Skeleton className="h-5 w-5 rounded flex-shrink-0" />
                            <Skeleton className="h-3 w-32" />
                          </div>
                        )}
                        {propertyLoaded && propInfo.location && (
                          <p className="text-[11px] text-gray-400 truncate flex items-center gap-1 mt-0.5">
                            <MapPin className="h-3 w-3" />
                            {propInfo.location}
                          </p>
                        )}
                        {!propertyLoaded ? (
                          <Skeleton className="h-4 w-40 mt-1" />
                        ) : isConversationTyping(conv.id) ? (
                          <p className="text-sm text-primaryGreen truncate mt-1 animate-pulse">Typing...</p>
                        ) : (
                          <p className="text-sm text-gray-600 truncate mt-1">
                            {conv.lastMessage?.content || "No messages yet"}
                          </p>
                        )}
                      </div>
                      {/* Gated too: the count comes off the conversation, so an
                          otherwise all-skeleton row would show a live unread
                          number floating beside grey bars. */}
                      {propertyLoaded && unreadCount > 0 && (
                        <div className="flex items-center">
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primaryGreen text-white text-xs">
                            {unreadCount}
                          </span>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>


      {/* Chat Area */}
      {selectedConversation ? (
        <div className="flex-1 flex flex-col h-full overflow-hidden">
          {/* Chat Header - Fixed */}
          <div className="border-b bg-white flex-shrink-0">
            {/* Host Info Row */}
            <div className="flex items-center gap-3 p-4">
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden flex-shrink-0"
                onClick={() => setSelectedConversation(null)}
              >
                <ArrowLeft className="h-5 w-5" />
              </Button>
              {isPropertyLoaded(selectedConversation) ? (
                <Avatar className="h-10 w-10 flex-shrink-0">
                  <AvatarImage src={getPropertyInfo(selectedConversation).hostImage} />
                  <AvatarFallback className="bg-primaryGreen/10 text-primaryGreen">
                    {getPropertyInfo(selectedConversation).hostName
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              ) : (
                <Skeleton className="h-10 w-10 rounded-full flex-shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                {isPropertyLoaded(selectedConversation) ? (
                  <h3 className="font-semibold truncate">
                    {getPropertyInfo(selectedConversation).hostName}
                  </h3>
                ) : (
                  <Skeleton className="h-4 w-24" />
                )}
                <PresenceSubtitle
                  typing={isConversationTyping(selectedConversation?.id)}
                  presence={hostPresence}
                  fallback="Property Host"
                  className="text-sm"
                />
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="text-gray-500 hover:text-gray-700 flex-shrink-0"
                onClick={() => setShowPropertyInfo(!showPropertyInfo)}
              >
                {showPropertyInfo ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </Button>
            </div>

            {/* Property Context Card - Collapsible */}
            {showPropertyInfo && (
              <div className="px-4 pb-4">
                {(() => {
                  const propInfo = getPropertyInfo(selectedConversation);
                  const loaded = isPropertyLoaded(selectedConversation);

                  return (
                    <div className="bg-lightGreen/30 rounded-xl p-3">
                      <div className="flex items-center gap-2 mb-2">
                        <Home className="h-4 w-4 text-primaryGreen" />
                        <span className="text-xs font-medium text-primaryGreen uppercase tracking-wide">
                          Your Inquiry
                        </span>
                      </div>
                      <div className="flex gap-3">
                        {/* Property Image */}
                        <div className="relative h-16 w-20 md:h-20 md:w-28 rounded-lg overflow-hidden flex-shrink-0 bg-gray-200">
                          {!loaded ? (
                            <Skeleton className="w-full h-full" />
                          ) : propInfo.image ? (
                            <ImageWithSkeleton
                              src={propInfo.image}
                              alt={propInfo.title}
                              fill
                              className="object-cover"
                            />
                          ) : (
                            <div className="flex items-center justify-center h-full">
                              <Home className="h-6 w-6 text-gray-400" />
                            </div>
                          )}
                        </div>

                        {/* Property Details */}
                        <div className="flex-1 min-w-0">
                          {loaded ? (
                            <h4 className="font-semibold text-sm md:text-base truncate text-gray-900">
                              {propInfo.title}
                            </h4>
                          ) : (
                            <Skeleton className="h-4 w-32" />
                          )}
                          {loaded && propInfo.type && (
                            <p className="text-xs text-gray-600 mt-0.5">
                              {propInfo.type}
                            </p>
                          )}
                          {loaded && propInfo.location && (
                            <p className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                              <MapPin className="h-3 w-3" />
                              {propInfo.location}
                            </p>
                          )}
                          {loaded && propInfo.price && (
                            <p className="text-xs font-medium text-primaryGreen mt-1">
                              ₹{propInfo.price.toLocaleString()}/night
                            </p>
                          )}
                        </div>

                        {/* View Property Link */}
                        <a
                          href={`/stay/${selectedConversation.propertyId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-shrink-0 self-center"
                        >
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-xs border-primaryGreen text-primaryGreen hover:bg-primaryGreen hover:text-white"
                          >
                            <ExternalLink className="h-3 w-3 mr-1" />
                            <span className="hidden sm:inline">View</span>
                          </Button>
                        </a>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          {/* Messages - Scrollable */}
          <div className="relative flex-1 flex flex-col min-h-0">
          <div
            ref={messagesContainerRef}
            className="flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain p-4 space-y-4 bg-gray-50"
            onScroll={handleThreadScroll}
          >
            {loadingMessages ? (
              <div className="flex items-center justify-center h-32">
                <Loader2 className="w-6 h-6 animate-spin text-primaryGreen" />
              </div>
            ) : messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full">
                <MessageCircle className="w-12 h-12 text-gray-300 mb-4" />
                <p className="text-gray-500">
                  No messages yet. Start the conversation!
                </p>
              </div>
            ) : (
              (() => {
                // Find the latest own message that has been read by the other person
                const allOwnMessages = messages.filter(m => m.senderId === userId);
                const latestReadOwnMessageId = allOwnMessages
                  .filter(m => (m.readBy || []).some(r => r.userId !== m.senderId))
                  .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0]?.id;
                
                return Object.entries(groupedMessages).map(([date, dateMessages]) => (
                <div key={date}>
                  <div className="flex justify-center my-4">
                    <span className="text-xs text-gray-500 bg-white px-3 py-1 rounded-full shadow-sm">
                      {date}
                    </span>
                  </div>
                  {dateMessages.map((message, index) => {
                    const isOwn = message.senderId === userId;
                    // Only show "Read by" for the latest read message from current user
                    const isLatestReadMessage = message.id === latestReadOwnMessageId;
                    const propInfo = getPropertyInfo(selectedConversation);
                    const readByName = isOwn && isLatestReadMessage ? propInfo.hostName.split(' ')[0] : null;
                    
                    // Check if we should show sender info
                    const prevMessage = index > 0 ? dateMessages[index - 1] : null;
                    const showSenderInfo = !isOwn && (!prevMessage || prevMessage.senderId !== message.senderId);

                    return (
                      <div
                        key={message.id}
                        className={`flex flex-col mb-2 ${isOwn ? "items-end" : "items-start"}`}
                      >
                        {/* Time shown above for own messages */}
                        {isOwn && (
                          <span className="text-[11px] text-gray-400 mb-1 mr-1">
                            {formatMessageTime(message.createdAt)}
                          </span>
                        )}
                        
                        {/* Sender info for received messages */}
                        {showSenderInfo && (
                          <div className="flex items-center gap-2 mb-1 ml-10">
                            <span className="text-[11px] text-gray-500">
                              {propInfo.hostName} · Host {formatMessageTime(message.createdAt)}
                            </span>
                          </div>
                        )}
                        
                        <SwipeToReply
                          messageId={message.id}
                          own={isOwn}
                          authorName={isOwn ? "you" : propInfo.hostName}
                          onReply={() => startReply(message)}
                          avatar={!isOwn && (
                            <Avatar className="w-8 h-8 mr-2 flex-shrink-0 self-end">
                              {propInfo.hostImage ? (
                                <AvatarImage src={propInfo.hostImage} />
                              ) : null}
                              <AvatarFallback className="bg-primaryGreen text-white text-xs">
                                {propInfo.hostName.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                          )}
                        >
                          <div
                            className={`inline-block max-w-full ${
                              isOwn
                                ? "bg-primaryGreen text-white"
                                : "bg-white shadow-sm border border-gray-100"
                            } rounded-2xl px-4 py-2`}
                          >
                            {message.replyTo && (
                              <QuotedMessage
                                replyTo={message.replyTo}
                                own={isOwn}
                                authorLabel={labelFor(message.replyTo.senderId)}
                                onJump={scrollToMessage}
                              />
                            )}
                            <p className="text-sm whitespace-pre-wrap break-words">
                              {message.content?.text}
                            </p>
                          </div>
                        </SwipeToReply>
                        {isOwn && <SendStatus message={message} onRetry={retrySend} onDiscard={discardSend} />}

                        {/* Read by indicator - only for latest read message */}
                        {isOwn && readByName && (
                          <p className="text-[11px] text-gray-400 mt-1 mr-1">
                            Read by {readByName}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ));
              })()
            )}
            <div ref={messagesEndRef} />
          </div>
          <ScrollToLatest visible={showScrollToLatest} hasNew={newBelow} onClick={scrollToLatest} />
          </div>

          {/* Message Input - Fixed at bottom */}
          <div 
            className="p-4 border-t bg-white flex-shrink-0"
            style={{ touchAction: 'none' }}
            onTouchMove={(e) => e.preventDefault()}
          >
            <ReplyPreviewBar
              replyTo={replyTo}
              authorLabel={replyTo ? labelFor(replyTo.senderId) : ""}
              onCancel={cancelReply}
              length={newMessage.length}
            />
            {/* items-end, not items-center: as the field grows past one line
                the send button stays pinned to its bottom edge (WhatsApp-style),
                not re-centred in the whole grown height. */}
            <div className="flex items-end gap-2">
              <ChatComposerField
                ref={mobileInputRef}
                placeholder="Type a message..."
                value={newMessage}
                maxLength={MAX_MESSAGE_LENGTH}
                onChange={(e) => handleInputChange(e.target.value)}
                onKeyDown={(e) => {
                  if (onComposerKeyDown(e)) return;
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                onFocus={() => {
                  // Keyboard opens: stay pinned to the bottom if the reader was
                  // there, otherwise keep the thread where it is.
                  holdThreadPosition(() => messagesContainerRef.current);
                }}
                disabled={sending || composerBlocked}
                // A fixed 20px radius (not rounded-full) — half of the 40px
                // resting height, so it still reads as a full pill at rest —
                // stays sensible instead of ballooning once the field grows.
                className="flex-1 min-w-0 min-h-10 px-4 py-2 bg-gray-100 rounded-[1.25rem] text-base leading-6 outline-none focus:ring-2 focus:ring-primaryGreen disabled:opacity-50 disabled:cursor-not-allowed"
              />
              {/* Using a div to prevent focus stealing on mobile */}
              <div
                role="button"
                aria-disabled={!newMessage.trim() || sending || connectionStatus !== "connected"}
                className={`h-10 w-10 rounded-full flex items-center justify-center flex-shrink-0 select-none cursor-pointer ${
                  !newMessage.trim() || sending || connectionStatus !== "connected"
                    ? "bg-gray-300 pointer-events-none"
                    : "bg-primaryGreen hover:bg-brightGreen active:bg-brightGreen"
                }`}
                onTouchStart={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  sendMessage();
                  mobileInputRef.current?.focus();
                }}
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  sendMessage();
                  mobileInputRef.current?.focus();
                }}
                style={{ 
                  WebkitTapHighlightColor: "transparent",
                  WebkitUserSelect: "none",
                  userSelect: "none",
                }}
              >
                {sending ? (
                  <Loader2 className="h-5 w-5 animate-spin text-white" />
                ) : (
                  <Send className="h-5 w-5 text-white" />
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        // Empty State - Desktop only
        <div className="hidden md:flex flex-1 flex-col items-center justify-center bg-gray-50">
          <div className="rounded-full bg-lightGreen/50 p-6 mb-4">
            <MessageCircle className="h-12 w-12 text-primaryGreen" />
          </div>
          <h2 className="text-xl font-semibold mb-2">Your Messages</h2>
          <p className="text-gray-500 text-center max-w-sm">
            Select a conversation to view and respond to messages from property hosts
          </p>
        </div>
      )}

      {/* Reservation Sidebar - Desktop */}
      {!isMobileView && renderReservationSidebar()}
    </div>
  );
}
