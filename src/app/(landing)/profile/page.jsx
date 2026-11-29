import ProfileHub from "@/components/nav/profile-hub";

export const metadata = { title: "Profile | Majestic Escape", robots: { index: false } };

// The guest Profile tab (Airbnb-style hub; see components/nav/profile-hub).
export default function ProfilePage() {
  return <ProfileHub />;
}
