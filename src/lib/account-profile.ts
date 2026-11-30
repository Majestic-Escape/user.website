"use client";

// The signed-in user's own profile: GET /accounts?email= (the server answers only for the caller's own
// email, or an admin). One cached query shared by the Profile tab's account card and the Personal
// information page, so opening either after the other paints at once. Private data (phone, address,
// date of birth): shown to the owner only, never passed to anything other people see.
import { useQuery } from "@tanstack/react-query";
import { authHeaders } from "@/lib/session";
import { USER } from "@/lib/query-presets";
import { queryKeys } from "@/lib/query-keys";

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

export type AccountAddress = { street?: string; city?: string; state?: string; postalCode?: string; country?: string };
export type AccountProfile = {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  profilePicture?: string;
  dob?: string;
  languages?: string[];
  about?: string;
  address?: AccountAddress;
  governmentIdType?: string;
};

export async function fetchAccountProfile(email: string): Promise<AccountProfile> {
  const res = await fetch(`${API_URL}/accounts?email=${encodeURIComponent(email)}`, { headers: authHeaders() });
  if (!res.ok) {
    // `status` lets the query preset skip the retry for a 4xx (a definite answer) and lets a screen
    // tell "session expired" (401/403) from "server down".
    throw Object.assign(new Error(`Failed to fetch profile (status: ${res.status})`), { status: res.status });
  }
  return res.json();
}

export function useAccountProfile(email?: string | null) {
  return useQuery({
    queryKey: queryKeys.account(email ?? ""),
    queryFn: () => fetchAccountProfile(email as string),
    enabled: !!email,
    ...USER,
  });
}
