import React, { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import PageSEO from '@/components/PageSEO';
import TrustGuaranteeBanner from '@/components/booking/TrustGuaranteeBanner';
import { getBookingData, updateBookingData } from "@/lib/booking-session";
import { updateBookingPaymentStatus } from "@/hooks/use-bookings";
import { toast } from "sonner";
import { rcmApi } from "@/lib/api/rcm-api";
import type { RCMPaymentResponse, RCMPaymentConfirmationResponse } from "@/lib/api/rcm-api-types";
import moment from "moment";
import { supabase } from "@/integrations/supabase/client";

// RCM payment type names — these must match the payment types configured in RCM.
const RCM_PAYTYPE_KLARNA = 'Klarna';
const RCM_PAYTYPE_WINDCAVE = 'Windcave';

const Payment = () => {

  const navigate = useNavigate();
  const location = useLocation();
  const [isLoading, setIsLoading] = useState(true);
  const bookingData = getBookingData();
  
  const queryParams = new URLSearchParams(location.search);
  const windcaveResult = queryParams.get("result");
  const paymentProviderParam = queryParams.get("provider");
  const airwallexIntentId = queryParams.get("intent_id");
  
  useEffect(() => {
    if (!bookingData) {
      toast.error("No booking information found", {
        description: "Please start a new booking.",
      });
      navigate("/");
      return;
    }
    
    if (paymentProviderParam === "airwallex" && airwallexIntentId) {
      verifyAirwallexPayment(airwallexIntentId);
      return;
    }
    
    if (windcaveResult) {
      checkPaymentStatus(windcaveResult);
      return;
    }
    
    const reservationRef = bookingData.reservationRef || 
                          bookingData.bookingReference || 
                          bookingData.confirmationNumber || 
                          bookingData.reservationNo ||
                          bookingData.vehicleId;
    
    console.log('Using reservation reference:', reservationRef);
    
    const paymentAmount = bookingData.paymentAmount || bookingData.basePrice;
    console.log('Payment amount:', paymentAmount);
    

    
    const createPayment = async () => {
      try {
        // Ensure we're using the absolute URL with origin to avoid routing issues
        const origin = window.location.origin;
        const returnUrl = `${origin}/payment`;
        console.log('Return URL:', returnUrl);
        
        const requestPayload = {
          method: "createdpspayment",
          reservationref: reservationRef,
          amount: paymentAmount,
          returnurl: returnUrl
        };

        console.log('Payment request payload:', requestPayload);

        const paymentSession = await rcmApi.createPaymentSession(requestPayload);
        
        console.log('Payment session created:', paymentSession);

        if (paymentSession.status === "OK" && paymentSession.results?.RedirectUrl) {
          window.location.href = paymentSession.results.RedirectUrl;
        } else {
          throw new Error('Invalid payment session response - missing RedirectUrl');
        }
      } catch (error) {
        console.error('Error creating payment session:', error);
        toast.error("Payment Error", {
          description: "Failed to create payment session. Please try again.",
        });
        
        if (process.env.NODE_ENV !== 'production') {
          setTimeout(() => {
            setIsLoading(false);
          }, 1000);
        }
      }
    };

    createPayment();
  }, [navigate, bookingData, windcaveResult, paymentProviderParam, airwallexIntentId, location.search]);

  const verifyAirwallexPayment = async (intentId: string) => {
    try {
      setIsLoading(true);

      const { data, error } = await supabase.functions.invoke("airwallex-verify-payment", {
        body: { intentId },
      });

      if (error || !data) {
        throw new Error(error?.message || "Could not verify your Klarna payment");
      }

      const paymentStatus = data.paymentStatus as "Approved" | "Failed" | "Pending" | "Unknown";
      const reservationRef =
        data.reservationRef ||
        bookingData?.reservationRef ||
        bookingData?.bookingReference ||
        bookingData?.reservationNo ||
        "";

      if (paymentStatus === "Approved") {
        // Record the payment against the RCM reservation using the "Klarna"
        // payment type configured in RCM.
        try {
          const confirmPayload = {
            method: "confirmpayment",
            reservationref: reservationRef,
            amount: data.amount ?? bookingData?.paymentAmount,
            success: true,
            paytype: RCM_PAYTYPE_KLARNA,
            paydate: moment().format('DD/MM/YYYY'),
            supplierid: 2,
            transactid: intentId,
            dpstxnref: intentId,
            paysource: 'Klarna via Airwallex',
            transtype: "Payment",
          };
          console.log('Klarna payment confirmation payload:', confirmPayload);
          const confirmResponse = await rcmApi.request<RCMPaymentConfirmationResponse>(
            'POST',
            'confirmpayment',
            confirmPayload
          );
          if (confirmResponse?.status !== "OK") {
            throw new Error(confirmResponse?.error || 'RCM rejected the Klarna payment confirmation');
          }
        } catch (confirmError) {
          console.error('RCM confirmation failed for Klarna payment:', confirmError);
          toast.error("Payment Confirmation Error", {
            description: "Your payment went through but confirmation failed. Please contact us with your booking reference.",
          });
        }


        await updateBookingPaymentStatus(
          reservationRef,
          'paid',
          'confirmed',
          intentId,
          {
            bookingReference: bookingData?.bookingReference || null,
            reservationReference: reservationRef,
          }
        );
      }

      updateBookingData({
        transactionId: intentId,
        paymentStatus,
        paymentProvider: "airwallex",
        paymentMethodLabel: data.paymentMethod || "Klarna",
        airwallexIntentId: intentId,
        ...(reservationRef ? { reservationRef } : {}),
      });

      const params = new URLSearchParams();
      params.append('result', paymentStatus === 'Approved' ? 'success' : 'failed');
      params.append('txnId', intentId);
      params.append('reservationRef', reservationRef);
      params.append('provider', 'airwallex');
      if (paymentStatus !== 'Approved') {
        params.append('message', paymentStatus === 'Pending'
          ? 'Klarna is still processing this payment'
          : 'Klarna payment was not completed');
      }

      navigate(`/payment-success?${params.toString()}`);
    } catch (err) {
      console.error('Error verifying Airwallex payment:', err);
      const params = new URLSearchParams();
      params.append('result', 'failed');
      params.append('error', 'true');
      params.append('provider', 'airwallex');
      params.append('message', err instanceof Error ? err.message : 'Unknown payment error');
      navigate(`/payment-success?${params.toString()}`);
    }
  };
  

  
  const checkPaymentStatus = async (windcaveResult: string) => {
    try {
      setIsLoading(true);
      console.log('Checking payment status with result:', windcaveResult);
      
      const reservationRef = bookingData?.reservationRef || 
                            bookingData?.bookingReference || 
                            bookingData?.confirmationNumber || 
                            bookingData?.reservationNo ||
                            bookingData?.vehicleId;
      
      if (!reservationRef) {
        throw new Error('No reservation reference found');
      }
      
      const requestPayload = {
        method: "getdpspayment",
        reservationref: reservationRef,
        result: windcaveResult
      };
      
      console.log('Payment status check payload:', requestPayload);
      
      const response = await rcmApi.request<RCMPaymentResponse>('POST', 'getdpspayment', requestPayload);
      
      console.log('Payment status check response:', response);
      
      if (response && response.results) {
        const transactionId = response.results.TransactionId || 'N/A';
        const reservationRefFromResponse = response.results.ReservationRef || reservationRef;
        const bookingReferenceFromSession = bookingData?.bookingReference || null;
        
        let paymentStatus: "Approved" | "Failed" | "Pending" | "Unknown" = "Unknown";
        if (response.results.Status === "Approved") {
          paymentStatus = "Approved";
          // The server already recorded this payment in RCM (or alerted staff). An approved card payment
          // must never be shown as failed, or the customer may pay twice.
          const recorded = (response as { payment_confirmed?: boolean }).payment_confirmed;
          if (recorded === undefined) {
            try { await confirmPayment(response.results); } catch (confirmError) { console.error('Payment approved; confirmation check failed', confirmError); }
          } else if (!recorded) {
            toast.info("Payment received", {
              description: "Your payment was approved. Our team is finalising your booking and will be in touch if anything is needed. Please do not pay again.",
            });
          }

          const updatedBooking = await updateBookingPaymentStatus(
            reservationRefFromResponse,
            'paid',
            'confirmed',
            transactionId,
            {
              bookingReference: bookingReferenceFromSession,
              reservationReference: reservationRefFromResponse,
            }
          );

          console.log('Booking updated after approved Windcave payment:', updatedBooking);
        } else if (response.results.Status === "Failed") {
          paymentStatus = "Failed";
        } else if (response.results.Status === "Pending") {
          paymentStatus = "Pending";
        }
        
        updateBookingData({ 
          transactionId: transactionId,
          paymentStatus: paymentStatus,
          reservationRef: reservationRefFromResponse
        });
        
        const params = new URLSearchParams();
        params.append('result', response.results.Status === 'Approved' ? 'success' : 'failed');
        params.append('txnId', transactionId);
        params.append('reservationRef', reservationRefFromResponse);
        
        if (response.results.Status !== 'Approved') {
          params.append('message', response.results.ResponseText || 'Payment failed');
        }
        
        navigate(`/payment-success?${params.toString()}`);
      } else {
        throw new Error('Invalid payment status response');
      }
    } catch (error) {
      console.error('Error checking payment status:', error);
      
      const params = new URLSearchParams();
      params.append('result', 'failed');
      params.append('error', 'true');
      params.append('message', error instanceof Error ? error.message : 'Unknown payment error');
      
      navigate(`/payment-success?${params.toString()}`);
    }
  };

  const confirmPayment = async (paymentInfo: any) => {
    try {
      console.log('Confirming payment with info:', paymentInfo);
      
      const reservationRef = bookingData?.reservationRef || 
                            bookingData?.bookingReference || 
                            bookingData?.confirmationNumber || 
                            bookingData?.reservationNo ||
                            bookingData?.vehicleId;
      
      if (!reservationRef) {
        throw new Error('No reservation reference found');
      }
      
      const requestPayload = {
        method: "confirmpayment",
        reservationref: reservationRef,
        amount: paymentInfo.Amount,
        success: true,
        paytype: RCM_PAYTYPE_WINDCAVE,
        paydate: moment().format('DD/MM/YYYY'),
        supplierid: 2,
        transactid: paymentInfo.RebillingToken || '',
        dpstxnref: paymentInfo.TransactionId,
        paysource: 'Payment from website',
        transtype: "Payment"
      };
      
      console.log('Payment confirmation payload:', requestPayload);
      
      const response = await rcmApi.request<RCMPaymentConfirmationResponse>('POST', 'confirmpayment', requestPayload);
      
      console.log('Payment confirmation response:', response);
      
      if (response.status !== "OK") {
        console.error('Payment confirmation failed:', response.error);
        toast.error("Payment Confirmation Error", {
          description: "Payment was processed but confirmation failed. Please contact support.",
        });
      } else {
        console.log('Payment confirmed successfully');
      }
      
      return response;
    } catch (error) {
      console.error('Error confirming payment:', error);
      toast.error("Payment Confirmation Error", {
        description: "Please contact support with your booking reference.",
      });
      throw error;
    }
  };

  const handleRetry = () => {
    setIsLoading(true);
    window.location.reload();
  };

  const handleManualContinue = () => {
    navigate("/payment-success");
  };

  return (
    <div className="container mx-auto px-4 py-8">
      <PageSEO
        title="Secure Payment | James Blond Rentals"
        description="Complete your secure payment for your James Blond vehicle rental booking."
        noindex
      />
      <div className="max-w-4xl mx-auto flex flex-col items-center">
        <h1 className="text-3xl font-bold mb-6">Processing Payment</h1>
        <TrustGuaranteeBanner className="mb-6 w-full max-w-4xl rounded-lg border" />
        
        <div className="bg-white shadow-md rounded-lg p-6 w-full">
          {isLoading ? (
            <div className="flex flex-col items-center py-8">
              <div className="w-12 h-12 border-4 border-t-blue-500 border-blue-200 rounded-full animate-spin mb-4"></div>
              <p className="text-lg">Processing your payment...</p>
              <p className="text-sm text-gray-700 mt-2">Please wait while we confirm your payment status.</p>
            </div>
          ) : (
            <div className="text-center py-8">
              <p className="text-red-500 mb-4">Failed to connect to payment gateway.</p>
              <div className="space-y-4">
                <button 
                  className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
                  onClick={handleRetry}
                >
                  Try Again
                </button>
                
                <div>
                  <button
                    className="px-4 py-2 bg-gray-500 text-white rounded hover:bg-gray-600 mt-4"
                    onClick={() => navigate("/payment-options")}
                  >
                    Back to Payment Options
                  </button>
                </div>
                
                {process.env.NODE_ENV !== 'production' && (
                  <div>
                    <p className="text-gray-600 my-4">For development/testing purposes:</p>
                    <button 
                      className="px-4 py-2 bg-green-500 text-white rounded hover:bg-green-600"
                      onClick={handleManualContinue}
                    >
                      Continue to Confirmation
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Payment;
