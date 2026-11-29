/* eslint-disable @next/next/no-img-element */
// Partner logos are pre-generated static WebP files served as-is (Batch P).
import React from "react";
import Image from "next/image";
import Link from "next/link";

import { getCurrentYear } from "@/lib/date-utils";

const footerData = {
  company: {
    title: "Navigation",
    links: [
      { label: "Home", href: "/" },
      { label: "About", href: "/about" },
      { label: "Partners", href: "/partners" },
      { label: "Blogs", href: "/blogs" },
      { label: "Book a Home Stay", href: "/stays" },
      // { label: "Book an Experience", href: "/experiences" },
    ],
  },
  host: {
    title: "For Host",
    links: [
      { label: "Host your property", href: "/hosting" },
      { label: "Benefits", href: "/hosting/#features" },
      { label: "FAQ", href: "/host-faq" },
      // { label: "Rules for Goa", href: "/rules-for-goa" },
    ],
  },
  legal: {
    title: "Legal",
    links: [
      { label: "Privacy Policy", href: "/privacy-policy" },
      { label: "Terms of Service", href: "/terms-of-service" },
      { label: "Cancellation Policy", href: "/cancellation-policy" },
      { label: "Refund Policy", href: "/refund-policy" },
      // { label: "Cookies Policy", href: "/cookies-policy" },
    ],
  },
  support: {
    title: "Support",
    links: [
      { label: "FAQ", href: "/faq" },
      { label: "Help Center", href: "/help-center" },
      // { label: "Complaints", href: "/complaints" },
    ],
  },
};

const FooterColumn = ({ data }) => (
  <div className="flex flex-col">
    <h3 className="text-base font-bricolage font-semibold text-graphite mb-4">
      {data.title}
    </h3>
    {/* phones: 36 px rows (the links were 23 px tall); desktop keeps the tight list */}
    <nav aria-label={data.title} className="flex flex-col items-start md:space-y-2">
      {data.links.map((link, index) => (
        <Link
          key={index}
          href={link.href}
          className="inline-flex min-h-[36px] items-center rounded-md text-sm text-stone md:min-h-0 md:py-0.5 transition-colors [@media(hover:hover)]:hover:text-absoluteDark [@media(hover:hover)]:hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen"
        >
          {link.label}
        </Link>
      ))}
    </nav>
  </div>
);

