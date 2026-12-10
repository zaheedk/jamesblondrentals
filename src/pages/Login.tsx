
import LoginForm from '@/components/auth/LoginForm';
import PageSEO from '@/components/PageSEO';
import { isBookingHost } from '@/lib/booking-host';
import StaffLoginForm from '@/components/auth/StaffLoginForm';
import { Car, ShieldCheck } from 'lucide-react';


export default function Login() {
  if (isBookingHost(window.location.hostname)) return <div className="flex min-h-screen flex-col">
    <PageSEO title="Staff Login – James Blond Booking Management" description="James Blond staff booking and fleet management workspace." canonical="/login" noindex />
    <header className="management-shell-bar flex min-h-16 items-center justify-between gap-4 px-5 sm:px-8">
      <div className="flex min-w-0 items-center gap-3"><span className="management-brand-mark"><Car className="h-5 w-5" /></span><div className="min-w-0"><p className="text-sm font-semibold">James Blond Rentals</p><p className="management-product-subtitle">Booking Management</p></div></div>
      <ShieldCheck className="h-5 w-5 shrink-0" aria-label="Staff access" />
    </header>
    <main className="flex flex-1 items-center justify-center px-4 py-12"><div className="w-full max-w-md"><StaffLoginForm /></div></main>
    <footer className="flex flex-wrap justify-between gap-2 border-t px-5 py-4 text-xs text-muted-foreground sm:px-8"><span>James Blond Rentals · Booking Management</span><span>Staff access</span></footer>
  </div>;
  return (
    <div className="container mx-auto px-4 py-12">
      <PageSEO title={isBookingHost(window.location.hostname) ? 'Staff Login – James Blond Booking Management' : 'Login – James Blond Rentals Member Portal'} description="Sign in to your James Blond Rentals account." canonical="/login" noindex />
      {isBookingHost(window.location.hostname) ? <StaffLoginForm /> : <LoginForm />}
    </div>
  );
}
