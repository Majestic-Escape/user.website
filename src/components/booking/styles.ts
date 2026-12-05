// Booking flow button styles, in a module of their own so pages can use them
// without loading the sheet components (Radix Dialog) up front.

// Money action (Reserve / Pay): the brand pill.
export const reservePillCls =
  "inline-flex h-12 w-full items-center justify-center rounded-full bg-primaryGreen px-6 font-bricolage text-base font-semibold text-white shadow-sm transition-[background-color,transform,box-shadow] duration-150 [@media(hover:hover)]:hover:bg-brightGreen [@media(hover:hover)]:hover:shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-absoluteDark focus-visible:ring-offset-2 motion-reduce:active:scale-100";

// Commit (Save on the dates and guests sheets): brand green, like Reserve.
export const saveButtonCls =
  "inline-flex h-12 items-center justify-center rounded-xl bg-primaryGreen px-6 text-base font-semibold text-white transition-[background-color,transform,opacity] duration-150 [@media(hover:hover)]:hover:bg-brightGreen active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-30 disabled:active:scale-100 motion-reduce:active:scale-100";

export const textButtonCls =
  "inline-flex min-h-[40px] items-center rounded-lg px-2 text-sm font-semibold text-absoluteDark underline underline-offset-2 transition-colors [@media(hover:hover)]:hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen disabled:cursor-not-allowed disabled:text-gray-300 disabled:no-underline disabled:hover:bg-transparent";

export const closeButtonCls =
  "flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full text-absoluteDark transition-[background-color,transform] duration-150 [@media(hover:hover)]:hover:bg-gray-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen motion-reduce:active:scale-100";

// "Change" chips on the summary rows.
export const chipCls =
  "inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-lg bg-gray-100 px-4 text-[13px] font-semibold text-absoluteDark transition-[background-color,transform] duration-150 [@media(hover:hover)]:hover:bg-gray-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen motion-reduce:active:scale-100";
