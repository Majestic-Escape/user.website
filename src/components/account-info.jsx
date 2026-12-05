"use client";

import { authHeaders } from "@/lib/session";
import { useState, useRef, useEffect } from "react";
import { LoadError } from "@/components/ui/load-error";
import { useRouter } from "next/navigation";
import { goToLogin } from "@/lib/auth-return";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import axios from "axios";
import { Loader2, UserRound } from "lucide-react";
import { fitImage, ImagePrepError } from "@/lib/image-upload";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
import { readJSON } from "@/lib/storage";
import { contactInfoErrorFromResponse } from "@/lib/contactInfoError";
import { useAccountProfile } from "@/lib/account-profile";
import { cn } from "@/lib/utils";
const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
const states = [
  // 28 States
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  // 8 Union Territories
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry",
];

const languages = [
  "English",
  "French",
  "Portuguese",
  "Russian",
  "Hindi",
  "Marathi",
  "Konkani",
  "Kannada",
  "Telugu",
  "Tamil",
  "Malyalam",
  "Punjabi",
  "Mandarin",
  "Romania",
  "German",
  "Zulu",
  "Urdu",
  "Arabic",
  "Thai",
  "Vietnamese",
  "Tagalog",
  "Swedish",
  "Slovian",
  "Sign Language",
  "Serbian",
  "Polish",
  "Persian",
  "Korean",
  "Chinese",
  "Japanese",
];
// Personal information, Airbnb's layout: one row per detail (label, value or "Not provided", then
// Edit / Add). Edit opens that row in place (its fields + Save; the link turns into Cancel, which puts
// back what was there); the other rows dim until it closes. Name, date of birth and e-mail are shown
// only (names are admin-managed and never written by PUT /accounts). Every Save sends the whole profile
// (the API needs firstName, lastName, dob and phoneNumber each time) with that row's change in it.
// About + Languages are public: the API refuses contact details there (422 CONTACT_INFO_NOT_ALLOWED,
// contact lock-down); the row keeps what was typed and says what to remove. Phone, address, date of
// birth and e-mail are private: shown to the account owner on this page only.
const rowLinkCls =
  "inline-flex min-h-[44px] shrink-0 items-center rounded-md px-1 text-[15px] font-semibold text-absoluteDark underline underline-offset-2 transition-colors [@media(hover:hover)]:hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen disabled:cursor-not-allowed disabled:opacity-60";
const fieldCls =
  "h-[48px] w-full rounded-lg border border-gray-300 bg-white px-3 text-base text-absoluteDark placeholder:text-stone focus-visible:border-absoluteDark focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-absoluteDark";
const saveCls =
  "mt-5 inline-flex h-[48px] min-w-[112px] items-center justify-center rounded-lg bg-primaryGreen px-6 font-bricolage text-base font-semibold text-white transition-[background-color,transform] duration-150 [@media(hover:hover)]:hover:bg-brightGreen active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-80 motion-reduce:active:scale-100";

function InfoRow({ id, label, value, children }) {
  return (
    <section aria-labelledby={`${id}-label`} className="border-b border-gray-200 py-5">
      <h2 id={`${id}-label`} className="text-base font-semibold text-absoluteDark">
        {label}
      </h2>
      <p className="mt-1 text-[15px] text-stone [overflow-wrap:anywhere]">{value || "Not provided"}</p>
      {children}
    </section>
  );
}

