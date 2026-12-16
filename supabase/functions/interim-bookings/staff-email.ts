/**
 * Booking-created staff alerts are disabled because reservations now sync to RCM.
 * Customer confirmations and payment/RCM exception alerts use separate senders.
 */
export function notifyStaff(): "disabled" {
  return "disabled";
}
