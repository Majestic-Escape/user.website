import Link from "next/link";
import { ChevronRight } from "lucide-react";

// The account pages' breadcrumb leads back to the Profile page (the guest tab that lists them), as
// Airbnb's account pages lead back to their Profile / Account hub.
export default function AccountHeader({ title = "Personal information" }: { title?: string }) {
  return (
    <nav aria-label="Breadcrumb" className="border-b px-4 py-1.5">
      <ol className="flex items-center gap-1 text-sm">
        <li>
          <Link
            href="/profile"
            className="inline-flex min-h-[44px] items-center rounded-md px-1 text-stone transition-colors [@media(hover:hover)]:hover:text-absoluteDark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen"
          >
            Profile
          </Link>
        </li>
        <li aria-hidden="true" className="text-gray-400">
          <ChevronRight className="h-4 w-4" />
        </li>
        <li>
          <span aria-current="page" className="px-1 font-medium text-absoluteDark">
            {title}
          </span>
        </li>
      </ol>
    </nav>
  );
}