function EditRow({ id, label, value, help, editing, dimmed, saving, error, onEdit, onCancel, onSave, buttonRef, children }) {
  return (
    <section
      aria-labelledby={`${id}-label`}
      // another row is open: this one waits (Airbnb dims it the same way)
      className={cn("border-b border-gray-200 py-5 transition-opacity duration-150", dimmed && "pointer-events-none opacity-40")}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-label`} className="text-base font-semibold text-absoluteDark">
            {label}
          </h2>
          {editing ? (
            help ? <p className="mt-1 text-sm text-stone">{help}</p> : null
          ) : (
            <p className="mt-1 line-clamp-3 whitespace-pre-line text-[15px] text-stone [overflow-wrap:anywhere]">{value || "Not provided"}</p>
          )}
        </div>
        <button
          ref={buttonRef}
          type="button"
          onClick={editing ? onCancel : onEdit}
          // a row waiting for another one to close: not reachable (Tab skips it too)
          disabled={saving || dimmed}
          aria-expanded={editing}
          aria-controls={editing ? `${id}-editor` : undefined}
          aria-label={editing ? `Cancel editing ${label.toLowerCase()}` : `${value ? "Edit" : "Add"} ${label.toLowerCase()}`}
          className={rowLinkCls}
        >
          {editing ? "Cancel" : value ? "Edit" : "Add"}
        </button>
      </div>
      {editing ? (
        <div id={`${id}-editor`} className="mt-4">
          {children}
          {error ? (
            <p role="alert" className="mt-3 text-sm text-red-600">
              {error}
            </p>
          ) : null}
          <button type="button" onClick={onSave} disabled={saving} aria-busy={saving || undefined} className={saveCls}>
            {saving ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
                Saving
              </>
            ) : (
              "Save"
            )}
          </button>
        </div>
      ) : null}
    </section>
  );
}

function formatDOB(dobString) {
  const date = new Date(dobString);
  if (!dobString || isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" });
}

export default function AccountInfo() {
  const auth = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const email = auth?.user?.email;
  // A contact-policy refusal (422 CONTACT_INFO_NOT_ALLOWED): which field(s) to fix
  const [contactRefusal, setContactRefusal] = useState(null);
  const aboutRefused = !!contactRefusal?.fields?.some((f) => String(f).startsWith("about"));
  const languagesRefused = !!contactRefusal?.fields?.some((f) => String(f).startsWith("languages"));
  const [profileData, setProfileData] = useState(null);
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [searchLanguage, setSearchLanguage] = useState("");
  const [searchState, setSearchState] = useState("");
  const fileInputRef = useRef(null);
  // One photo change at a time (upload or clear); the avatar shows progress.
  const [photoBusy, setPhotoBusy] = useState(false);
  // The open row ("phone" | "address" | "languages" | "about"), its message, and what Cancel restores.
  const [editing, setEditing] = useState(null);
  const editingRef = useRef(null);
  editingRef.current = editing;
  const [rowError, setRowError] = useState("");
  const [saving, setSaving] = useState(false);
  const beforeEdit = useRef(null);
  const rowButtons = useRef({});
  // Cached per e-mail and shared with the Profile tab's card: re-opening paints at once.
  const {
    data: fetchedProfile,
    error: profileError,
    isError: profileFailed,
    isFetching: profileFetching,
    refetch: refetchProfile,
  } = useAccountProfile(email);
  useEffect(() => {
    if (!fetchedProfile || editingRef.current) return; // a background refetch never wipes an open row
    setProfileData(fetchedProfile);
    setAvatarUrl(fetchedProfile.profilePicture);
  }, [fetchedProfile]);

  // Edit: the row's first field takes focus (the keyboard opens there on phones).
  useEffect(() => {
    if (!editing) return;
    document.getElementById(`${editing}-editor`)?.querySelector("input, textarea, button[role='combobox']")?.focus();
  }, [editing]);

  const patchCache = (patch) =>
    queryClient.setQueryData(queryKeys.account(email), (prev) => (prev ? { ...prev, ...patch } : prev));

  const handleAvatarClick = () => {
    if (photoBusy) return;
    fileInputRef.current?.click();
  };
  // Upload a new profile photo. The server stores it, points the profile at
  // it and removes the replaced picture itself — the old one must NOT be
  // deleted first (a failed upload then left a broken avatar). Photos are
  // fitted under the API's 4.5 MB request cap in the browser (HEIC included).
  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // the same file can be picked again
    if (!file || photoBusy) return;
    const MAX_SIZE = 40 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      toast.error(`File too large: ${file.name}. Max size is 40MB.`);
      return;
    }
    const heic = /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
    if (!heic && !["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Please select a JPG, PNG or WEBP image.");
      return;
    }
    setPhotoBusy(true);
    try {
      let ready = file;
      if (heic || file.size > 4_000_000) {
        ({ file: ready } = await fitImage(file, { maxBytes: 4_000_000, maxEdge: 3840, passThroughTypes: [] }));
      }
      const formData = new FormData();
      formData.append("file", ready);
      const userId = JSON.parse(localStorage.getItem("userId"));
      const res = await axios.post(`${API_URL}/uploads/profile?userId=${userId}`, formData, {
        headers: { "Content-Type": "multipart/form-data", ...authHeaders() },
      });
      setAvatarUrl(res.data.url);
      patchCache({ profilePicture: res.data.url });
      toast.success("Profile photo updated");
    } catch (error) {
      console.error("Upload failed:", error);
      const data = error?.response?.data;
      toast.error(
        error instanceof ImagePrepError
          ? error.code === "UNDECODABLE"
            ? "This photo format isn't supported here. Please choose a JPG or PNG."
            : "This photo is too large to upload. Please choose a smaller one."
          : data?.message ||
              data?.error ||
              (error?.response
                ? "Couldn't upload the photo. Please try again."
                : "Couldn't reach the server. Please check your connection and try again."),
      );
    } finally {
      setPhotoBusy(false);
    }
  };
  // Remove the profile photo: the server deletes it and clears it from the
  // profile in the same request, so the avatar never points at a deleted file.
  const handleDelete = async () => {
    if (!avatarUrl || photoBusy) return;
    setPhotoBusy(true);
    try {
      await axios.delete(`${API_URL}/uploads/delete`, { data: { url: avatarUrl }, headers: authHeaders() });
      setAvatarUrl("");
      patchCache({ profilePicture: "" });
      toast.success("Profile photo removed");
    } catch (error) {
      console.error(error);
      const data = error?.response?.data;
      toast.error(data?.message || data?.error || "Couldn't remove the photo. Please try again.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleChangePhone = (value) => {
    const digitsOnly = (value || "").replace(/\D/g, "").slice(0, 10);
    setProfileData((prev) => ({ ...prev, phone: digitsOnly }));
  };
  const handleChangeAddress = (field, value) => {
    const next = field === "postalCode" ? (value || "").replace(/\D/g, "").slice(0, 6) : value;
    setProfileData((prev) => ({ ...prev, address: { ...prev.address, [field]: next } }));
  };
  const toggleLanguage = (lang) => {
    setContactRefusal(null);
    setProfileData((prev) => {
      const current = prev.languages || [];
      return { ...prev, languages: current.includes(lang) ? current.filter((l) => l !== lang) : [...current, lang] };
    });
  };

  const startEdit = (row) => {
    if (photoBusy) return; // the save sends the photo URL too: wait for the new one
    beforeEdit.current = profileData;
    setRowError("");
    setContactRefusal(null);
    setSearchLanguage("");
    setSearchState("");
    setEditing(row);
  };
  const closeEdit = () => {
    const row = editingRef.current;
    setEditing(null);
    setRowError("");
    // focus goes back where the reader was: the row's Edit link
    requestAnimationFrame(() => rowButtons.current[row]?.focus());
  };
  const cancelEdit = () => {
    if (beforeEdit.current) setProfileData(beforeEdit.current);
    setContactRefusal(null);
    closeEdit();
  };

  // What stops this row from being saved (shown under its fields), or "".
  const rowProblem = (row) => {
    const phone = profileData?.phone ? String(profileData.phone) : "";
    if (row === "phone") return /^\d{10}$/.test(phone) ? "" : "Enter a 10-digit mobile number.";
    // the API saves the whole profile and needs the mobile number every time
    if (!/^\d{10}$/.test(phone)) return "Add your mobile number first: it's needed to save your profile.";
    const postal = profileData?.address?.postalCode ? String(profileData.address.postalCode) : "";
    if (row === "address" && postal && !/^\d{6}$/.test(postal)) return "Postal code must be 6 digits.";
    return "";
  };

  const saveRow = async () => {
    if (saving || photoBusy) return; // Enter in the phone field skips the disabled Save button
    const problem = rowProblem(editing);
    if (problem) {
      setRowError(problem);
      return;
    }
    setSaving(true);
    setRowError("");
    const formData = {
      firstName: profileData.firstName,
      lastName: profileData.lastName,
      dob: profileData.dob, // Date of Birth (non-editable)
      phoneNumber: profileData.phone,
      profilePicture: avatarUrl,
      address: {
        street: profileData.address?.street || "",
        city: profileData.address?.city || "",
        state: profileData.address?.state || "",
        postalCode: profileData.address?.postalCode || "",
        country: profileData.address?.country || "",
      },
      languages: profileData?.languages || [],
      about: profileData?.about || "",
      governmentIdType: profileData.governmentIdType,
    };
    try {
      const res = await fetch(`${API_URL}/accounts?email=${encodeURIComponent(profileData.email)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(formData),
      });
      if (!res.ok) {
        const refusal = await contactInfoErrorFromResponse(res);
        if (refusal) {
          // Keep what was typed; say what to remove and where, and mark the field.
          setContactRefusal(refusal);
          toast.error(refusal.toast, { duration: 9000 });
          // The server checks the whole saved profile: older text in a row that is not open can refuse
          // this save too. Say under the open row which one to fix (that row shows the full reason).
          const refused = [...new Set((refusal.fields || []).map((f) => (String(f).startsWith("about") ? "About you" : String(f).startsWith("languages") ? "Languages" : null)).filter(Boolean))];
          const openName = editing === "about" ? "About you" : editing === "languages" ? "Languages" : null;
          const others = refused.filter((n) => n !== openName);
          if (!refused.length) setRowError(refusal.message);
          else if (others.length) setRowError(`${others.join(" and ")} ${others.length > 1 ? "have" : "has"} contact details, so your profile can't be saved yet. Remove them there first.`);
          return;
        }
        setRowError(
          res.status === 409
            ? "That mobile number is already used by another account."
            : res.status === 401 || res.status === 403
              ? "Your session has expired. Log in again to save."
              : "Couldn't save. Please try again.",
        );
        return;
      }
      const updatedData = await res.json();
      setContactRefusal(null);
      setProfileData((prev) => ({ ...prev, ...updatedData }));
      // Only after the 2xx: refresh the cached profile and the login snapshot
      // the navbar reads, so the new details show everywhere without a reload.
      patchCache(updatedData);
      try {
        const snapshot = readJSON(localStorage, "user", null);
        if (snapshot && typeof snapshot === "object") {
          localStorage.setItem(
            "user",
            JSON.stringify({
              ...snapshot,
              firstName: updatedData?.firstName ?? snapshot.firstName,
              lastName: updatedData?.lastName ?? snapshot.lastName,
            }),
          );
        }
      } catch {
        // storage unavailable; the navbar picks the name up at next login
      }
      toast.success("Saved");
      closeEdit();
    } catch (error) {
      console.error("Error saving profile:", error);
      setRowError(
        typeof navigator !== "undefined" && navigator.onLine === false
          ? "You're offline. Check your connection and try again."
          : "Couldn't save. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  const shell = (body) => (
    <div className="mx-auto w-full max-w-2xl px-5 pb-16 pt-4 font-poppins md:px-6 md:pt-10">
      {/* phones: the top bar carries the title (components/nav/guest-phone-bar) */}
      <h1 className="sr-only font-bricolage text-[32px] font-semibold leading-tight text-absoluteDark md:not-sr-only md:mb-4 md:block">
        Personal information
      </h1>
      {body}
    </div>
  );

  // The profile request failed and nothing is cached: say so (the skeleton
  // below would pulse forever). 401/403 = the session is gone, so the way out
  // is logging in again; anything else may be transient, so offer a retry.
  if (!profileData && profileFailed) {
    const signedOut = profileError?.status === 401 || profileError?.status === 403;
    return shell(
      <div className="py-8">
        {signedOut ? (
          <LoadError
            title="Your session has expired"
            message="Log in again to see your profile."
            retryLabel="Log in"
            onRetry={() => goToLogin(router)}
          />
        ) : (
          <LoadError
            title="Couldn't load your profile"
            message="Check your connection and try again."
            onRetry={() => refetchProfile()}
            retrying={profileFetching}
          />
        )}
      </div>,
    );
  }
  if (!profileData) {
    return shell(
      <div aria-busy="true" aria-label="Loading your details" className="animate-pulse motion-reduce:animate-none">
        <div className="flex items-center gap-4 border-b border-gray-200 py-5">
          <div className="h-20 w-20 rounded-full bg-gray-200" />
          <div className="h-4 w-32 rounded bg-gray-200" />
        </div>
        {[40, 28, 52, 36, 60, 32, 48].map((w, i) => (
          <div key={i} className="border-b border-gray-200 py-5">
            <div className="h-4 w-28 rounded bg-gray-200" />
            <div className="mt-2 h-4 rounded bg-gray-100" style={{ width: `${w}%` }} />
          </div>
        ))}
      </div>,
    );
  }

  const filteredLanguages = languages.filter((item) => item.toLowerCase().includes(searchLanguage.toLowerCase()));
  const filteredStates = states.filter((item) => item.toLowerCase().includes(searchState.toLowerCase()));
  const fullName = `${profileData.firstName || ""} ${profileData.lastName || ""}`.trim();
  const addr = profileData.address || {};
  const addressLine = [addr.street, addr.city, [addr.state, addr.postalCode].filter(Boolean).join(" "), addr.country]
    .map((s) => (s || "").trim())
    .filter(Boolean)
    .join(", ");
  const rowProps = (row) => ({
    editing: editing === row,
    // another row is open, or a photo is still uploading (a save sends the photo URL too)
    dimmed: (!!editing && editing !== row) || (photoBusy && editing !== row),
    saving: saving && editing === row,
    error: editing === row ? rowError : "",
    onEdit: () => startEdit(row),
    onCancel: cancelEdit,
    onSave: saveRow,
    buttonRef: (el) => {
      rowButtons.current[row] = el;
    },
  });

  return shell(
    <>
      {/* Photo: tap it (or Change / Add) to pick one; Remove clears it. Saved at once by the server. */}
      <section aria-labelledby="photo-label" className={cn("flex items-center gap-4 border-b border-gray-200 py-5", editing && "pointer-events-none opacity-40")}>
        <button
          type="button"
          onClick={handleAvatarClick}
          disabled={photoBusy || !!editing}
          aria-label={avatarUrl ? "Change profile photo" : "Add a profile photo"}
          aria-busy={photoBusy || undefined}
          className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen focus-visible:ring-offset-2"
        >
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- the account's own photo (Spaces CDN)
            <img src={avatarUrl} alt="" className={cn("h-full w-full object-cover transition-opacity duration-200", photoBusy && "opacity-50")} />
          ) : (
            <span aria-hidden="true" className="flex h-full w-full items-center justify-center bg-primaryGreen text-3xl font-semibold text-white">
              {(profileData.firstName || profileData.email || "").trim().charAt(0).toUpperCase() || <UserRound className="h-8 w-8" />}
            </span>
          )}
          {photoBusy ? (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <Loader2 className="h-6 w-6 text-white motion-safe:animate-spin" aria-hidden="true" />
            </span>
          ) : null}
        </button>
        <div className="min-w-0 flex-1">
          <h2 id="photo-label" className="text-base font-semibold text-absoluteDark">
            Profile photo
          </h2>
          <div className="mt-1 flex flex-wrap gap-x-4">
            <button type="button" onClick={handleAvatarClick} disabled={photoBusy || !!editing} className={rowLinkCls}>
              {avatarUrl ? "Change" : "Add"}
            </button>
            {avatarUrl ? (
              <button type="button" onClick={handleDelete} disabled={photoBusy || !!editing} className={rowLinkCls}>
                Remove
              </button>
            ) : null}
          </div>
        </div>
        <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" tabIndex={-1} aria-hidden="true" />
      </section>

      <div className={cn(editing && "pointer-events-none opacity-40")}>
        <InfoRow id="name" label="Legal name" value={fullName} />
        <InfoRow id="dob" label="Date of birth" value={formatDOB(profileData.dob)} />
        <InfoRow id="email" label="Email address" value={profileData.email} />
      </div>

      <EditRow id="phone" label="Mobile number" value={profileData.phone ? `+91 ${profileData.phone}` : ""} {...rowProps("phone")}>
        <div className="flex max-w-sm items-stretch">
          <span aria-hidden="true" className="flex h-[48px] items-center rounded-l-lg border border-r-0 border-gray-300 bg-gray-50 px-3 text-base text-graphite">
            +91
          </span>
          <input
            aria-label="Mobile number"
            autoComplete="tel-national"
            inputMode="tel"
            pattern="\d*"
            placeholder="98765 43210"
            value={profileData.phone || ""}
            onChange={(e) => handleChangePhone(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && saveRow()}
            className={cn(fieldCls, "rounded-l-none")}
          />
        </div>
      </EditRow>

      <EditRow id="address" label="Address" value={addressLine} {...rowProps("address")}>
        <div className="space-y-3">
          <input aria-label="Street" autoComplete="street-address" placeholder="Street" value={addr.street || ""} onChange={(e) => handleChangeAddress("street", e.target.value)} className={fieldCls} />
          <div className="grid grid-cols-1 gap-3 [@media(min-width:400px)]:grid-cols-2">
            <input aria-label="City" autoComplete="address-level2" placeholder="City" value={addr.city || ""} onChange={(e) => handleChangeAddress("city", e.target.value)} className={fieldCls} />
            <Select value={addr.state || undefined} onValueChange={(value) => handleChangeAddress("state", value)}>
              <SelectTrigger aria-label="State" className="h-[48px] w-full rounded-lg border-gray-300 text-base">
                <SelectValue placeholder="State" />
              </SelectTrigger>
              <SelectContent
                position="popper"
                side="bottom"
                align="start"
                sideOffset={4}
                avoidCollisions={false}
                // Collisions are off (the list always opens below the field), so cap the
                // width at the space to the field's right: the longest state name used
                // to push the list 150–185px past the screen edge on phones.
                className="max-h-60 overflow-y-auto max-w-[var(--radix-select-content-available-width)]"
              >
                <div className="px-1 py-2">
                  <input
                    aria-label="Search states"
                    placeholder="Search states"
                    value={searchState}
                    onChange={(e) => setSearchState(e.target.value)}
                    onKeyDown={(e) => e.stopPropagation()}
                    className={cn(fieldCls, "h-10 text-sm")}
                  />
                </div>
                {filteredStates.length > 0 ? (
                  filteredStates.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))
                ) : (
                  <p className="px-3 py-2 text-sm text-stone">No state found</p>
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-1 gap-3 [@media(min-width:400px)]:grid-cols-2">
            <input aria-label="Postal code" autoComplete="postal-code" inputMode="numeric" pattern="\d*" placeholder="Postal code" value={addr.postalCode || ""} onChange={(e) => handleChangeAddress("postalCode", e.target.value)} className={fieldCls} />
            <Select value={addr.country || undefined} onValueChange={(value) => handleChangeAddress("country", value)}>
              <SelectTrigger aria-label="Country" className="h-[48px] w-full rounded-lg border-gray-300 text-base">
                <SelectValue placeholder="Country" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="India">India</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </EditRow>

      <EditRow
        id="languages"
        label="Languages"
        value={(profileData.languages || []).join(", ")}
        help="Shown on your profile."
        {...rowProps("languages")}
      >
        <input
          aria-label="Search languages"
          placeholder="Search languages"
          value={searchLanguage}
          onChange={(e) => setSearchLanguage(e.target.value)}
          className={fieldCls}
        />
        <ul className="mt-3 max-h-64 overflow-y-auto rounded-lg border border-gray-200" aria-label="Languages">
          {filteredLanguages.length > 0 ? (
            filteredLanguages.map((lang) => (
              <li key={lang}>
                <label className="flex min-h-[44px] cursor-pointer items-center gap-3 px-3 text-[15px] text-absoluteDark [@media(hover:hover)]:hover:bg-gray-50">
                  <input
                    type="checkbox"
                    checked={!!profileData.languages?.includes(lang)}
                    onChange={() => toggleLanguage(lang)}
                    className="h-5 w-5 accent-absoluteDark"
                  />
                  {lang}
                </label>
              </li>
            ))
          ) : (
            <li className="px-3 py-3 text-sm text-stone">No language found</li>
          )}
        </ul>
        {languagesRefused ? (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {contactRefusal.message}
          </p>
        ) : null}
      </EditRow>

      <EditRow
        id="about"
        label="About you"
        value={profileData.about || ""}
        help="Shown on your profile. Contact details (phone numbers, e-mails, links) aren't allowed."
        {...rowProps("about")}
      >
        <Textarea
          aria-label="About you"
          className={cn("h-40 w-full rounded-lg px-3 py-3 text-base", aboutRefused ? "border-red-500 focus-visible:ring-red-500" : "border-gray-300")}
          value={profileData.about || ""}
          placeholder="Write something fun about you"
          maxLength={500}
          aria-invalid={aboutRefused || undefined}
          aria-describedby={aboutRefused ? "about-contact-error" : undefined}
          onChange={(e) => {
            setContactRefusal(null);
            setProfileData((prev) => ({ ...prev, about: e.target.value }));
          }}
        />
        <div className="mt-1 text-right text-sm text-stone">{profileData.about?.length || 0}/500</div>
        {aboutRefused ? (
          <p id="about-contact-error" role="alert" className="mt-2 text-sm text-red-600">
            {contactRefusal.message}
          </p>
        ) : null}
      </EditRow>
    </>,
  );
}
