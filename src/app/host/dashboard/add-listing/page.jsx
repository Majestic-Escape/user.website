/* eslint-disable @next/next/no-img-element */
/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

import confetti from "canvas-confetti";
import { MembershipPopup } from "./membership-popup";

import { steps } from "./steps/steps";
import { StepIndicator, StepProgressLine } from "./components/step-indicator";
import { toast } from "sonner";
import { redirect, useRouter } from "next/navigation";
import { propertyService } from "@/services/propertyService";
import { useAuth } from "@/contexts/AuthContext";
import Link from "next/link";
import { Loader2 } from "lucide-react";

// Import useQueryClient from TanStack Query
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
import { loginHref } from "@/lib/auth-return";
import { contactInfoErrorFrom, contactInfoErrorFromResponse } from "@/lib/contactInfoError";
const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
const offer = process.env.HOST_COMMISSION_OFFER;
export default function HostOnboarding() {
  const auth = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient(); // Initialize QueryClient
  const [stepError, setStepError] = useState(null);
  const [isNextDisabled, setIsNextDisabled] = useState(true);
  const [id, setId] = useState(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [showMembershipPopup, setShowMembershipPopup] = useState(false);
  // const [show, setShow] = useState(false);

  // const checkKycVerification = async () => {
  //   try {
  //     const userId = JSON.parse(localStorage.getItem("userId"));
  //     const getLocalData = await localStorage.getItem("token");
  //     const data = JSON.parse(getLocalData);

  //     if (data) {
  //       const response = await fetch(`${API_URL}/hosts/single/${userId}`, {
  //         method: "GET",
  //         headers: {
  //           "Content-Type": "application/json",
  //           Authorization: `Bearer ${data}`,
  //         },
  //       });

  //       if (!response.ok) {
  //         return;
  //       }

  //       const result = await response.json();
  //       process.env.ENV === 'dev' && if (process.env.NEXT_PUBLIC_ENV === "dev") {
  //   console.log("numb", result);
  // }
  //       setShow(result.kyc);
  //       return result;
  //     }
  //   } catch (error) {
  //     console.error(error);
  //   }
  // };

  const [formData, setFormData] = useState({
    _id: id,
    propertyType: null,
    placeType: "entire",
    title: "",
    description: "",
    guests: 1,
    bedrooms: 1,
    beds: 1,
    bathrooms: 1,
    address: {
      street: "",
      district: "",
      city: "",
      state: "",
      pincode: "",
      country: "",
      latitude: null,
      longitude: null,
      registrationNumber: "", // default registration number
    },
    validRegistrationNo: false, // new field for registration number validity
    bathroomTypes: {
      private: 0,
      shared: 0,
      dedicated: 0,
    },
    amenities: [],
    photos: [],
    basePrice: null,
    bookingType: {
      manual: true,
      instantBook: false,
      flashBook: false,
    },
    cancellationType: {
      moderate: true,
      flexible: false,
      strict: false,
    },
    host: null,
    status: "incomplete",
    hostEmail: auth?.user && auth?.user?.email,
    selectedRules: [],
    customRules: [],
    checkinTime: "11",
    checkoutTime: "14",
  });

  // useEffect(() => {
  //   checkKycVerification();
  // }, []);

  // Update the validation logic to include the registration number check for the Location step.
  useEffect(() => {
    const checkValidation = async () => {
      const currentStepData = steps[currentStep];

      let isValid = true;

      // If the current step is the Location Form, ensure that the registration number has been validated.
      // (Assuming the Location Form step has a "name" property set to "LocationForm")
      if (
        currentStepData?.name === "LocationForm" &&
        !formData?.validRegistrationNo
      ) {
        isValid = false;
      }

      if (
        currentStepData?.requiresValidation &&
        typeof currentStepData?.validate === "function"
      ) {
        const { isValid: stepIsValid } = currentStepData?.validate(formData);
        isValid = isValid && stepIsValid;
      }
      setIsNextDisabled(!isValid);
    };

    checkValidation();
  }, [formData, currentStep]);

  const CurrentStepComponent = steps[currentStep]?.component;

  // const validateCurrentStep = async () => {
  //   try {
  //     const currentStepData = steps[currentStep];
  //     if (
  //       currentStepData.requiresValidation &&
  //       typeof currentStepData.validate === "function"
  //     ) {
  //       const { isValid, errorMessage } = currentStepData.validate(formData);
  //       if (!isValid) {
  //         toast.error(
  //           errorMessage || "Validation failed. Please check the fields."
  //         );
  //         return false;
  //       }
  //     }
  //     return true;
  //   } catch (error) {
  //     toast.error("Unexpected error during validation. Please try again.");
  //     return false;
  //   }
  // };

  // const validateCurrentStep = async () => {
  //   try {
  //     const currentStepData = steps[currentStep];

  //     if (
  //       currentStepData?.requiresValidation &&
  //       typeof currentStepData?.validate === "function"
  //     ) {
  //       const result = currentStepData?.validate(formData);
  //       return result;
  //     }
  //      if (process.env.NEXT_PUBLIC_ENV === "dev") {
  //   console.log("batm2", errors);
  // }
  //     return { isValid: true, errors: [] };
  //   } catch (error) {
  //     return {
  //       isValid: false,
  //       errors: ["Validation failed due to system error."],
  //     };
  //   }
  // };

  const validateCurrentStep = async () => {
    try {
      const currentStepData = steps[currentStep];

      if (
        currentStepData?.requiresValidation &&
        typeof currentStepData?.validate === "function"
      ) {
        return currentStepData.validate(formData);
      }

      return { isValid: true };
    } catch (error) {
      return {
        isValid: false,
        errorMessage: "Validation failed due to system error.",
      };
    }
  };

  const handleRedirectToDashboard = () => {
    router.push("/host/dashboard");
  };

  const handlePrevious = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const saveData = async (isExiting = false) => {
    setIsLoading(true);
    try {
      const dataToSave = {
        ...formData,
        status:
          isExiting || currentStep < steps?.length - 1
            ? "incomplete"
            : "processing",
      };
      if (process.env.NEXT_PUBLIC_ENV === "dev") {
        console.log("id", id);
      }
      const SKIP_SAVE_STEPS = ["Onboarding", "Step 1 Intro"];
      const currentTitle = steps[currentStep]?.title;
      if (!SKIP_SAVE_STEPS.includes(currentTitle)) {
        const response = id
          ? await propertyService?.updateProperty(id, "", "", dataToSave)
          : await propertyService?.createProperty(dataToSave);

        if (!id) setId(response._id);
        setFormData(response);

        // Only after the save resolved: the listing-stage card and the host's
        // listings table both show this draft.
        queryClient?.invalidateQueries({
          queryKey: queryKeys.listingStatusAll,
        });
        queryClient?.invalidateQueries({
          queryKey: queryKeys.hostListingsAll,
        });
      }
      return true;
    } catch (error) {
      const refusal = contactInfoErrorFrom(error);
      if (refusal) {
        // The text stays in the form; the step does not advance.
        setStepError(refusal.toast);
        toast.error(refusal.toast, { duration: 9000 });
      } else {
        toast.error("Failed to save progress. Please try again.");
      }
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  // const handleNext = async () => {
  //   if (steps[currentStep].requiresValidation) {
  //     const isValid = await validateCurrentStep();
  //     if (!isValid) return;
  //   }
  //   await saveData();
  //   if (currentStep < steps.length - 1) {
  //     setCurrentStep(currentStep + 1);
  //   }
  // };

  // const handleNext = async () => {
  //   setStepError(null);
  //   if (steps[currentStep]?.requiresValidation) {
  //     const { isValid, errors } = await validateCurrentStep();
  //      if (process.env.NEXT_PUBLIC_ENV === "dev") {
  //   console.log("batm", errors);
  // }
  //     if (!isValid) {
  //       errors?.forEach((msg) => toast?.error(msg));
  //       setStepError(errors[0]);
  //       return;
  //     }
  //   }

  //   setIsLoading(true);
  //   await saveData();
  //   setIsLoading(false);

  //   if (currentStep < steps?.length - 1) {
  //     setCurrentStep(currentStep + 1);
  //   }
  // };
  const handleNext = async () => {
    setStepError(null);

    if (steps[currentStep]?.requiresValidation) {
      const { isValid, errorMessage } = await validateCurrentStep();

      if (!isValid) {
        toast.error(errorMessage || "Please check the fields.");
        setStepError(errorMessage);
        return;
      }
    }

    setIsLoading(true);
    const saved = await saveData();
    setIsLoading(false);
    if (!saved) return;

    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleSaveAndExit = async () => {
    const saved = await saveData(true);
    if (saved) router?.push("/host/dashboard/listings");
  };

  const handleSubmit = async (id) => {
    setIsLoading(true);
    try {
      if (process.env.NEXT_PUBLIC_ENV === "dev") {
        console.log(id);
      }
      toast("Submitting your listing...");
      const submit = true;
      await propertyService.updateProperty(id, "", submit, {
        ...formData,
        status: "processing",
      });

      // Only after the submit resolved.
      queryClient?.invalidateQueries({
        queryKey: queryKeys.listingStatusAll,
      });
      queryClient?.invalidateQueries({
        queryKey: queryKeys.hostListingsAll,
      });

      toast.success("Listing submitted successfully.");

      // Show membership popup after 2 seconds
      setTimeout(() => {
        setShowMembershipPopup(true);
      }, 2000);

      // Trigger confetti after popup is shown
      setTimeout(() => {
        confetti({
          particleCount: 100,
          spread: 70,
          origin: { y: 0.6 },
        });
      }, 2100);
    } catch (error) {
      const refusal = contactInfoErrorFrom(error);
      if (refusal) {
        setStepError(refusal.toast);
        toast.error(refusal.toast, { duration: 9000 });
      } else {
        toast.error("Something went wrong. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const updateFormData = (stepData) => {
    if (process.env.NEXT_PUBLIC_ENV === "dev") {
      console.log("id", id);
    }
    setFormData((prevData) => ({
      ...prevData,
      ...stepData,
      _id: id,
    }));
  };

  useEffect(() => {
    if (!auth) redirect(loginHref());
    if (process.env.NEXT_PUBLIC_ENV === "dev") {
      console.log("User not found");
    }
  }, [auth]);

  // if (!show) {
  //   return (
  //     <>
  //       <div className="min-h-screen flex items-center justify-center font-poppins pt-24">
  //         Verify your kyc now to access this page. &nbsp;{" "}
  //         <Link href="/host/dashboard/kyc">
  //           <u>
  //             <b>Click Here</b>
  //           </u>
  //         </Link>
  //         &nbsp; to verify kyc.
  //       </div>
  //     </>
  //   );
  // }

  return (
    <div className="flex flex-col relative h-full">
      <header data-chrome-bar="top" className="bg-white w-screen z-50 top-0 fixed right-0 left-0 border-b border-b-gray-200 p-4">
        {/* No inner px below 360: header p-4 + px-4 made "Back to Dashboard" wrap into "Save & Exit". */}
        <div className="container max-w-7xl mx-auto [@media(min-width:360px)]:px-4 flex justify-between items-center">
          <Link
            className="px-6 py-2 border rounded-3xl border-primaryGreen font-medium text-sm bg-gray-100 hover:bg-gray-200 transition-colors text-absoluteDark"
            href={"/host/dashboard"}
          >
            Back to Dashboard
          </Link>
          <StepIndicator currentStep={currentStep} totalSteps={steps?.length} />
          <div className="gap-x-4 flex">
            <Button
              onClick={handleSaveAndExit}
              className="bg-gray-100 hover:bg-gray-200 text-sm text-absoluteDark border-primaryGreen border py-2 px-4 rounded-3xl"
            >
              Save & Exit
            </Button>
          </div>
        </div>
      </header>
      <main className="flex-grow container mx-auto py-24 px-4">
        <div className="mx-auto">
          <CurrentStepComponent
            updateFormData={updateFormData}
            formData={formData}
          />
        </div>
      </main>
      <footer data-chrome-bar="bottom" className="bg-white w-screen z-10 bottom-0 fixed right-0 left-0 border-t-4 border-t-gray-200 p-4">
        <StepProgressLine currentStep={currentStep} totalSteps={steps?.length} />
        <div className="container max-w-7xl mx-auto px-4 flex justify-between items-center">
          <Button
            className="h-12 px-6 bg-gray-100 border-primaryGreen border text-absoluteDark font-normal rounded-3xl"
            onClick={handlePrevious}
            disabled={currentStep === 0}
            variant="ghost"
          >
            Back
          </Button>
          {currentStep === steps?.length - 1 ? (
            <Button
              onClick={() => handleSubmit(id)}
              className="bg-primaryGreen rounded-3xl hover:bg-brightGreen h-12 px-6 text-white"
            >
              Publish
            </Button>
          ) : (
            <Button
              onClick={handleNext}
              className="bg-primaryGreen rounded-3xl transition-all hover:bg-brightGreen w-40 [@media(min-width:360px)]:w-48 h-12 px-4 [@media(min-width:360px)]:px-6 text-white"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                "Next"
              )}
            </Button>
          )}
        </div>
      </footer>
      {/* {offer ? ( */}
      <MembershipPopup
        open={showMembershipPopup}
        onOpenChange={setShowMembershipPopup}
        onClose={handleRedirectToDashboard}
        offer={offer}
        reedit={false}
      />
      {/* ) : null} */}
    </div>
  );
}
