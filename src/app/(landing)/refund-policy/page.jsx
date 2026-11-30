export default function RefundPolicy() {
  return (
    <div className="min-h-screen font-poppins pt-8 ">
      <header className="bg-offWhite pt-8 md:pt-16 md:pt-0 shadow-sm">
        <div className="max-w-7xl mx-auto py-4 px-4 sm:px-6 lg:px-8">
          <h1 className="text-3xl font-semibold font-bricolage text-absoluteDark">
            Refund Policy
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-stone">
            Last updated: 30 November 2026
          </p>
        </div>
      </header>
      <main>
        <div className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
          <div className="px-4 py-6 sm:px-0">
            <div className="bg-white shadow overflow-hidden sm:rounded-lg">
              <div className="px-4 py-5 sm:px-6">
                <h2 className="text-lg leading-6 font-semibold text-primary">
                  Our Refund Policy
                </h2>
              </div>
              <div className="border-t border-gray-200 px-4 py-5 sm:p-0">
                <dl className="sm:divide-y sm:divide-gray-200">
                  <div className="py-4 sm:py-5 sm:grid sm:grid-cols-3 sm:gap-4 sm:px-6">
                    <dt className="text-sm font-medium text-gray-500">
                      Eligibility for Refunds
                    </dt>
                    <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                      Whether a cancellation is refunded depends on the stay&apos;s
                      cancellation policy, shown on every listing and at checkout.
                      Flexible: a full refund if you cancel at least 24 hours before
                      check-in. Moderate: a full refund if you cancel at least 7 days
                      before check-in. Strict: no refund. Check-in means the stay&apos;s
                      check-in time on the check-in date, India time. If the host
                      declines your request, doesn&apos;t reply within 24 hours or
                      cancels your stay, you always get a full refund, and so do you
                      if you withdraw a request before the host accepts it.
                    </dd>
                  </div>
                  <div className="py-4 sm:py-5 sm:grid sm:grid-cols-3 sm:gap-4 sm:px-6">
                    <dt className="text-sm font-medium text-gray-500">
                      Refund Amount
                    </dt>
                    <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                      An eligible refund is the full amount you paid. There is no
                      processing fee.
                    </dd>
                  </div>
                  <div className="py-4 sm:py-5 sm:grid sm:grid-cols-3 sm:gap-4 sm:px-6">
                    <dt className="text-sm font-medium text-gray-500">
                      Refund Process
                    </dt>
                    <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                      Refunds go back to your original payment method through our
                      payment partner, Razorpay. Most banks show them within minutes;
                      some take up to 5 to 7 working days. If a refund can&apos;t be
                      sent straight away, we retry automatically and keep you updated
                      by email.
                    </dd>
                  </div>
                  <div className="py-4 sm:py-5 sm:grid sm:grid-cols-3 sm:gap-4 sm:px-6">
                    <dt className="text-sm font-medium text-gray-500">
                      Non-Refundable Bookings
                    </dt>
                    <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                      Stays with a Strict cancellation policy are non-refundable.
                      The policy is shown on the listing and at checkout before you
                      pay.
                    </dd>
                  </div>
                  <div className="py-4 sm:py-5 sm:grid sm:grid-cols-3 sm:gap-4 sm:px-6">
                    <dt className="text-sm font-medium text-gray-500">
                      Extenuating Circumstances
                    </dt>
                    <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                      In cases of severe illness, natural disasters, or other
                      extenuating circumstances, we may consider refund requests
                      on a case-by-case basis. Please contact our support team
                      with any relevant documentation to support your request.
                    </dd>
                  </div>
                  <div className="py-4 sm:py-5 sm:grid sm:grid-cols-3 sm:gap-4 sm:px-6">
                    <dt className="text-sm font-medium text-gray-500">
                      Modifications to Bookings
                    </dt>
                    <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                      To change a booking, contact us before check-in. Our team can
                      move it to other free dates when the price stays the same. A
                      change that would change the price needs a cancellation and a
                      new booking; any refund then follows the stay&apos;s cancellation
                      policy.
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
            <div className="mt-8 bg-white shadow overflow-hidden sm:rounded-lg">
              <div className="px-4 py-5 sm:px-6">
                <h3 className="text-lg leading-6 font-semibold text-primary">
                  Contact Us
                </h3>
                <p className="mt-1 max-w-2xl text-sm text-gray-500">
                  If you have any questions about our Refund Policy, please
                  contact us.
                </p>
              </div>
              <div className="border-t border-gray-200 px-4 py-5 sm:p-0">
                <dl className="sm:divide-y sm:divide-gray-200">
                  <div className="py-4 sm:py-5 sm:grid sm:grid-cols-3 sm:gap-4 sm:px-6">
                    <dt className="text-sm font-medium text-gray-500">Email</dt>
                    <dd className="mt-1 text-sm text-primary sm:mt-0 sm:col-span-2">
                      <a
                        className="underline"
                        href="mailto:info@majesticescape.in"
                      >
                        info@majesticescape.in
                      </a>
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
