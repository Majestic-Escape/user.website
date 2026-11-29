"use client";

import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Icons } from "@/components/ui/icons";
import axios from "axios";
import { toast } from "sonner";
import { authHeaders } from "@/lib/session";
import { useRetryCountdown, formatRetry } from "@/hooks/useRetryCountdown";
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

const updateHostFormDocVerificationStatus = async (gstInfo) => {
  try {
    const user = await localStorage.getItem("userId");
    const userId = JSON.parse(user);
    if (userId) {
      const response = await axios.patch(
        `${API_BASE_URL}/kyc/verify-gst-status`,
        {
          userId: userId, // from localStorage
          panNumber: `******${gstInfo.panNumber.slice(-4)}`,
          gstNumber: `******${gstInfo.gstNumber.slice(-4)}`,
          isVerified: true,
        },
        { headers: authHeaders() }
      );
      if (response.status == 200) {
        toast.success("Updated Form");
        return;
      }
    }
  } catch (error) {
    console.error(error);
  }
};

export function GSTVerification({ updateFormData, formData, goNext }) {
  const [gstInfo, setGstInfo] = useState(
    formData?.gstInfo || {
      isVerified: false,
    }
  );
  const [showDialog, setShowDialog] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  // Disables the button until the server allows the next attempt.
  const { secondsLeft, start: startRetryCountdown } = useRetryCountdown();

  useEffect(() => {
    const hasChanges =
      JSON.stringify(formData?.gstInfo) !== JSON.stringify(gstInfo);
    if (hasChanges) {
      updateFormData({ gstInfo });
    }
  }, [gstInfo, updateFormData, formData]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    // PAN and GSTIN are capitals; phone keyboards type lowercase (a paid check on a wrong-case number fails)
    const cleanValue = value.replace(/\s/g, "").toUpperCase();
    setGstInfo((prev) => ({ ...prev, [name]: cleanValue }));
  };

  const handleVerify = async () => {
    let verified = false;
    try {
      setIsVerifying(true);
      if (gstInfo.panNumber == gstInfo.rePanNumber) {
        const getLocalData = await localStorage.getItem("userId");
        const data = JSON.parse(getLocalData);

        if (data) {
          const response = await axios.post(
            `${API_BASE_URL}/kyc/verify/gst`,
            {
              userId: data,
              panNumber: gstInfo.rePanNumber,
              gstNumber: gstInfo.gstNumber,
            },
            { headers: authHeaders() }
          );
          if (process.env.NEXT_PUBLIC_ENV === "dev") {
            console.log("gst reached");
          }
          // const resData = response.data;
          // if (
          //   resData?.success === false ||
          //   resData?.http_response_code !== 200
          // ) {
          //   toast.error(resData?.message || "Invalid PAN/GST Number");
          //   return;
          // }
          // if (resData.http_response_code !== 200) {
          //   const msg =
          //     resData?.message ||
          //     resData?.error ||
          //     "Server error. Please try again.";

          //   toast.error(msg);
          //   throw new Error(msg);
          // }
          if (process.env.NEXT_PUBLIC_ENV === "dev") {
            console.log("gst reached2");
          }
          if (response.status == 200) {
            verified = true; // stays "Verifying..." until the dialog opens
            setTimeout(() => {
              setGstInfo((prev) => ({
                ...prev,
                panNumber: `******${gstInfo.panNumber.slice(-4)}`,
                gstNumber: `******${gstInfo.gstNumber.slice(-4)}`,
                isVerified: true,
              }));
              updateHostFormDocVerificationStatus(gstInfo);
              setIsVerifying(false);
              setShowDialog(true);
            }, 2000);
          }
          if (process.env.NEXT_PUBLIC_ENV === "dev") {
            console.log("gst reached3");
          }
          if (process.env.NEXT_PUBLIC_ENV === "dev") {
            console.log("gst reached3");
          }
        }
      } else {
        toast.error("Cross check pan number in both input fields.");
      }
    } catch (error) {
      const data = error?.response?.data;
      // The server's message names the real reason (in progress / cooldown /
      // daily limit); retryAfterSeconds drives the button's countdown.
      startRetryCountdown(data?.retryAfterSeconds);
      toast.error(
        data?.message ||
          (error?.response
            ? "Server error. Please try again."
            : "We couldn't reach the server. Please check your connection and try again.")
      );
    } finally {
      if (!verified) setIsVerifying(false);
    }
  };
  const handleCopyPaste = (e) => {
    e.preventDefault();
  };

  return (
    <Card className="max-w-3xl mx-auto">
      <CardHeader>
        <div className="flex items-center">
          <div>
            <CardTitle className="text-2xl font-bricolage">
              GST Verification
            </CardTitle>
          </div>
          <div className="pl-2"> (Optional)</div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label
            htmlFor="gstName"
            className="font-bricolage text-lg text-gray-700 font-semibold"
          >
            Business PAN Number
          </Label>
          <Input
            id="gstName"
            name="panNumber" autoCapitalize="characters"
            value={gstInfo.panNumber}
            onChange={handleChange}
            className="font-bricolage text-lg"
            type="password"
            placeholder="Enter your business pan number"
          />
        </div>
        <div className="space-y-2">
          <Label
            htmlFor="gstName"
            className="font-bricolage text-lg text-gray-700 font-semibold"
          >
            Re-Enter PAN Number
          </Label>
          <Input
            id="gstName"
            name="rePanNumber" autoCapitalize="characters"
            value={gstInfo.rePanNumber}
            onChange={handleChange}
            className="font-bricolage text-lg"
            placeholder="Enter your business pan number"
            onCopy={handleCopyPaste}
            onPaste={handleCopyPaste}
            onCut={handleCopyPaste}
          />
        </div>
        <div className="space-y-2">
          <Label
            htmlFor="gstNumber"
            className="font-bricolage text-lg text-gray-700 font-semibold"
          >
            GST Number
          </Label>
          <Input
            id="gstNumber"
            name="gstNumber" autoCapitalize="characters"
            value={gstInfo.gstNumber}
            onChange={handleChange}
            className="font-bricolage text-lg"
            placeholder="Enter your GST number"
          />
        </div>
      </CardContent>
      <CardFooter>
        <div className="flex grid grid-cols-2 w-full gap-4 mx-auto">
          <Button
            onClick={handleVerify}
            disabled={
              !gstInfo.panNumber ||
              !gstInfo.rePanNumber ||
              !gstInfo.gstNumber ||
              isVerifying ||
              secondsLeft > 0 ||
              gstInfo.isVerified
            }
            className="w-full"
          >
            {isVerifying ? (
              <>
                <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"></div>
                Verifying...
              </>
            ) : secondsLeft > 0 ? (
              `Try again in ${formatRetry(secondsLeft)}`
            ) : (
              "Verify your GST"
            )}
          </Button>
          <Button
            className="w-full bg-white text-black border-2 border-primaryGreen hover:bg-white"
            onClick={() => {
              goNext();
            }}
          >
            Skip this step
          </Button>
        </div>
      </CardFooter>
      <Dialog
        open={showDialog}
        onOpenChange={(open) => {
          setShowDialog(open);
          if (!open) goNext();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>GST Verification Successful</DialogTitle>
          </DialogHeader>
          <div className="flex items-center justify-center py-4">
            <Icons.CheckCircle className="h-16 w-16 text-green-500" />
          </div>
          <p className="text-center text-lg">
            Your GST details have been successfully verified.
          </p>
          <DialogFooter>
            <Button
              onClick={() => {
                setShowDialog(false);
                goNext();
              }}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
