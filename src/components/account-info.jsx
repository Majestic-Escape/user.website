"use client";

import { authHeaders } from "@/lib/session";
import { useState, useRef, useEffect } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { LoadError } from "@/components/ui/load-error";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { goToLogin } from "@/lib/auth-return";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import axios from "axios";
import { fitImage, ImagePrepError } from "@/lib/image-upload";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { USER } from "@/lib/query-presets";
import { queryKeys } from "@/lib/query-keys";
import { readJSON } from "@/lib/storage";
import { contactInfoErrorFrom, contactInfoErrorFromResponse } from "@/lib/contactInfoError";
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
export default function AccountInfo() {
  const auth = useAuth();
  // A contact-policy refusal (422 CONTACT_INFO_NOT_ALLOWED): which field(s) to fix
  const [contactRefusal, setContactRefusal] = useState(null);
  const aboutRefused = !!contactRefusal?.fields?.some((f) => String(f).startsWith("about"));
  const languagesRefused = !!contactRefusal?.fields?.some((f) => String(f).startsWith("languages"));
  const [profileData, setProfileData] = useState(null);
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [searchLanguage, setSearchLanguage] = useState("");
  const [language, setLanguage] = useState("");
  const [searchState, setSearchState] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const fileInputRef = useRef(null);
  // One photo change at a time (upload or clear); the avatar shows progress.
  const [photoBusy, setPhotoBusy] = useState(false);
  const dropdownRef = useRef(null);
  // Profile is cached per email (USER preset) so re-opening the account
  // page paints instantly; the editable form state below is seeded from it.
  const queryClient = useQueryClient();
  const email = auth?.user?.email;
  const router = useRouter();
  const {
    data: fetchedProfile,
    error: profileError,
    isError: profileFailed,
    isFetching: profileFetching,
    refetch: refetchProfile,
  } = useQuery({
    queryKey: queryKeys.account(email),
    queryFn: async () => {
      const res = await fetch(`${API_URL}/accounts?email=${encodeURIComponent(email)}`, {
        headers: authHeaders(),
      });
      if (!res.ok) {
        // `status` lets the query preset skip the retry for a 4xx (a definite
        // answer) and lets the screen tell "session expired" from "server down".
        throw Object.assign(new Error(`Failed to fetch profile (status: ${res.status})`), {
          status: res.status,
        });
      }
      return res.json();
    },
    enabled: !!email,
    ...USER,
  });
  useEffect(() => {
    if (!fetchedProfile) return;
    setProfileData(fetchedProfile);
    setAvatarUrl(fetchedProfile.profilePicture);
  }, [fetchedProfile]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  function formatDOB(dobString) {
    const date = new Date(dobString);
    if (isNaN(date.getTime())) {
      return "Invalid Date";
    }
    // Format options: month as long name, day as numeric, and year as numeric.
    const options = { year: "numeric", month: "long", day: "numeric" };
    return date.toLocaleDateString(undefined, options);
  }

  // Trigger file input click when avatar is clicked
  const handleAvatarClick = () => {
    if (photoBusy) return;
    fileInputRef.current?.click();
  };

  if (process.env.NEXT_PUBLIC_ENV === "dev") {
    console.log("xyzabc", avatarUrl);
  }
  // Handle file upload and convert file to base64 URL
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
    if (
      !heic &&
      !["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(file.type)
    ) {
      toast.error("Please select a JPG, PNG or WEBP image.");
      return;
    }

    setPhotoBusy(true);
    try {
      let ready = file;
      if (heic || file.size > 4_000_000) {
        ({ file: ready } = await fitImage(file, {
          maxBytes: 4_000_000,
          maxEdge: 3840,
          passThroughTypes: [],
        }));
      }
      const formData = new FormData();
      formData.append("file", ready);
      const userId = JSON.parse(localStorage.getItem("userId"));
      const res = await axios.post(
        `${API_URL}/uploads/profile?userId=${userId}`,
        formData,
        {
          headers: { "Content-Type": "multipart/form-data", ...authHeaders() },
        }
      );
      setAvatarUrl(res.data.url);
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
                : "Couldn't reach the server. Please check your connection and try again.")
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
      await axios.delete(`${API_URL}/uploads/delete`, {
        data: { url: avatarUrl },
        headers: authHeaders(),
      });
      setAvatarUrl("");
      toast.success("Profile photo removed");
    } catch (error) {
      console.error(error);
      const data = error?.response?.data;
      toast.error(
        data?.message ||
          data?.error ||
          "Couldn't remove the photo. Please try again."
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  // Update phone number in state
  const handleChangePhone = (value) => {
    const digitsOnly = (value || "").replace(/\D/g, "").slice(0, 10);
    setProfileData((prev) => ({ ...prev, phone: digitsOnly }));
    // setProfileData((prev) => ({ ...prev, phone: e.target.value }));
  };
  const handleChangeLanguage = (value) => {
    setProfileData((prev) => ({ ...prev, languages: value }));
    setLanguage(value);
  };
  const handleChangeState = (value) => {
    setProfileData((prev) => ({ ...prev, language: value }));
    setLanguage(value);
  };
  const handleChangeCountry = (value) => {
    setProfileData((prev) => ({ ...prev, language: value }));
    setLanguage(value);
  };

  // Update address fields in state
  const handleChangeAddress = (field, value) => {
    if (field === "postalCode") {
      const digitsOnly = (value || "").replace(/\D/g, "").slice(0, 6);
      setProfileData((prev) => ({
        ...prev,
        address: {
          ...prev.address,
          [field]: digitsOnly,
        },
      }));
      return;
    }
    setProfileData((prev) => ({
      ...prev,
      address: {
        ...prev.address,
        [field]: value,
      },
    }));
  };
  const validatePhoneAndPostal = () => {
    const phone = profileData?.phone ? String(profileData.phone) : "";
    const postal = profileData?.address?.postalCode
      ? String(profileData.address.postalCode)
      : "";

    if (!/^\d{10}$/.test(phone)) {
      toast.error("Mobile number must be exactly 10 digits.");
      return false;
    }

    if (postal && !/^\d{6}$/.test(postal)) {
      // If postal is optional, you may only validate when non-empty. Change as needed.
      toast.error("Postal code must be exactly 6 digits.");
      return false;
    }

    return true;
  };
  // Submit the updated profile data via a PUT request
  const handleSubmit = async () => {
    if (!validatePhoneAndPostal()) {
      return; // don't proceed when invalid
    }
    // Build the form data payload matching the backend route requirements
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
      const res = await fetch(
        `${API_URL}/accounts?email=${encodeURIComponent(profileData.email)}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            ...authHeaders(),
          },
          body: JSON.stringify(formData),
        }
      );

      if (!res.ok) {
        const refusal = await contactInfoErrorFromResponse(res);
        if (refusal) {
          // Keep what was typed; say what to remove and where, and mark the field.
          setContactRefusal(refusal);
          toast.error(refusal.toast, { duration: 9000 });
          return;
        }
        throw new Error("Failed to save profile");
      }

      const updatedData = await res.json();
      setContactRefusal(null);
      toast.success("Profile updated successfully!");
      setProfileData((prev) => ({ ...prev, ...updatedData })); // Update local state with the latest profile data
      // Only after the 2xx: refresh the cached profile and the login snapshot
      // the navbar reads, so the new name shows everywhere without a reload.
      queryClient.setQueryData(queryKeys.account(email), (prev) => ({
        ...(prev ?? {}),
        ...updatedData,
      }));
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
    } catch (error) {
      console.error("Error saving profile:", error);
      toast.error("Failed to save profile.");
    }
  };

  // console.log(
  //   "abbbout",
  //   profileData?.about,
  //   profileData?.email,
  //   profileData?.languages
  // );
  // The profile request failed and nothing is cached: say so (the skeleton
  // below would pulse forever). 401/403 = the session is gone, so the way out
  // is logging in again; anything else may be transient, so offer a retry.
  if (!profileData && profileFailed) {
    const signedOut = profileError?.status === 401 || profileError?.status === 403;
    return (
      <div className="max-w-4xl mx-auto p-4">
        <Card>
          <CardContent className="p-6">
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
          </CardContent>
        </Card>
      </div>
    );
  }
  // Render a skeleton view until profileData is loaded
  if (!profileData) {
    return (
      <div className="max-w-4xl mx-auto p-4">
        <Card>
          <CardContent className="p-6 animate-pulse space-y-6">
            {/* Skeleton for Profile Image */}
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 bg-gray-300 rounded-full" />
              <div className="flex-1">
                <div className="h-4 bg-gray-300 rounded w-1/3 mb-2" />
                <div className="h-3 bg-gray-300 rounded w-1/2" />
              </div>
            </div>
            {/* Skeleton for Full Name */}
            <div>
              <div className="h-4 bg-gray-300 rounded w-1/2 mb-2" />
            </div>
            <hr className="border-gray-300" />
            {/* Skeleton for Email */}
            <div>
              <div className="h-4 bg-gray-300 rounded w-2/3 mb-2" />
            </div>
            <hr className="border-gray-300" />
            {/* Skeleton for Date of Birth */}
            <div>
              <div className="h-4 bg-gray-300 rounded w-1/4 mb-2" />
            </div>
            <hr className="border-gray-300" />
            {/* Skeleton for Phone */}
            <div>
              <div className="h-10 bg-gray-300 rounded" />
            </div>
            <hr className="border-gray-300" />
            {/* Skeleton for Government ID */}
            <div>
              <div className="h-4 bg-gray-300 rounded w-1/3 mb-2" />
              <div className="h-3 bg-gray-300 rounded w-1/4" />
            </div>
            <hr className="border-gray-300" />
            {/* Skeleton for Address */}
            <div className="space-y-2">
              <div className="h-10 bg-gray-300 rounded" />
              <div className="grid grid-cols-2 gap-2">
                <div className="h-10 bg-gray-300 rounded" />
                <div className="h-10 bg-gray-300 rounded" />
              </div>
              <div className="h-10 bg-gray-300 rounded" />
              <div className="h-10 bg-gray-300 rounded" />
            </div>
            {/* Skeleton for Save Button */}
            <div className="pt-4">
              <div className="h-12 bg-gray-300 rounded w-32" />
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const filteredLanguages = languages?.filter((item) =>
    item?.toLowerCase().includes(searchLanguage.toLowerCase())
  );
  const filteredStates = states?.filter((item) =>
    item?.toLowerCase().includes(searchState.toLowerCase())
  );
  const toggleLanguage = (lang) => {
    setProfileData((prev) => {
      const current = prev.languages || [];
      const updated = current.includes(lang)
        ? current.filter((l) => l !== lang)
        : [...current, lang];
      return { ...prev, languages: updated };
    });
  };
  return (
    <div className="max-w-4xl mx-auto p-4">
      <Card>
        <CardContent className="p-6 space-y-6">
          {/* Profile Image */}
          <div>
            <h2 className="text-lg font-semibold mb-4">Profile Image</h2>
            <div className="flex items-center gap-4">
              <div className="relative">
                <Avatar
                  className={`w-20 h-20 cursor-pointer transition-opacity duration-200 motion-reduce:transition-none ${photoBusy ? "opacity-50" : ""}`}
                  onClick={handleAvatarClick}
                  aria-busy={photoBusy}
                >
                  <AvatarImage
                    src={avatarUrl || "/placeholder.svg"}
                    alt="Profile"
                  />
                  <AvatarFallback>U</AvatarFallback>
                </Avatar>
                {photoBusy && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center animate-in fade-in-0 duration-200 motion-reduce:animate-none">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-700 border-t-transparent" />
                  </div>
                )}
              </div>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="image/*"
                className="hidden"
              />
              <p className="text-sm text-muted-foreground">
                Click on the avatar to upload your own image.
              </p>
            </div>
            <Button
              className="mt-6"
              onClick={handleDelete}
              disabled={!avatarUrl || photoBusy}
            >
              Clear Image
            </Button>
          </div>

          {/* Full Name (non-editable) */}
          <div>
            <h2 className="text-lg font-semibold mb-1">Full Name</h2>
            <p className="[overflow-wrap:anywhere]">
              {profileData?.firstName} {profileData?.lastName}
            </p>
          </div>
          <hr />
          <div>
            <h2 className="text-lg font-semibold mb-1">Date of Birth</h2>
            <p>{formatDOB(profileData?.dob)}</p>
          </div>
          <hr />

          {/* Email Address (non-editable) */}
          <div>
            <h2 className="text-lg font-semibold mb-1">Email Address</h2>
            <p className="[overflow-wrap:anywhere]">{profileData.email}</p>
          </div>
          <hr />

          {/* Date of Birth (non-editable) */}

          {/* Phone Number (editable) */}
          <h2 className="text-lg font-semibold">Mobile Number</h2>
          <div className="flex items-center max-w-md">
            <div
              aria-hidden
              className="px-3 h-10 flex items-center justify-center bg-gray-50 text-sm rounded-l-md border border-r-0 border-gray-200"
            >
              +91
            </div>

            <Input
              placeholder="98765*****"
              aria-label="Phone number"
              autoComplete="tel-national"
              value={profileData.phone || ""}
              onChange={(e) => handleChangePhone(e.target.value)}
              className="rounded-r-md h-10 border-gray-200"
              inputMode="tel"
              pattern="\d*"
            />
          </div>

          <hr />

          {/* Government Registered ID */}
          {/* <div>
            <h2 className="text-lg font-semibold mb-1">
              Government Registered ID
            </h2>
            {profileData.governmentIdType ? (
              <p>{profileData.governmentIdType}</p>
            ) : (
              <>
                <p className="text-red-500 py-1.5 px-2 block rounded bg-red-50 text-sm font-medium border border-red-500 mb-2">
                  You haven't completed your KYC yet.
                </p>
                <Link
                  href="#"
                  className="text-primaryGreen hover:text-brightGreen underline"
                >
                  Complete KYC
                </Link>
              </>
            )}
          </div> */}
          {/* <hr /> */}

          {/* Detailed Address (editable) */}
          <div>
            <h2 className="text-lg font-semibold mb-2">Detailed Address</h2>
            <div className="space-y-2">
              <Input
                className="h-10"
                placeholder="Street"
                aria-label="Street"
                autoComplete="street-address"
                value={profileData.address?.street || ""}
                onChange={(e) => handleChangeAddress("street", e.target.value)}
              />
              <div className="grid grid-cols-2 gap-2">
                <Input
                  className="h-10"
                  placeholder="City"
                  aria-label="City"
                  autoComplete="address-level2"
                  value={profileData.address?.city || ""}
                  onChange={(e) => handleChangeAddress("city", e.target.value)}
                />
                {/* <Input
                  className="h-10"
                  placeholder="State"
                  value={profileData.address?.state || ""}
                  onChange={(e) => handleChangeAddress("state", e.target.value)}
                /> */}
                <Select
                  value={profileData.address?.state || undefined}
                  onValueChange={(value) => handleChangeAddress("state", value)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select State" />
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
                    className="max-h-40 overflow-y-auto max-w-[var(--radix-select-content-available-width)]"
                  >
                    {/* Search input inside dropdown */}
                    <div className="py-2 px-1">
                      <Input
                        placeholder="Search Language..."
                        value={searchState}
                        onChange={(e) => setSearchState(e.target.value)}
                        className="w-full"
                        onKeyDown={(e) => e.stopPropagation()}
                      />
                    </div>

                    {filteredStates.length > 0 ? (
                      filteredStates.map((item) => (
                        <SelectItem key={item} value={item}>
                          {item}
                        </SelectItem>
                      ))
                    ) : (
                      <SelectItem key="not found" value="not found">
                        Not Found
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>
              <Input
                className="h-10"
                placeholder="Postal Code"
                aria-label="Postal code"
                autoComplete="postal-code"
                value={profileData.address?.postalCode || ""}
                inputMode="numeric"
                pattern="\d*"
                onChange={(e) =>
                  handleChangeAddress("postalCode", e.target.value)
                }
              />
              {/* <Input
                className="h-10"
                placeholder="Country"
                value={profileData.address?.country || ""}
                onChange={(e) => handleChangeAddress("country", e.target.value)}
              /> */}
              <Select
                value={profileData.address?.country || undefined}
                onValueChange={(value) => handleChangeAddress("country", value)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select Country" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={"India"}>India</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <hr />
          <div>
            <h2 className="text-lg font-semibold mb-2">Languages</h2>

            {/* Dropdown Toggle */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setDropdownOpen((prev) => !prev)}
                className="w-full border border-gray-300 rounded-md py-2 px-3 flex justify-between items-center bg-white"
              >
                {profileData?.languages?.length > 0
                  ? `${profileData.languages.length} selected`
                  : "Select Languages You Speak"}
                <span className="ml-2">▾</span>
              </button>

              {/* Dropdown Content */}
              <div ref={dropdownRef} className="relative">
                {dropdownOpen && (
                  <div className="absolute z-50 mt-1 w-full bg-white border border-gray-200 rounded-md shadow-md max-h-60 overflow-y-auto">
                    <div className="p-2">
                      <Input
                        placeholder="Search Language..."
                        value={searchLanguage}
                        onChange={(e) => setSearchLanguage(e.target.value)}
                        className="w-full"
                      />
                    </div>

                    {filteredLanguages.length > 0 ? (
                      filteredLanguages.map((lang) => (
                        <label
                          key={lang}
                          className="flex items-center px-3 py-2 hover:bg-gray-100 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={profileData.languages?.includes(lang)}
                            onChange={() => toggleLanguage(lang)}
                            className="mr-2"
                          />
                          {lang}
                        </label>
                      ))
                    ) : (
                      <p className="px-3 py-2 text-gray-500">
                        No results found
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {languagesRefused && (
              <p role="alert" className="mt-2 text-sm text-red-600">
                {contactRefusal.message}
              </p>
            )}
            {/* Display Selected Languages */}
            {profileData.languages?.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3">
                {profileData.languages.map((lang) => (
                  <span
                    key={lang}
                    className="bg-green-100 text-green-700 text-sm px-2 py-1 rounded-full"
                  >
                    {lang}
                  </span>
                ))}
              </div>
            )}
          </div>

          <hr />
          <div>
            <h2 className="text-lg font-semibold mb-2">About Me</h2>

            <Textarea
              className={`px-4 py-4 border h-40 w-full ${aboutRefused ? "border-red-500 focus-visible:ring-red-500" : "border-gray"}`}
              type="text"
              value={profileData?.about || ""}
              placeholder="Write something fun....."
              maxLength={500}
              aria-invalid={aboutRefused || undefined}
              aria-describedby={aboutRefused ? "about-contact-error" : undefined}
              onChange={(e) => {
                setContactRefusal(null);
                setProfileData((prev) => ({ ...prev, about: e.target.value }));
              }}
            />
            {aboutRefused && (
              <p id="about-contact-error" role="alert" className="mt-2 text-sm text-red-600">
                {contactRefusal.message}
              </p>
            )}
            <div className="text-sm text-muted-foreground text-right">
              {profileData?.about?.length || 0}/500
            </div>
          </div>

          {/* Save Button */}
          <div className="pt-4">
            <Button
              className="inline-block h-12 px-12 bg-primaryGreen hover:bg-brightGreen text-white"
              onClick={handleSubmit}
            >
              Save
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
