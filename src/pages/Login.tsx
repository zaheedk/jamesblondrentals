
import LoginForm from '@/components/auth/LoginForm';
import PageSEO from '@/components/PageSEO';
import { isBookingHost } from '@/lib/booking-host';
import StaffLoginForm from '@/components/auth/StaffLoginForm';


export default function Login() {
  return (
    <div className="container mx-auto px-4 py-12">
      <PageSEO title={isBookingHost(window.location.hostname) ? 'Staff Login – James Blond Booking Management' : 'Login – James Blond Rentals Member Portal'} description="Sign in to your James Blond Rentals account." canonical="/login" noindex />
      {isBookingHost(window.location.hostname) ? <StaffLoginForm /> : <LoginForm />}
    </div>
  );
}
