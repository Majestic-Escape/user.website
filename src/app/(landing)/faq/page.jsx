"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

import Heading from "@/components/ui/heading";
import SubHeading from "@/components/ui/sub-heading";
import Link from "next/link";

export default function Component() {
  const [activeCategory, setActiveCategory] = useState("all");

  const categories = [
    { id: "all", label: "All" },
    { id: "onboarding", label: "Onboarding" },
    { id: "kyc", label: "KYC" },
    { id: "listing", label: "Listing" },
    { id: "payments", label: "Payments" },
    // { id: "cover", label: "Cover" },
    { id: "security", label: "Security" },
    { id: "support", label: "Support" },
    { id: "booking", label: "Booking" }, // Added for users
    { id: "reviews", label: "Reviews" }, // Added for users
    { id: "cancellation", label: "Cancellation" }, // Added for users
  ];

  const faqs = [
    {
      question: "How do I create and verify my account?",
      answer:
        "Creating an account is simple: sign up with your email and complete your profile with a photo. This helps build trust in our community.",
      categories: ["onboarding", "kyc"],
    },
    {
      question: "How do I search for properties on Majestic Escape?",
      answer: (
        <ol className="ml-4 list-decimal space-y-2">
          <li>Enter your desired location</li>
          <li>Select your check-in and check-out dates</li>
          <li>Specify number of guests</li>
          <li>
            Furthurmore, you may use available filters to narrow down your
            search by price range, amenities, or property type.
          </li>
        </ol>
      ),
      categories: ["listing", "booking"],
    },
    {
      question: "What payment methods are accepted?",
      answer:
        "We accept all major credit/debit cards, UPI, net banking, and popular digital wallets. All payments are processed securely through our platform to protect both guests and hosts.",
      categories: ["payments"],
    },
    // {
    //   question: "What does the Majestic Cover protect?",
    //   answer:
    //     "Majestic Cover provides protection for both guests and properties. It includes compensation for verified damages, 24/7 safety support, and booking protection in case of last-minute cancellations or significant listing inaccuracies.",
    //   categories: ["cover", "security"],
    // },
    {
      question: "What is your cancellation policy?",
      answer:
        "Cancellation policies vary by property and are clearly displayed on each listing. Generally, we offer three types: Flexible (full refund 24hrs before check-in), Moderate (full refund 7 days before check-in), and Strict (no cancellation or refund). Check the specific policy before booking.",
      categories: ["booking", "cancellation"],
    },
    // {
    //   question: "How do I contact my host?",
    //   answer:
    //     "Once your booking is confirmed, you can call or message using contact details provided in the confirmation email . We recommend discussing check-in details, directions, and any special requirements before arrival.",
    //   categories: ["support", "booking"],
    // }, //message your host directly through our platform's messaging system
    {
      question: "Is my payment and personal information secure?",
      answer:
        "Yes, all payments are processed through secure, payment providers. Your payment information is never shared with hosts, and personal details are only shared after booking confirmation.",
      categories: ["security", "payments"],
    }, //Yes, we use bank-grade encryption to protect your data. Your payment information is never shared with hosts, and personal details are only shared after booking confirmation. We also offer secure authentication and regular security updates.
    {
      question: "What should I do in case of an issue during my stay?",
      answer: (
        <>
          If you encounter any issues during your stay, either contact your host
          directly or in case the host is unresponsive or the issue remains
          unresolved, contact our 24/7 customer support at{" "}
          <Link
            href="mailto:info@majesticescape.in"
            target="_blank"
            className="text-primaryGreen hover:text-brightGreen underline transition-colors"
          >
            info@majesticescape.in
          </Link>{" "}
          or call us at{" "}
          <Link
            href="tel:+917219666822"
            target="_blank"
            className="text-primaryGreen hover:text-brightGreen underline transition-colors"
          >
            +91-7219666822
          </Link>
          .
        </>
      ),
      categories: ["support", "security"],
    }, //our platform  3) For emergencies, use the SOS button in the app to reach our emergency team.
    {
      question: "How does the review system work?",
      answer:
        "You can leave a review within 14 days after check-out. Once the deadline arrives, the review link will be permanently disabled. We use star based rating system where you can rate your stay and also describe your overall experience during the course of stay. ",
      categories: ["reviews"], //"You can leave a review within 14 days after check-out. Ratings cover cleanliness, communication, check-in, accuracy, location, and value. Reviews are published only after both guest and host have submitted their reviews or after the 14-day period ends.",
    },
  ];

  const filteredFaqs =
    activeCategory === "all"
      ? faqs
      : faqs.filter((faq) => faq.categories.includes(activeCategory));

  return (
    <section
      id="faqs"
      className="font-poppins min-h-screen py-16 md:py-32 bg-[#FAFAFA]"
    >
      <div className="container max-w-7xl mx-auto px-4">
        <div className="grid gap-10 lg:grid-cols-[1fr,1fr]">
          <div className="space-y-6 pt-8 md:pt-0">
            <Heading text={"Frequently Asked Questions"} />
            <SubHeading
              text={
                "Detailed information about our properties, services, and everything you need to know for a perfect stay"
              }
            />
            <div className="flex flex-wrap gap-2">
              {categories.map((category) => (
                <Button
                  key={category.id}
                  variant={
                    category.id === activeCategory ? "default" : "secondary"
                  }
                  className={`rounded-full px-4 py-2 text-sm border ${
                    category.id === activeCategory
                      ? "bg-primaryGreen text-white border-primaryGreen"
                      : "bg-white text-[#6B7280] border-[#E5E7EB] hover:bg-[#F3F4F6]"
                  }`}
                  onClick={() => setActiveCategory(category.id)}
                >
                  {category.label}
                </Button>
              ))}
            </div>
          </div>
          <div className="space-y-4">
            <Accordion type="single" collapsible className="w-full">
              {filteredFaqs.map((faq, index) => (
                <AccordionItem
                  key={index}
                  value={`item-${index}`}
                  className=" bg-white border border-[#E5E7EB] rounded-lg mb-4 overflow-hidden"
                >
                  <AccordionTrigger className="text-base font-normal text-[#111827] hover:no-underline px-6 py-4">
                    {faq.question}
                  </AccordionTrigger>
                  <AccordionContent className="text-base text-[#6B7280] px-6 pb-4">
                    {faq.answer}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
            {filteredFaqs.length === 0 && (
              <p className="text-center text-[#6B7280]">
                No FAQs found for this category.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
