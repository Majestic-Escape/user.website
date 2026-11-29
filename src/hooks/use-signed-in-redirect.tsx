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
// - The wait is capped (VERIFY_WAIT_MS): an API that never answers shows the
//   form rather than a spinner forever.
//
// Returns true while a signed-in visitor is being checked or sent on (render
// a neutral placeholder instead of the form).
import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCheckToken } from "@/services/useCheckToken";
import { takeReturnPath } from "@/lib/auth-return";
import { replaceTo } from "@/lib/nav/back";
import { isRecentlyVerified, markVerified, readStoredToken, runVerificationOnce } from "@/lib/session";

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
const VERIFY_WAIT_MS = 8000;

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
        await Promise.race([
          runVerificationOnce("check-token", async () => {
            const result = await checkToken();
            if (result) markVerified(token);
          }).catch(() => {}),
          new Promise((resolve) => setTimeout(resolve, VERIFY_WAIT_MS)),
        ]);
      }
      if (cancelled) return;
      if (isRecentlyVerified(token)) replaceTo(router, destination());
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

// For server-rendered pages (props must be serializable): sends a signed-in
// visitor to the remembered return path, else `fallback`.
export function SignedInRedirectGate({ fallback, children }: { fallback: string; children: ReactNode }) {
  const signedIn = useSignedInRedirect(() => takeReturnPath(fallback));
  return signedIn ? <SignedInRedirecting /> : <>{children}</>;
}

// What the form area shows meanwhile.
export function SignedInRedirecting() {
  return (
    <div className="flex min-h-[60vh] w-full items-center justify-center" role="status">
      <Loader2 className="h-8 w-8 animate-spin text-primaryGreen" aria-hidden="true" />
      <span className="sr-only">You are already signed in. Taking you on…</span>
    </div>
  );
}
