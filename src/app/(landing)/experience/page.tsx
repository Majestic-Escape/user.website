import { requireSection } from "@/lib/server/site-sections";
import ExperiencePage from "./experience-page";

// The single experience page belongs to the Experiences section: a real 404
// while the admin has it switched off (admin Settings). Checked in the page,
// not a layout (see ../experiences/page.jsx).
export default async function Page() {
  await requireSection("experiences");
  return <ExperiencePage />;
}