export default function Footer() {
  const currentYear = getCurrentYear();

  return (
    <div className="flex justify-center w-full border-t border-t-gray-100 bg-offWhite">
      <div className="w-full max-w-[1400px] mx-auto">
        {/* pb-24: the chat launcher floats 24–176px above the bottom edge, so the last row of
            links (social icons) has to end above that band or, at the very end of a page where
            nothing scrolls any further, the launcher would sit on top of them. */}
        <footer className="bg-offWhite px-5 md:px-16 pt-12 pb-24 relative font-poppins text-absolute-dark">
          <div className="mx-auto relative">
            <div className="xl:grid xl:grid-cols-5 xl:gap-8">
              <div className="xl:col-span-1">
                <Link href="/">
                  {/* lazy: an eager <img> is preloaded by React's server
                      renderer — this footer logo competed with every page's
                      top image. 165×84 is the SVG's own 169:86, the size it
                      is drawn at (height: auto), so nothing moves when it
                      loads late. */}
                  <img
                    src="/images/logo-footer.svg"
                    width="165"
                    height="84"
                    loading="lazy"
                    decoding="async"
                    alt="Majestic Escape Logo"
                  />
                </Link>
              </div>
              <div className="mt-16 grid grid-cols-2 gap-8 xl:mt-0 xl:col-span-4 xl:grid-cols-4">
                <FooterColumn data={footerData.company} />
                <FooterColumn data={footerData.host} />
                <FooterColumn data={footerData.legal} />
                <FooterColumn data={footerData.support} />
              </div>
              <div className="absolute top-16 right-4 lg:-top-0.5 lg:right-18"></div>
            </div>
            <hr className="mt-12" />

            <div className="md:hidden desktop:block flex desktop:flex flex-col sm:flex-row justify-between items-center py-8">
              <div className="flex flex-col items-center sm:items-start gap-1">
                <p className="text-sm text-stone">
                  &copy; {currentYear} Majestic Escape. All rights reserved
                </p>
                {/* GeoNames (CC BY 4.0) powers destination search: attribution required */}
                <p className="text-xs text-stone">
                  Place data &copy;{" "}
                  <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer" className="underline hover:text-absoluteDark">GeoNames</a>
                  {" "}(<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="underline hover:text-absoluteDark">CC BY 4.0</a>)
                </p>
              </div>
              <div className="flex mt-6 mb-4 gap-8">
                <div>
                  <div className="">
                    {/*Desktop*/}{" "}
                    <div className="hidden desktop:block desktop:flex items-center  pt-38">
                      {" "}
                      {/* <Link href={"https://evokeexperiences.in/"}> */}
                      <img
                        src="/images/govt/gen/evoke-300.webp"
                        loading="lazy"
                        decoding="async"
                        width={150}
                        height={150}
                        alt="Evoke Experiences"
                        className="lg:pl-1 object-contain"
                      />
                      {/* </Link>
                      <Link href={"https://nidhi.tourism.gov.in/"}> */}
                      <img
                        src="/images/govt/gen/nidhi-300.webp"
                        loading="lazy"
                        decoding="async"
                        width={100}
                        height={100}
                        alt="NIDHI — Ministry of Tourism"
                        className="h-16 w-16 lg:h-24 lg:w-24 lg:pl-1 object-contain"
                      />
                      {/* </Link>{" "}
                      <Link href={"https://goa-tourism.com/"}> */}
                      <img
                        src="/images/govt/gen/goa-tourism-300.webp"
                        loading="lazy"
                        decoding="async"
                        width={100}
                        height={100}
                        alt="Goa Tourism Development Corporation"
                        className="h-16 w-16 lg:h-24 lg:w-24 lg:pl-1 object-contain"
                      />
                      {/* </Link>
                      <Link href={"https://forest.goa.gov.in/"}> */}
                      <img
                        src="/images/govt/gen/goa-forest-dept-300.webp"
                        loading="lazy"
                        decoding="async"
                        width={100}
                        height={100}
                        alt="Goa Forest Development Corporation"
                        className="h-16 w-16 lg:h-24 lg:w-24 lg:pl-1 object-contain"
                      />
                      {/* </Link> */}
                      <img
                        src="/images/govt/gen/rann_utsav-300.webp"
                        loading="lazy"
                        decoding="async"
                        width={150}
                        height={150}
                        alt="Rann Utsav — The Tent City"
                        className="lg:pl-1 lg:pr-1 object-contain"
                      />
                    </div>
                  </div>
                  {/*Mobile*/}
                  <div className="flex md:flex-start desktop:hidden md:items-center pt-38 ">
                    {/* <Link href={"https://forest.goa.gov.in/"}> */}
                    <img
                      src="/images/govt/gen/goa-forest-dept-300.webp"
                      loading="lazy"
                      decoding="async"
                      width={100}
                      height={100}
                      alt="Goa Forest Development Corporation"
                      className="h-16 w-16 lg:h-24 lg:w-24 object-contain"
                    />
                    {/* </Link>{" "}
                    <Link href={"https://goa-tourism.com/"}> */}
                    <img
                      src="/images/govt/gen/goa-tourism-300.webp"
                      loading="lazy"
                      decoding="async"
                      width={100}
                      height={100}
                      alt="Goa Tourism Development Corporation"
                      className="h-16 w-16 lg:h-24 lg:w-24 object-contain"
                    />
                    {/* </Link>
                    <Link href={"https://nidhi.tourism.gov.in/"}> */}
                    <img
                      src="/images/govt/gen/nidhi-300.webp"
                      loading="lazy"
                      decoding="async"
                      width={100}
                      height={100}
                      alt="NIDHI — Ministry of Tourism"
                      className="h-16 w-16 lg:h-24 lg:w-24 object-contain"
                    />
                    {/* </Link>{" "} */}
                  </div>
                  <div className="desktop:hidden flex justify-center">
                    {" "}
                    <img
                      src="/images/govt/gen/rann_utsav-300.webp"
                      loading="lazy"
                      decoding="async"
                      width={100}
                      height={100}
                      alt="Rann Utsav — The Tent City"
                      className="object-contain"
                    />
                    {/* <Link href={"https://evokeexperiences.in/"}> */}
                    <img
                      src="/images/govt/gen/evoke-300.webp"
                      loading="lazy"
                      decoding="async"
                      width={100}
                      height={100}
                      alt="Evoke Experiences"
                      className="object-contain"
                    />
                    {/* </Link>{" "} */}
                  </div>
                  <div className="flex justify-center"> </div>
                </div>
              </div>
              {/*Desktop*/}{" "}
              <div className="md:hidden desktop:block flex desktop:flex space-x-2 mt-4 sm:my-16 mb-16 md:pb-0">
                <Link href="mailto:info@majesticescape.in" target="_blank" rel="noopener noreferrer" aria-label="Email Majestic Escape" className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full transition-colors [@media(hover:hover)]:hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen">
                  <Image
                    src="/icons/mail.png"
                    width={24}
                    height={24}
                    alt=""
                    className="h-7 w-7 hover:scale-105"
                  />
                </Link>

                <Link href="https://www.instagram.com/themajesticescape" target="_blank" rel="noopener noreferrer" aria-label="Majestic Escape on Instagram" className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full transition-colors [@media(hover:hover)]:hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen">
                  <Image
                    src="/icons/instagram.png"
                    width={24}
                    height={24}
                    alt=""
                    className="h-7 w-7 hover:scale-105"
                  />
                </Link>

                <Link href="https://www.facebook.com/profile.php?id=61567800352990" target="_blank" rel="noopener noreferrer" aria-label="Majestic Escape on Facebook" className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full transition-colors [@media(hover:hover)]:hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen">
                  <Image
                    src="/icons/facebook.png"
                    width={24}
                    height={24}
                    alt=""
                    className="h-7 w-7 hover:scale-105"
                  />
                </Link>

                <Link href="https://wa.me/917219666822" target="_blank" rel="noopener noreferrer" aria-label="Chat with Majestic Escape on WhatsApp" className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full transition-colors [@media(hover:hover)]:hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen">
                  <Image
                    src="/icons/whatsapp.png"
                    width={24}
                    height={24}
                    alt=""
                    className="h-7 w-7 hover:scale-105"
                  />
                </Link>
              </div>
            </div>
            <div className="hidden md:block desktop:hidden md:flex md:flex-col md:justify-between md:items-center py-8">
              <div className="flex flex-col items-center sm:items-start gap-1">
                <p className="text-sm text-stone">
                  &copy; {currentYear} Majestic Escape. All rights reserved
                </p>
                {/* GeoNames (CC BY 4.0) powers destination search: attribution required */}
                <p className="text-xs text-stone">
                  Place data &copy;{" "}
                  <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer" className="underline hover:text-absoluteDark">GeoNames</a>
                  {" "}(<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="underline hover:text-absoluteDark">CC BY 4.0</a>)
                </p>
              </div>
              <div className="flex  mb-4 gap-8">
                <div>
                  <div className="">
                    <div className="flex items-center  pt-38">
                      {/* <Link href={"https://goa-tourism.com/"}> */}
                      <img
                        src="/images/govt/gen/goa-tourism-300.webp"
                        loading="lazy"
                        decoding="async"
                        width={100}
                        height={100}
                        alt="Goa Tourism Development Corporation"
                        className="h-16 w-16 lg:h-24 lg:w-24 md:mx-2 object-contain"
                      />
                      {/* </Link>{" "} hover:scale-105*/}
                      {/* <Link href={"https://nidhi.tourism.gov.in/"}> */}
                      <img
                        src="/images/govt/gen/nidhi-300.webp"
                        loading="lazy"
                        decoding="async"
                        width={100}
                        height={100}
                        alt="NIDHI — Ministry of Tourism"
                        className="h-16 w-16 lg:h-24 lg:w-24 md:mx-2 object-contain"
                      />
                      {/* </Link>{" "}
                      <Link href={"https://evokeexperiences.in/"}> */}
                      <img
                        src="/images/govt/gen/evoke-300.webp"
                        loading="lazy"
                        decoding="async"
                        width={150}
                        height={150}
                        alt="Evoke Experiences"
                        className="md:mx-2 object-contain"
                      />
                      {/* </Link>
                      <Link href={"https://forest.goa.gov.in/"}> */}
                      <img
                        src="/images/govt/gen/goa-forest-dept-300.webp"
                        loading="lazy"
                        decoding="async"
                        width={100}
                        height={100}
                        alt="Goa Forest Development Corporation"
                        className="h-16 w-16 lg:h-24 lg:w-24 md:mx-2 hover:scale-105 object-contain"
                      />
                      {/* </Link> */}
                      <img
                        src="/images/govt/gen/rann_utsav-300.webp"
                        loading="lazy"
                        decoding="async"
                        width={150}
                        height={150}
                        alt="Rann Utsav — The Tent City"
                        className="md:mx-2 object-contain"
                      />
                    </div>
                  </div>

                  <div className="flex justify-center"> </div>
                </div>
              </div>
              <div className="flex desktop:flex space-x-2 mt-4 sm:mt-0">
                <Link href="mailto:info@majesticescape.in" target="_blank" rel="noopener noreferrer" aria-label="Email Majestic Escape" className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full transition-colors [@media(hover:hover)]:hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen">
                  <Image
                    src="/icons/mail.png"
                    width={24}
                    height={24}
                    alt=""
                    className="h-7 w-7 hover:scale-105"
                  />
                </Link>

                <Link href="https://www.instagram.com/themajesticescape" target="_blank" rel="noopener noreferrer" aria-label="Majestic Escape on Instagram" className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full transition-colors [@media(hover:hover)]:hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen">
                  <Image
                    src="/icons/instagram.png"
                    width={24}
                    height={24}
                    alt=""
                    className="h-7 w-7 hover:scale-105"
                  />
                </Link>

                <Link href="https://www.facebook.com/profile.php?id=61567800352990" target="_blank" rel="noopener noreferrer" aria-label="Majestic Escape on Facebook" className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full transition-colors [@media(hover:hover)]:hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen">
                  <Image
                    src="/icons/facebook.png"
                    width={24}
                    height={24}
                    alt=""
                    className="h-7 w-7 hover:scale-105"
                  />
                </Link>

                <Link href="https://wa.me/917219666822" target="_blank" rel="noopener noreferrer" aria-label="Chat with Majestic Escape on WhatsApp" className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full transition-colors [@media(hover:hover)]:hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen">
                  <Image
                    src="/icons/whatsapp.png"
                    width={24}
                    height={24}
                    alt=""
                    className="h-7 w-7 hover:scale-105"
                  />
                </Link>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
