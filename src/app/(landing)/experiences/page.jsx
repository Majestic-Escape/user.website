import { requireSection } from "@/lib/server/site-sections";
import ExperiencesPage from "./experiences-page";

// /experiences exists only while the admin has the Experiences section
// switched on (admin Settings); otherwise it is a real 404. The check is in
// the page itself, not a layout: Next renders a layout and its page in
// parallel, so a layout's notFound() still prerendered the page's content
// into the payload (and as a 200).
export default async function Page() {
  await requireSection("experiences");
  return <ExperiencesPage />;
}
