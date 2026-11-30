import AccountLayout from "@/components/account-layout";
import PrivacySettings from "@/components/privacy-settings";
import { MessagingRouteGuard } from "@/components/messaging-route-guard";
import { fetchMessagingEnabled } from "@/lib/messaging-config";

export const metadata = {
  title: "Privacy | Majestic Escape",
  robots: { index: false, follow: false },
};

// The switch lives in the chat service: while messaging is switched off (or
// the service is paused) it can be neither read nor saved, so the same notice
// as /messages takes its place (Profile hides the row then too: .msg-only).
export default async function PrivacyPage() {
  const enabled = (await fetchMessagingEnabled({ revalidate: 10 })) !== false;
  return (
    <AccountLayout title="Privacy">
      <MessagingRouteGuard serverEnabled={enabled} home="/profile" homeLabel="Back to profile">
        <PrivacySettings />
      </MessagingRouteGuard>
    </AccountLayout>
  );
}
