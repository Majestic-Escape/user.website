"use client";

import { counterpartName } from "@/lib/displayName";
import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { parseFiniteNumber } from "@/lib/format";
import { placeLine, stayFactsLine } from "@/lib/stay-facts";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import BookingWidget from "./booking-widget";
import PropertyHighlights from "./property-highlights";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";
import PropertyDescription from "./property-description";
import PropertyAmenities from "./property-amenities";
import PropertySleepingArrangements from "./property-sleeping-arrangements";
import { toast } from "sonner";

// bookable=false (a host / admin previewing a listing that is not public):
// the listing renders without the booking widget.
export default function PropertyListing({
  propertyDetails,
  isLoading,
  unavailableDates,
  loading,
  bookable = true,
}) {
  if (process.env.NEXT_PUBLIC_ENV === "dev") {
    console.log("propertyDetails data", propertyDetails);
  }
  if (process.env.NEXT_PUBLIC_ENV === "dev") {
    console.log("isLoading ", isLoading);
  }
  // The guest's dates: empty until they pick both ends (no implied "tonight").
  const [date, setDate] = useState({ from: undefined, to: undefined });
  const [guests, setGuests] = useState({
    adults: Math.min(Number(propertyDetails?.guests) || 1, 2),
    children: 0,
    infants: 0,
    pets: 0,
  });

  const [showAmenitiesDialog, setShowAmenitiesDialog] = useState(false);
  const handleDateSelect = (range) => {
    setDate(range ?? { from: undefined, to: undefined });
  };
  const { setModalCheckDate, setPerNightPrice, setBookingQuery } = useAuth();

  // Sync the shared booking context from an effect — doing it during render
  // updates AuthProvider while this component renders (React warning, and a
  // re-render loop risk).
  useEffect(() => {
    setModalCheckDate(date);
    setPerNightPrice(propertyDetails?.basePrice);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, propertyDetails?.basePrice]);
  // Leaving the stay page: the phone bar must not show this stay's price,
  // dates or reserve link on the next one before it sets its own.
  useEffect(
    () => () => {
      setModalCheckDate({ from: undefined, to: undefined });
      setBookingQuery(null);
      setPerNightPrice("");
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const handleGuestChange = (type, value) => {
    setGuests((prev) => ({
      ...prev,
      [type]: Math.max(type === "adults" ? 1 : 0, value),
    }));
  };

  const obj = propertyDetails?.bookingType ?? {};
  const manual = Object.keys(obj).filter((key) => obj[key]);
  const facts = stayFactsLine(propertyDetails);
  const reviewCount = parseFiniteNumber(propertyDetails?.reviewCount) ?? 0;
  const rating = parseFiniteNumber(propertyDetails?.averageRating);
  const hostName = counterpartName(propertyDetails?.host, "your host");
  const hostInitial = (counterpartName(propertyDetails?.host, "")[0] || "H").toUpperCase();
  const hostPhoto = propertyDetails?.host?.profilePicture;
  return (
    <div className="max-w-7xl  mx-auto relative">
      {/* phones: straight under the title (three stacked margins made a 45 px gap; Airbnb 14 px) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:mt-6 px-4 md:px-0">
        <div className="md:col-span-2">
          <div className="border-b pb-6 mb-6">
            {/* Airbnb's order: what and where, the counts, the rating (centred on phones) */}
            <div className="text-center md:mt-6 md:text-left">
              {/* phones: Airbnb's two quiet grey lines (14 px); desktop keeps the heading */}
              <h2 className="text-[14px] leading-[18px] text-stone md:text-xl md:font-semibold md:text-absoluteDark">
                {placeLine(propertyDetails)}
              </h2>
              {facts ? <p className="text-[14px] leading-[18px] text-stone md:mt-1 md:text-base">{facts}</p> : null}
              {reviewCount > 0 && rating !== null ? (
                <a
                  href="#reviews"
                  // scroll without a #fragment history entry: that entry has no state, so
                  // Back lost its in-app depth (lib/nav/back) and Next ignores its popstate
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById("reviews")?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                  className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold underline underline-offset-2 md:min-h-0"
                >
                  <Star className="h-4 w-4 fill-current" aria-hidden="true" />
                  {rating.toFixed(1)} · {reviewCount} {reviewCount === 1 ? "review" : "reviews"}
                </a>
              ) : null}
            </div>
            <div className="mt-5 flex items-center gap-4 border-t pt-5 md:mt-6 md:border-t-0 md:pt-0">
              <Avatar className="h-10 w-10 md:h-12 md:w-12">
                {hostPhoto ? <AvatarImage src={hostPhoto} alt="" className="object-cover" /> : null}
                <AvatarFallback className="bg-primaryGreen font-semibold text-white">
                  {hostInitial}
                </AvatarFallback>
              </Avatar>
              <div>
                <h2 className="text-base md:text-lg font-medium text-stone">
                  Hosted by{" "}
                  <span className="text-absoluteDark font-semibold">
                    {hostName}
                  </span>
                </h2>
                {/* <p className="text-gray-600">2 years hosting</p> */}
              </div>
            </div>
          </div>
          {/* <PropertyHighlights /> */}
          <PropertyDescription
            description={propertyDetails?.description}
            property={propertyDetails}
          />
          <PropertyAmenities
            manual={manual}
            amenities={propertyDetails?.amenities}
            showAmenitiesDialog={showAmenitiesDialog}
            setShowAmenitiesDialog={setShowAmenitiesDialog}
            safety={propertyDetails?.safetyFeatures}
            rules={propertyDetails?.selectedRules}
            custom={propertyDetails?.customRules}
          />

          {/* <PropertySleepingArrangements  
          bedRoom = {propertyDetails?.bedRooms}
          beds = {propertyDetails?.beds}
          /> */}
        </div>

        {bookable ? (
        <div data-chrome-bar="bottom-sm" className="fixed bottom-0 z-[10] w-[92vw] right-4 md:right-0 md:w-auto  md:sticky md:top-48 md:self-start">
          <BookingWidget
            propertyId={propertyDetails?._id}
            propertyImages={propertyDetails?.photos}
            pricePerNight={propertyDetails?.basePrice}
            checkinTime={propertyDetails?.checkinTime}
            checkoutTime={propertyDetails?.checkoutTime}
            date={date}
            guests={guests}
            onDateSelect={handleDateSelect}
            onGuestChange={handleGuestChange}
            unavailableDates={unavailableDates}
            allowedGuests={propertyDetails?.guests}
            loading={loading}
          />
        </div>
        ) : null}
      </div>
    </div>
  );
}
