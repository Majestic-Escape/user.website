"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useLayoutEffect,
} from "react";
import { useCheckToken } from "@/services/useCheckToken";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { isPlainObject, readJSON } from "@/lib/storage";
import { socketManager } from "@/lib/socket";
import {
  SESSION_CLEARED_EVENT,
  clearSession,
  isRecentlyVerified,
  markVerified,
  readStoredToken,
  runVerificationOnce,
} from "@/lib/session";
type User = {
  email: string;
  // stored with the session by the login form; read by the nav (Profile, menu)
  name?: string;
  firstName?: string;
  avatar?: string;
};

// Add types for filter states
type FilterRooms = {
  bedrooms: number;
  beds: number;
  bathrooms: number;
};
type BookingQuery = {
  propertyId?: string;
  checkin?: string;
  checkout?: string;
  guests?: number;
  nights?: number;
  adults?: number;
  children?: number;
  infants?: number;
  checkinTime?: string;
  checkoutTime?: string;
  propertyImage?: string;
};
// A client component still renders on the server, where useLayoutEffect warns
// (React 18); the session read only matters in the browser anyway.
const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

type AuthContextType = {
  user: User | null;
  // false until the stored session has been read on the client. Server HTML
  // and the hydration render cannot know who is signed in, so auth-dependent
  // chrome (navbar, bottom navigation) renders a neutral placeholder while
  // this is false instead of flashing the signed-out variant on every load.
  authReady: boolean;
  login: (user: User) => void;
  logout: () => void;
  modalFilter: boolean;
  setModalFilter: React.Dispatch<React.SetStateAction<boolean>>;
  openModal: () => void;
  closeModal: () => void;
  toggleModal: () => void;
  modalCheckDate: {
    from: Date | undefined;
    to: Date | undefined;
  };
  setModalCheckDate: React.Dispatch<
    React.SetStateAction<{
      from: Date | undefined;
      to: Date | undefined;
    }>
  >;
  modalMobilePrice: number;
  setModalMobilePrice: React.Dispatch<React.SetStateAction<number>>;
  perNightPrice: string;
  setPerNightPrice: React.Dispatch<React.SetStateAction<string>>;
  bookingQuery: BookingQuery | null;
  setBookingQuery: React.Dispatch<React.SetStateAction<BookingQuery | null>>;

  // Filter states
  priceRange: number[];
  setPriceRange: React.Dispatch<React.SetStateAction<number[]>>;
  rooms: FilterRooms;
  setRooms: React.Dispatch<React.SetStateAction<FilterRooms>>;
  showAllAmenities: boolean;
  setShowAllAmenities: React.Dispatch<React.SetStateAction<boolean>>;
  propertyIsActive: boolean;
  setPropertyIsActive: React.Dispatch<React.SetStateAction<boolean>>;
  // false while a stay page shows a listing that is not publicly bookable
  // (unavailable panel, a host's preview): the phone price / Reserve bar is
  // not rendered then (it would carry the previous listing's price).
  stayBookable: boolean;
  setStayBookable: React.Dispatch<React.SetStateAction<boolean>>;
  openPriceModal: boolean;
  setOpenPriceModal: React.Dispatch<React.SetStateAction<boolean>>;
  // phone stay page: the full-screen date picker (opened from the bottom bar
  // or the price sheet; see stay/[id]/components/booking-widget.tsx)
  openStayDates: boolean;
  setOpenStayDates: React.Dispatch<React.SetStateAction<boolean>>;
  resetClicked: boolean;
  setResetClicked: React.Dispatch<React.SetStateAction<boolean>>;
  showAllProperties: boolean;
  setShowAllProperties: React.Dispatch<React.SetStateAction<boolean>>;
  addAmenities: string[];
  setAddAmenities: React.Dispatch<React.SetStateAction<string[]>>;
  addPlaceType: string;
  setAddPlaceType: React.Dispatch<React.SetStateAction<string>>;
  addPropertyType: string;
  setAddPropertyType: React.Dispatch<React.SetStateAction<string>>;
  bookingType: string;
  setBookingType: React.Dispatch<React.SetStateAction<string>>;
  petAllowed: string;
  setPetAllowed: React.Dispatch<React.SetStateAction<string>>;
  checkinType: string;
  setCheckinType: React.Dispatch<React.SetStateAction<string>>;
  returnUrl: string;
  setReturnUrl: React.Dispatch<React.SetStateAction<string>>;
  activeTab: string;
  setActiveTab: React.Dispatch<React.SetStateAction<string>>;
  // Filter functions
  clearAllFilters: () => void;
  addAmenitiesList: (value: string) => void;
  addPropertiesList: (value: string) => void;
  handleRoomChange: (field: keyof FilterRooms, delta: number) => void;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [bookingQuery, setBookingQuery] = useState<BookingQuery | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [modalFilter, setModalFilter] = useState<boolean>(false);
  const [resetClicked, setResetClicked] = useState<boolean>(false);
  const [propertyIsActive, setPropertyIsActive] = useState<boolean>(false);
  const [stayBookable, setStayBookable] = useState<boolean>(true);
  // Add all filter states from modal
  const [priceRange, setPriceRange] = useState([501, 83000]);
  const [rooms, setRooms] = useState({ bedrooms: 0, beds: 0, bathrooms: 0 });
  const [showAllAmenities, setShowAllAmenities] = useState(false);
  const [showAllProperties, setShowAllProperties] = useState(false);
  const [addAmenities, setAddAmenities] = useState<string[]>([]);
  const [addPlaceType, setAddPlaceType] = useState("");
  const [addPropertyType, setAddPropertyType] = useState("");
  const [bookingType, setBookingType] = useState("");
  const [petAllowed, setPetAllowed] = useState("");
  const [checkinType, setCheckinType] = useState("");
  const [openPriceModal, setOpenPriceModal] = useState(false);
  const [openStayDates, setOpenStayDates] = useState(false);
  const [activeTab, setActiveTab] = useState("filters");
  const { checkToken } = useCheckToken();
  const queryClient = useQueryClient();

  const [modalCheckDate, setModalCheckDate] = useState<{
    from: Date | undefined;
    to: Date | undefined;
  }>({
    from: undefined,
    to: undefined,
  });
  const [perNightPrice, setPerNightPrice] = useState<string>("");
  const [modalMobilePrice, setModalMobilePrice] = useState<number>(
    Number(perNightPrice),
  );
  const pathname = usePathname();
  const router = useRouter();
  const [returnUrl, setReturnUrl] = useState<string>("");
  // Route bookkeeping only — no network. The token check used to be awaited
  // here on every pathname change, which put a POST on the critical path of
  // every navigation; it now runs on load / focus with a TTL (see below).
  useEffect(() => {
    if (pathname == "/") {
      clearAllFilters();
    }
    if (pathname !== "/login" && pathname !== "/login-options") {
      if (pathname == "/filter") {
        // Read the query from the URL here rather than via useSearchParams():
        // that hook in a root-layout provider forces every route to bail out
        // of static prerendering. Same "path?query" shape as before, and this
        // effect only ever ran on pathname changes, so timing is unchanged.
        const query = window.location.search.slice(1);
        setReturnUrl(encodeURIComponent(`${pathname}?${query}`));
      } else {
        setReturnUrl(encodeURIComponent(pathname));
      }
    }
  }, [pathname]);

  // Verify the stored token once per page load and again whenever the tab
  // regains focus/visibility, at most once per TOKEN_VERIFY_TTL_MS for the
  // same token. The API still rejects a bad token on every request; this only
  // controls how fast the client notices a banned/expired session.
  useEffect(() => {
    const maybeCheckToken = () => {
      const token = readStoredToken();
      if (!token || isRecentlyVerified(token)) return;
      runVerificationOnce("check-token", async () => {
        const result = await checkToken();
        // checkToken returns null/undefined when the server rejected the
        // token (it has already torn the session down) or on network error.
        if (result) markVerified(token);
      }).catch(() => {});
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") maybeCheckToken();
    };
    maybeCheckToken();
    window.addEventListener("focus", maybeCheckToken);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", maybeCheckToken);
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep in-memory user state in step with a session torn down elsewhere
  // (token expiry, ban, ProtectedRoute failure).
  useEffect(() => {
    const onCleared = () => setUser(null);
    window.addEventListener(SESSION_CLEARED_EVENT, onCleared);
    return () => window.removeEventListener(SESSION_CLEARED_EVENT, onCleared);
  }, []);

  // Layout-timed so the signed-in chrome is committed before the first paint
  // after hydration — with a plain effect the neutral placeholder painted for
  // a frame, then the real items.
  useIsomorphicLayoutEffect(() => {
    // Check for existing user in localStorage on initial load. Tolerant
    // reads: a corrupt value here used to throw inside the root provider and
    // take every route down.
    const storedUser = readJSON<User | null>(
      localStorage,
      "user",
      null,
      (v): v is User => isPlainObject(v) && typeof v.email === "string",
    );
    if (storedUser) {
      setUser(storedUser);
    }
    setAuthReady(true);

    // Load saved filters from sessionStorage if needed
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const filters = readJSON<Record<string, any> | null>(
      sessionStorage,
      "filterState",
      null,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (v): v is Record<string, any> => isPlainObject(v),
    );
    if (filters) {
      // Set all filter states from saved data
      setPriceRange(filters.priceRange || [501, 83000]);
      setRooms(filters.rooms || { bedrooms: 0, beds: 0, bathrooms: 0 });
      setAddAmenities(filters.addAmenities || []);
      setAddPropertyType(filters.addPropertyType || "");
      setAddPlaceType(filters.addPlaceType || "");
      setBookingType(filters.bookingType || "");
      setPetAllowed(filters.petAllowed || "");
      setCheckinType(filters.checkinType || "");
    }
  }, []);

  const login = (userData: User) => {
    // Drop anything cached for a previous account before the new one renders
    // (signing in as someone else without a reload must never reuse cache).
    queryClient.clear();
    setUser(userData);
    localStorage.setItem("user", JSON.stringify(userData));
  };

  const logout = () => {
    setUser(null);
    // The chat socket carries this user's identity and room subscriptions;
    // tear it down with the session so a signed-out tab stops receiving the
    // account's messages and unread pushes.
    socketManager.disconnect();
    // Shared teardown (auth keys, query cache, verification memo), then the
    // full wipe a manual logout has always done.
    clearSession(queryClient);
    localStorage.clear();
    sessionStorage.clear();

    if (
      pathname.startsWith("/host/") ||
      pathname.startsWith("/book/") ||
      pathname.startsWith("/booking-summary/") ||
      pathname.startsWith("/filter/") ||
      pathname.startsWith("/register/")
      // pathname.startsWith("/login/")
    ) {
      router.push("/");
    } else {
      const decodedReturnUrl = decodeURIComponent(returnUrl);
      router.push(decodedReturnUrl);
    }
    // localStorage.removeItem("user");
    // localStorage.removeItem("filterState"); // Clear filters on logout
  };

  // Convenience functions for modal
  const openModal = () => setModalFilter(true);
  const closeModal = () => setModalFilter(false);
  const toggleModal = () => setModalFilter((prev) => !prev);

  // Filter functions
  const clearAllFilters = () => {
    setPriceRange([501, 83000]);
    setRooms({ bedrooms: 0, beds: 0, bathrooms: 0 });
    setShowAllAmenities(false);
    setShowAllProperties(false);
    setAddAmenities([]);
    setBookingType("");
    setPetAllowed("");
    setCheckinType("");
    setAddPropertyType("");
    setAddPlaceType("");
    sessionStorage.removeItem("filterState");
  };

  const addAmenitiesList = (value: string) => {
    if (!addAmenities.includes(value)) {
      setAddAmenities([...addAmenities, value]);
    } else {
      const data = addAmenities.filter((item) => item !== value);
      setAddAmenities(data);
    }
  };

  const addPropertiesList = (value: string) => {
    if (addPropertyType == "") {
      setAddPropertyType(value);
    } else {
      // const data = addPropertyType.filter((item) => item !== value);
      // setAddPropertyType(data);
    }

    // if (!addPropertyType.includes(value)) {
    //   setAddPropertyType([...addPropertyType, value]);
    // } else {
    //   const data = addPropertyType.filter((item) => item !== value);
    //   setAddPropertyType(data);
    // }
  };

  const handleRoomChange = (field: keyof FilterRooms, delta: number) => {
    setRooms((prev) => ({
      ...prev,
      [field]: Math.max(0, prev[field] + delta),
    }));
  };

  // Save filters to localStorage when they change
  useEffect(() => {
    const filterState = {
      priceRange,
      rooms,
      addAmenities,
      addPropertyType,
      addPlaceType,
      bookingType,
      petAllowed,
      checkinType,
    };
    sessionStorage.setItem("filterState", JSON.stringify(filterState));
  }, [
    priceRange,
    rooms,
    addAmenities,
    addPropertyType,
    addPlaceType,
    bookingType,
    petAllowed,
    checkinType,
  ]);

  const value: AuthContextType = {
    user,
    authReady,
    login,
    logout,
    modalFilter,
    setModalFilter,
    openModal,
    closeModal,
    toggleModal,
    priceRange,
    setPriceRange,
    rooms,
    setRooms,
    showAllAmenities,
    setShowAllAmenities,
    showAllProperties,
    setShowAllProperties,
    addAmenities,
    setAddAmenities,
    addPlaceType,
    setAddPlaceType,
    addPropertyType,
    setAddPropertyType,
    bookingType,
    setBookingType,
    petAllowed,
    setPetAllowed,
    checkinType,
    setCheckinType,
    clearAllFilters,
    addAmenitiesList,
    addPropertiesList,
    handleRoomChange,
    activeTab,
    setActiveTab,
    openPriceModal,
    setOpenPriceModal,
    openStayDates,
    setOpenStayDates,
    resetClicked,
    setResetClicked,

    modalCheckDate,
    setModalCheckDate,
    modalMobilePrice,
    setModalMobilePrice,

    perNightPrice,
    setPerNightPrice,

    bookingQuery,
    setBookingQuery,
    returnUrl,
    setReturnUrl,
    propertyIsActive,
    setPropertyIsActive,
    stayBookable,
    setStayBookable,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
// return (
//   <AuthContext.Provider
//     value={{
//       user,
//       login,
//       logout,
//       modalFilter,
//       setModalFilter,
//       openModal,
//       closeModal,
//       toggleModal,
//       // Filter states
//       priceRange,
//       setPriceRange,
//       rooms,
//       setRooms,
//       showAllAmenities,
//       setShowAllAmenities,
//       showAllProperties,
//       setShowAllProperties,
//       addAmenities,
//       setAddAmenities,
//       addPlaceType,
//       setAddPlaceType,
//       addPropertyType,
//       setAddPropertyType,
//       bookingType,
//       setBookingType,
//       petAllowed,
//       setPetAllowed,
//       checkinType,
//       setCheckinType,
//       // Filter functions
//       clearAllFilters,
//       addAmenitiesList,
//       addPropertiesList,
//       handleRoomChange,
//     }}
//   >
//     {children}
//   </AuthContext.Provider>
// );

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
