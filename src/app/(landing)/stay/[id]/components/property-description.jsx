import { Key, User, Users, UsersRound, UserRound } from "lucide-react";
import Link from "next/link";
import { formatTime12h } from "@/lib/format";

export default function PropertyDescription({ description, property }) {
  function prettify(str) {
    return str.replace(/(-|^)([^-]?)/g, function (_, prep, letter) {
      return (prep && " ") + letter.toUpperCase();
    });
  }
  const allAmenities = [
    {
      id: "self-check-in",
      title: "Self Check In",
      icon: Key,
      category: "standout",
      selected: false,
    },
    {
      id: "me",
      title: "Me",
      icon: User,
      category: "standout",
      selected: false,
    },
    {
      id: "family",
      title: "Family",
      icon: Users,
      category: "standout",
      selected: false,
    },
    {
      id: "guests",
      title: "Guests",
      icon: UsersRound,
      category: "standout",
      selected: false,
    },
    {
      id: "flatmates",
      title: "Flat Mates",
      icon: UserRound,
      category: "standout",
      selected: false,
    },
  ];

  // Filter the amenities using the dynamic prop (matching by id)
  const matchedAmenities = allAmenities.filter((amenity) =>
    property?.occupancy?.includes(amenity.id)
  );
  return (
    <>
      {/* no description: no empty block (it drew a second divider) */}
      {typeof description === "string" && description.trim() ? (
      <div className="border-b pb-6 mb-6">
        <p className="text-gray-800 mb-4">{description}</p>

        <button className="hidden  items-center font-medium">
          Show more
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="ml-1"
          >
            <polyline points="9 18 15 12 9 6"></polyline>
          </svg>
        </button>
      </div>
      ) : null}

      {matchedAmenities.length > 0 && (
      <div className="border-b pb-6 mb-6">
        <h2 className="text-xl font-medium mb-6">Who else might be there</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {matchedAmenities.map((amenity, index) => (
            <div key={index} className="flex items-center gap-4">
              <amenity.icon className="h-6 w-6 text-gray-600" />
              <span>{amenity.title}</span>
            </div>
          ))}
        </div>

        <button className="hidden  items-center font-medium">
          Show more
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="ml-1"
          >
            <polyline points="9 18 15 12 9 6"></polyline>
          </svg>
        </button>
      </div>
      )}
      {/* stacked on phones (Airbnb's policy rows); side by side they were cramped even at 390px */}
      <div className="grid grid-cols-1 gap-x-4 md:grid-cols-2">
        <div className="border-b pb-6 mb-6">
          <h2 className="text-xl font-medium mb-6">Cancellation policy</h2>
          <div className="text-gray-800 mb-4">
            {Object.entries(property?.cancellationType ?? {}).map(([key, value]) =>
              value == true ? (
                <div key={key} className="">
                  {" "}
                  This stay has a {key} cancellation policy.
                </div>
              ) : null
            )}
          </div>
          <Link href={"/cancellation-policy"} className="underline">
            Learn more
          </Link>

          <button className="hidden  items-center font-medium">
            Show more
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="ml-1"
            >
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
          </button>
        </div>
        <div className="border-b pb-6 mb-6">
          <h2 className="text-xl font-medium mb-6">Things to know</h2>
          {/* hours are stored "0".."23"; the old text said "12 a.m." for noon and ended "a.m.." */}
          <div className="text-gray-800 mb-4 space-y-1">
            {formatTime12h(property?.checkinTime, "") ? <p>Check-in after {formatTime12h(property?.checkinTime)}</p> : null}
            {formatTime12h(property?.checkoutTime, "") ? <p>Checkout before {formatTime12h(property?.checkoutTime)}</p> : null}
            {!formatTime12h(property?.checkinTime, "") && !formatTime12h(property?.checkoutTime, "") ? (
              <p>Check-in and checkout times are to be confirmed.</p>
            ) : null}
          </div>
          {/* <Link href={"/cancellation-policy"} className="underline">
            Learn more
          </Link> */}

          <button className="hidden  items-center font-medium">
            Show more
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="ml-1"
            >
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
          </button>
        </div>
      </div>
    </>
  );
}
