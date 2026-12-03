import React from 'react';
import { useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import Footer from './Footer';
import { ResourcePreloader } from '@/components/ResourcePreloader';
import BreadcrumbsJsonLd from '@/components/BreadcrumbsJsonLd';
import SiteJsonLd from '@/components/SiteJsonLd';
import ChristchurchBreadcrumbs from '@/components/ChristchurchBreadcrumbs';
import SocialProofNotifications from '@/components/SocialProofNotifications';
import FloatingPhoneButton from './FloatingPhoneButton';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { TEMPORARY_BOOKINGS } from '@/lib/interim-booking';
import { CalendarClock } from 'lucide-react';

const CHROMELESS_ROUTES = ['/admin/rental-agreement', '/photos', '/photo-gallery', '/ra', '/embed/'];

const AppLayout = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const isChromeless = CHROMELESS_ROUTES.some(route => location.pathname.startsWith(route));

  if (isChromeless) {
    return (
      <div className="min-h-screen bg-background">
        <SiteJsonLd />
        <BreadcrumbsJsonLd />
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteJsonLd />
      <BreadcrumbsJsonLd />
      <ResourcePreloader />
      <Navbar />
      {TEMPORARY_BOOKINGS && <aside className="bg-muted border-y px-4 py-3"><div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3"><p className="text-sm font-medium">Temporary booking service · Staff review before confirmation · No online payment</p><Button asChild variant="outline" size="sm"><Link to="/temporary-booking"><CalendarClock className="mr-2 h-4 w-4"/>Temporary bookings</Link></Button></div></aside>}
      <main className="flex-1">
        <ChristchurchBreadcrumbs />
        {children}
      </main>
      <Footer />
      <SocialProofNotifications />
      <FloatingPhoneButton />
    </div>
  );
};

export default AppLayout;
