"use client";

// Sign-in / sign-up pages: someone who arrives already signed in is sent on to
// where the form would take them after success, instead of being asked to
// sign in again.
//
// - Decided once, from the session present when the page loaded: signing in
//   on the page itself is left to the form (its own redirect consumes the
//   remembered return path).
// - The stored session is confirmed with the API first (the same
//   once-per-load /auth/check-token AuthContext runs, shared, at most one
//   request). A refused token is torn down by checkToken and the form shows;
//   an unreachable API shows the form too, so nobody is ever locked out of it.
//
// Returns true while a signed-in visitor is being checked or sent on (render
// a neutral placeholder instead of the form).
import { useEffect, useLayoutEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCheckToken } from "@/services/useCheckToken";
import { isRecentlyVerified, markVerified, readStoredToken, runVerificationOnce } from "@/lib/session";

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function useSignedInRedirect(destination: () => string): boolean {
  const { user, authReady } = useAuth();
  const { checkToken } = useCheckToken();
  const router = useRouter();
  const [signedInAtLoad, setSignedInAtLoad] = useState<boolean | null>(null);

  // layout-timed: a signed-in visitor gets the placeholder from the first paint after hydration
  useIsomorphicLayoutEffect(() => {
    if (authReady && signedInAtLoad === null) setSignedInAtLoad(!!user && !!readStoredToken());
  }, [authReady, signedInAtLoad, user]);

  useEffect(() => {
    if (!signedInAtLoad) return;
    const token = readStoredToken();
    if (!token) {
      setSignedInAtLoad(false);
      return;
    }
    let cancelled = false;
    (async () => {
      if (!isRecentlyVerified(token)) {
        await runVerificationOnce("check-token", async () => {
          const result = await checkToken();
          if (result) markVerified(token);
        }).catch(() => {});
      }
      if (cancelled) return;
      if (isRecentlyVerified(token)) router.replace(destination());
      else setSignedInAtLoad(false);
    })();
    return () => {
      cancelled = true;
    };
    // decided once per page load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedInAtLoad]);

  return signedInAtLoad === true;
}

// What the form area shows meanwhile.
export function SignedInRedirecting() {
  return (
    <div className="flex min-h-[60vh] w-full items-center justify-center" role="status" aria-live="polite">
      <Loader2 className="h-8 w-8 animate-spin text-primaryGreen" aria-hidden="true" />
      <span className="sr-only">You are already signed in. Taking you on…</span>
    </div>
  );
}
