import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Suspense } from "react";
import WellingtonAliasRedirect from "./components/WellingtonAliasRedirect";
import { wellingtonAliases } from "./seo/wellington";
import { lazyWithRetry } from "@/lib/lazy-with-retry";
import { AuthProvider } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import { isBookingHost, BOOKING_DASHBOARD } from '@/lib/booking-host';

// Lazy load heavy pages to reduce initial bundle size
const Index = lazyWithRetry(() => import("./pages/Index"));
import NotFound from "./pages/NotFound";
import Vehicles from "./pages/Vehicles";
import TemporaryBooking from "./pages/TemporaryBooking";
import { TEMPORARY_BOOKINGS } from "./lib/interim-booking";
const AdminTemporaryBookings = lazyWithRetry(() => import("./pages/AdminTemporaryBookings"));
import VehicleDetail from "./pages/VehicleDetail";
import Booking from "./pages/Booking";
import BookAlternative from "./pages/BookAlternative";
import InsuranceAndExtrasSelection from "./pages/InsuranceAndExtrasSelection";
import CustomerDetails from "./pages/CustomerDetails";
import PaymentOptions from "./pages/PaymentOptions";
import Payment from "./pages/Payment";
import CompleteBooking from "./pages/CompleteBooking";
import PaymentSuccess from "./pages/PaymentSuccess";
import About from "./pages/About";
import Contact from "./pages/Contact";
import ContactAuckland from "./pages/ContactAuckland";
import ContactAucklandAirport from "./pages/ContactAucklandAirport";
import ContactWellington from "./pages/ContactWellington";
import ContactChristchurch from "./pages/ContactChristchurch";
import ContactChristchurchCentral from "./pages/ContactChristchurchCentral";
import ContactHamilton from "./pages/ContactHamilton";
import ContactMtWellington from "./pages/ContactMtWellington";
import ContactNewPlymouth from "./pages/ContactNewPlymouth";

// Auth Pages
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import MemberDashboard from "./pages/MemberDashboard";

// Blog Pages
import Blog from "./pages/Blog";
import BlogPost from "./pages/BlogPost";
import WellingtonBlog from "./pages/blog/WellingtonBlog";
import ChristchurchAkaroaDayTrip from "./pages/blog/ChristchurchAkaroaDayTrip";
import ChristchurchMtHuttSkiGuide from "./pages/blog/ChristchurchMtHuttSkiGuide";
import ChristchurchQueenstownOneWay from "./pages/blog/ChristchurchQueenstownOneWay";
import ChristchurchHanmerSprings from "./pages/blog/ChristchurchHanmerSprings";
import ChristchurchMovingTruckGuide from "./pages/blog/ChristchurchMovingTruckGuide";
import ChristchurchDriveMovingTruck from "./pages/blog/ChristchurchDriveMovingTruck";
import ChristchurchToRollestonRangiora from "./pages/blog/ChristchurchToRollestonRangiora";
import DrivingNZOverseasLicense from "./pages/blog/DrivingNZOverseasLicense";
import CostOfMovingHouseNZ from "./pages/blog/CostOfMovingHouseNZ";
const AdminBlog = lazyWithRetry(() => import("./pages/AdminBlog"));
const AdminBlogEditor = lazyWithRetry(() => import("./pages/AdminBlogEditor"));
const AdminBlogImport = lazyWithRetry(() => import("./pages/AdminBlogImport"));
const AdminVehicleRates = lazyWithRetry(() => import("./pages/AdminVehicleRates"));
const AdminFeedback = lazyWithRetry(() => import("./pages/AdminFeedback"));
const AdminBookings = lazyWithRetry(() => import("./pages/AdminBookings"));
const AdminCustomers = lazyWithRetry(() => import("./pages/AdminCustomers"));
const AdminCustomerDocuments = lazyWithRetry(() => import("./pages/AdminCustomerDocuments"));
const RentalAgreement = lazyWithRetry(() => import("./pages/RentalAgreement"));
const AdminRentalAgreements = lazyWithRetry(() => import("./pages/AdminRentalAgreements"));
const AdminBookingImport = lazyWithRetry(() => import("./pages/AdminBookingImport"));
const AdminInfringements = lazyWithRetry(() => import("./pages/AdminInfringements"));
const AdminSearchEvents = lazyWithRetry(() => import("./pages/AdminSearchEvents"));
const AdminQuoteReminders = lazyWithRetry(() => import("./pages/AdminQuoteReminders"));
const AdminVoiceCalls = lazyWithRetry(() => import("./pages/AdminVoiceCalls"));
const AdminBrokerApi = lazyWithRetry(() => import("./pages/AdminBrokerApi"));
const BrokerDemo = lazyWithRetry(() => import("./pages/BrokerDemo"));
const AdminVehicles = lazyWithRetry(() => import("./pages/AdminVehicles"));
const AdminBookingManagement = lazyWithRetry(() => import("./pages/AdminBookingManagement"));
const AdminBookingCardReturn = lazyWithRetry(() => import("./pages/AdminBookingCardReturn"));
const CardVault = lazyWithRetry(() => import("./pages/CardVault"));
const AdminReferenceData = lazyWithRetry(() => import("./pages/AdminReferenceData"));
const AdminGroomChecklists = lazyWithRetry(() => import("./pages/AdminGroomChecklists"));
const GroomChecklist = lazyWithRetry(() => import("./pages/GroomChecklist"));
const StaffApp = lazyWithRetry(() => import("./pages/StaffApp"));

import Fleet from "./pages/Fleet";
import FleetCars from "./pages/FleetCars";
import FleetVans from "./pages/FleetVans";
import FleetUtes from "./pages/FleetUtes";
import FleetTrucks from "./pages/FleetTrucks";
import FleetMinibuses from "./pages/FleetMinibuses";
import FleetTrailers from "./pages/FleetTrailers";
import FleetAccessories from "./pages/FleetAccessories";
import PremiumVanDetail from "./pages/PremiumVanDetail"; 
import StandardVanDetail from "./pages/StandardVanDetail";
import StandardRearSeatVanDetail from "./pages/StandardRearSeatVanDetail";
import JumboVanDetail from "./pages/JumboVanDetail";
import SingleCabUteDetail from "./pages/SingleCabUteDetail"; 
import PremiumDoubleCabUteDetail from "./pages/PremiumDoubleCabUteDetail"; 
import PremiumSevenSeatSUVDetail from "./pages/PremiumSevenSeatSUVDetail";
import Premium2WDSUVDetail from "./pages/Premium2WDSUVDetail";
import PremiumCompactSUVDetail from "./pages/PremiumCompactSUVDetail"; 
import PremiumAWDSUVDetail from "./pages/PremiumAWDSUVDetail";
import PremiumEconomyDetail from "./pages/PremiumEconomyDetail";
import PremiumMidsizeDetail from "./pages/PremiumMidsizeDetail";
import PremiumEconomyWagonDetail from "./pages/PremiumEconomyWagonDetail";
import TwoTonneBoxTruckDetail from "./pages/TwoTonneBoxTruckDetail"; 
import TwoTonneBox12m3Detail from "./pages/TwoTonneBox12m3Detail";
import TwoTonneBoxTailLiftDetail from "./pages/TwoTonneBoxTailLiftDetail"; 
import TwoTonneTipperDetail from "./pages/TwoTonneTipperDetail";
import TwoTonneBox16m3Detail from "./pages/TwoTonneBox16m3Detail";
import ThreeTonneBoxTailLiftDetail from "./pages/ThreeTonneBoxTailLiftDetail";
import ThreeTonneBox19m3Detail from "./pages/ThreeTonneBox19m3Detail"; 
import TwelveSeaterMinibusDetail from "./pages/TwelveSeaterMinibusDetail"; 
import TenSeaterMinibusDetail from "./pages/TenSeaterMinibusDetail"; 
import Premium12SeatMinibusDetail from "./pages/Premium12SeatMinibusDetail"; // Import the new Premium 12-Seat Minibus page
import MobilFuelDiscount from "./pages/MobilFuelDiscount"; // Import the new Mobil Fuel Discount page
import MidweekTruckVanDiscount from "./pages/MidweekTruckVanDiscount";
import HotDeals from "./pages/HotDeals";
import CarRentalWellington from "./pages/CarRentalWellington"; // Import the new Wellington car rental page
import CarRentalAucklandAirport from "./pages/CarRentalAucklandAirport"; // Import the new Auckland Airport car rental page
import AucklandAirportMinibusRentals from "./pages/AucklandAirportMinibusRentals"; // Import the new Auckland Airport Minibus Rentals page
import AucklandAirportCarRentals from "./pages/AucklandAirportCarRentals"; // Import the new Auckland Airport Car Rentals page
import CagedTrailerDetail from "./pages/CagedTrailerDetail"; // Import the new Caged Trailer detail page
import LuggageTrailerDetail from "./pages/LuggageTrailerDetail"; // Import the new Luggage Trailer detail page
import CarTransporterTrailerDetail from "./pages/CarTransporterTrailerDetail"; // Import the new Car Transporter Trailer detail page
import ChildSeatDetail from "./pages/ChildSeatDetail"; // Import the new Child Seat detail page
import BoosterSeatDetail from "./pages/BoosterSeatDetail"; // Import the new Booster Seat detail page
import PalletJackDetail from "./pages/PalletJackDetail"; // Import the new Pallet Jack detail page
import StrapsRatchetDetail from "./pages/StrapsRatchetDetail"; // Import the new Straps & Ratchet detail page
import HandTrolleyDetail from "./pages/HandTrolleyDetail"; // Import the new Hand Trolley detail page
import LargeHandTrolleyDetail from "./pages/LargeHandTrolleyDetail"; // Import the new Large Hand Trolley detail page
import WestAucklandTruckRentals from "./pages/WestAucklandTruckRentals"; // Import the new West Auckland Truck Rentals page
import WestAucklandVanHire from "./pages/WestAucklandVanHire";
import AucklandTruckRentals from "./pages/AucklandTruckRentals"; // Import the new Auckland Truck Rentals page
import MovingTruckHire from "./pages/MovingTruckHire";
import TruckHire from "./pages/TruckHire";
import WellingtonTruckRentals from "./pages/WellingtonTruckRentals";
import ChristchurchTruckRentals from "./pages/ChristchurchTruckRentals";
import SmallTruckHireChristchurch from "./pages/SmallTruckHireChristchurch";
import HamiltonTruckRentals from "./pages/HamiltonTruckRentals";
import HamiltonVanHire from "./pages/HamiltonVanHire";
import FurnitureTruckHireHamilton from "./pages/FurnitureTruckHireHamilton";
import FurnitureTruckHireAuckland from "./pages/FurnitureTruckHireAuckland";
import VanHire from "./pages/VanHire";
import CargoVanHire from "./pages/CargoVanHire";
import CargoVanHireAuckland from "./pages/CargoVanHireAuckland";
import ListYourVehicle from "./pages/ListYourVehicle";
import RegisterInterestEarn from "./pages/RegisterInterestEarn";

import TrailerHireHamilton from "./pages/TrailerHireHamilton";
import MovingTruckHireHamilton from "./pages/MovingTruckHireHamilton";
import TrailerHireAuckland from "./pages/TrailerHireAuckland";
import TrailerHireWellington from "./pages/TrailerHireWellington";
import TrailerHireChristchurch from "./pages/TrailerHireChristchurch";
import CheapTrailerHire from "./pages/CheapTrailerHire";
import MinibusHireWeddings from "./pages/MinibusHireWeddings";
import MinibusHireSportsTeams from "./pages/MinibusHireSportsTeams";
import MinibusAirportTransfers from "./pages/MinibusAirportTransfers";
import CarHireAucklandAirportFromAustralia from "./pages/CarHireAucklandAirportFromAustralia";
import CarHireChristchurchAirportFromAustralia from "./pages/CarHireChristchurchAirportFromAustralia";
import CarRentalChristchurchAirport from "./pages/CarRentalChristchurchAirport";
import CarHireNewZealandFromUK from "./pages/CarHireNewZealandFromUK";
import CarHireChristchurchFromUK from "./pages/CarHireChristchurchFromUK";
import CentralChristchurchTruckHire from "./pages/CentralChristchurchTruckHire";
import CentralChristchurchVanHire from "./pages/CentralChristchurchVanHire";
import ChristchurchMinibusHire from "./pages/ChristchurchMinibusHire";
import TwelveSeaterVanHireChristchurch from "./pages/TwelveSeaterVanHireChristchurch";
import TwelveSeaterVanHireWellington from "./pages/TwelveSeaterVanHireWellington";
import FourteenSeaterVanHireAuckland from "./pages/FourteenSeaterVanHireAuckland";
import HamiltonMinibusHire from "./pages/HamiltonMinibusHire";
import ChristchurchVanHire from "./pages/ChristchurchVanHire";
import AucklandVanHireHub from "./pages/AucklandVanHireHub";
import ChristchurchVanSubPage from "./pages/ChristchurchVanSubPage";
import { christchurchVanPages } from "./lib/christchurch-van-pages";
import CentralChristchurchCarHire from "./pages/CentralChristchurchCarHire";
import WestAucklandCarHire from "./pages/WestAucklandCarHire";
import LongTermCarHireAuckland from "./pages/LongTermCarHireAuckland";
import LongTermCarHireChristchurch from "./pages/LongTermCarHireChristchurch";
import HamiltonCarHire from "./pages/HamiltonCarHire";
import HamiltonHire from "./pages/HamiltonHire";
import EastAucklandHire from "./pages/EastAucklandHire";
import UteHireNZ from "./pages/UteHireNZ";
import PickupTruckRental from "./pages/PickupTruckRental";
import TipperTruckHire from "./pages/TipperTruckHire";
import TautlinerHire from "./pages/TautlinerHire";
import AucklandCarHire from "./pages/AucklandCarHire";
import ChristchurchCarHire from "./pages/ChristchurchCarHire";
import WellingtonCargoVanRentals from "./pages/WellingtonCargoVanRentals"; // Import the new Wellington Cargo Van Rentals page
import WestAucklandCargoVanRentals from "./pages/WestAucklandCargoVanRentals"; // Import the new West Auckland Cargo Van Rentals page
import AucklandAirportCargoVanRentals from "./pages/AucklandAirportCargoVanRentals"; // Import the new Auckland Airport Cargo Van Rentals page
import SouthAucklandCargoVanRentals from "./pages/SouthAucklandCargoVanRentals"; // Import the new South Auckland Cargo Van Rentals page
import CentralAucklandCargoVanRentals from "./pages/CentralAucklandCargoVanRentals"; // Import the new Central Auckland Cargo Van Rentals page
import PayWithKlarna from "./pages/PayWithKlarna";
import OnlineCheckIn from "./pages/OnlineCheckIn";
import NZSelfDriveHoliday from "./pages/NZSelfDriveHoliday";
import PriceGuide from "./pages/PriceGuide"; // Import the new Price Guide page
import PeopleMover from "./pages/PeopleMover";
import Airport from "./pages/Airport";
import AirportShuttle from "./pages/AirportShuttle";
import AirportDirections from "./pages/AirportDirections";
import AirportAuckland from "./pages/AirportAuckland";
import AirportChristchurch from "./pages/AirportChristchurch";
import AirportWellington from "./pages/AirportWellington";

import FAQ from "./pages/FAQ";
import Terms from "./pages/Terms";
import JumboTaxiLaunch from "./pages/JumboTaxiLaunch";
import Privacy from "./pages/Privacy";

import AppLayout from "./components/layout/AppLayout";
import { ScrollToTop } from "./components/layout/ScrollToTop";
import { PerformanceOptimizer } from "./components/PerformanceOptimizer";
import VanDetail from "./pages/VanDetail";

import SingleCabUteDieselDetail from "./pages/SingleCabUteDieselDetail";

import FleetCargoVans from "@/pages/FleetCargoVans";
import WinzQuotes from "./pages/WinzQuotes";
import CourierOperatorDeals from "./pages/CourierOperatorDeals";
import AucklandVanHire from "./pages/AucklandVanHire";
import AucklandMinibusHire from "./pages/AucklandMinibusHire";
import WellingtonMinibusHire from "./pages/WellingtonMinibusHire";
import WellingtonMinibusRentals from "./pages/WellingtonMinibusRentals";
import WellingtonMinibusHireCBD from "./pages/WellingtonMinibusHireCBD";
import FuelCalculator from "./pages/FuelCalculator";
import MovingCostCalculatorPage from "./pages/MovingCostCalculator";
import EmbedMovingCostCalculator from "./pages/EmbedMovingCostCalculator";
import BuyUsedVehicles from "./pages/BuyUsedVehicles";
import Unsubscribe from "./pages/Unsubscribe";
import VehiclePhotos from "./pages/VehiclePhotos";
import PhotoGallery from "./pages/PhotoGallery";
import Win from "./pages/Win";
import OneWayCarHire from "./pages/OneWayCarHire";
import OneWayRoutePage from "./pages/OneWayRoutePage";
import OneWayTruckHire from "./pages/OneWayTruckHire";
import OneWayVanHire from "./pages/OneWayVanHire";
import OneWayCommercialRoutePage from "./pages/OneWayCommercialRoutePage";
import WellingtonVanTruckSubPage from "./pages/WellingtonVanTruckSubPage";
import { wellingtonVanTruckPages } from "./lib/wellington-van-truck-pages";

const queryClient = new QueryClient();

const App = () => {
  

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <PerformanceOptimizer />
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <ScrollToTop />
            <AppLayout>
              <Routes>
                <Route path="/" element={
                  <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}>
                    {isBookingHost(window.location.hostname) ? <Navigate to={BOOKING_DASHBOARD} replace /> : <Index />}
                  </Suspense>
                } />
                <Route path="/about" element={<About />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/temporary-booking" element={<TemporaryBooking />} />
                <Route path="/admin/temporary-bookings" element={<ProtectedRoute><AdminTemporaryBookings /></ProtectedRoute>} />
                <Route path="/vehicles" element={TEMPORARY_BOOKINGS ? <TemporaryBooking /> : <Vehicles />} />
                <Route path="/vehicle/:id" element={<VehicleDetail />} />
                <Route path="/booking" element={<Booking />} />
                <Route path="/book-alternative" element={<BookAlternative />} />
                <Route path="/insurance-and-extras" element={<InsuranceAndExtrasSelection />} />
                <Route path="/customer-details" element={<CustomerDetails />} />
                <Route path="/payment-options" element={<PaymentOptions />} />
                <Route path="/payment" element={<Payment />} />
                <Route path="/complete-booking" element={<CompleteBooking />} />
                <Route path="/complete-booking/:reference" element={<CompleteBooking />} />
                <Route path="/payment-success" element={<PaymentSuccess />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/win" element={<Win />} />
                
                {/* Blog routes */}
                <Route path="/blog" element={<Blog />} />
                <Route path="/blog/wellington" element={<WellingtonBlog />} />
                <Route path="/blog/akaroa-day-trip-from-christchurch-car-hire-guide" element={<ChristchurchAkaroaDayTrip />} />
                <Route path="/blog/mt-hutt-ski-guide-awd-hire-christchurch" element={<ChristchurchMtHuttSkiGuide />} />
                <Route path="/blog/one-way-car-hire-christchurch-to-queenstown" element={<ChristchurchQueenstownOneWay />} />
                <Route path="/blog/hanmer-springs-weekend-from-christchurch-car-hire" element={<ChristchurchHanmerSprings />} />
                <Route path="/blog/moving-house-christchurch-truck-hire-guide" element={<ChristchurchMovingTruckGuide />} />
                <Route path="/blog/how-to-drive-moving-truck-christchurch" element={<ChristchurchDriveMovingTruck />} />
                <Route path="/blog/truck-hire-christchurch-to-rolleston-rangiora" element={<ChristchurchToRollestonRangiora />} />
                <Route path="/blog/driving-in-new-zealand-with-overseas-license" element={<DrivingNZOverseasLicense />} />
                <Route path="/blog/cost-of-moving-house-nz-2026" element={<CostOfMovingHouseNZ />} />
                <Route path="/blog/:slug" element={<BlogPost />} />
                
                {/* Admin Blog routes */}
                <Route path="/admin/blog" element={
                  <ProtectedRoute>
                    <AdminBlog />
                  </ProtectedRoute>
                } />
                <Route path="/admin/blog/new" element={
                  <ProtectedRoute>
                    <AdminBlogEditor />
                  </ProtectedRoute>
                } />
                <Route path="/admin/blog/edit/:id" element={
                  <ProtectedRoute>
                    <AdminBlogEditor />
                  </ProtectedRoute>
                } />
                <Route path="/admin/blog/import" element={
                  <ProtectedRoute>
                    <AdminBlogImport />
                  </ProtectedRoute>
                } />
                <Route path="/admin/vehicle-rates" element={
                  <ProtectedRoute>
                    <AdminVehicleRates />
                  </ProtectedRoute>
                } />
                <Route path="/admin/feedback" element={
                  <ProtectedRoute>
                    <AdminFeedback />
                  </ProtectedRoute>
                } />
          <Route path="/admin/bookings" element={
            <ProtectedRoute>
              <AdminBookings />
            </ProtectedRoute>
          } />
          <Route path="/admin/customers" element={
            <ProtectedRoute>
              <AdminCustomers />
            </ProtectedRoute>
          } />
          <Route path="/admin/rental-agreement" element={<RentalAgreement />} />
          <Route path="/ra" element={
            <ProtectedRoute>
              <AdminRentalAgreements />
            </ProtectedRoute>
           } />
          <Route path="/admin/import-bookings" element={
            <ProtectedRoute>
              <AdminBookingImport />
            </ProtectedRoute>
           } />
          <Route path="/admin/infringements" element={
            <ProtectedRoute>
              <AdminInfringements />
            </ProtectedRoute>
          } />
          <Route path="/admin/quote-reminders" element={
            <ProtectedRoute>
              <AdminQuoteReminders />
            </ProtectedRoute>
          } />
          <Route path="/admin/voice-calls" element={
            <ProtectedRoute>
              <AdminVoiceCalls />
            </ProtectedRoute>
          } />
          <Route path="/admin/search-events" element={
            <ProtectedRoute>
              <AdminSearchEvents />
            </ProtectedRoute>
          } />
          <Route path="/admin/broker-api" element={
            <ProtectedRoute>
              <AdminBrokerApi />
            </ProtectedRoute>
          } />
          <Route path="/broker-demo" element={<BrokerDemo />} />

          <Route path="/admin/vehicles" element={
            <ProtectedRoute>
              <AdminVehicles />
            </ProtectedRoute>
          } />
          <Route path="/admin/management" element={<ProtectedRoute><AdminBookingManagement /></ProtectedRoute>} />
          <Route path="/card-vault" element={<CardVault />} />
          <Route path="/admin/card-save-return" element={<ProtectedRoute><AdminBookingCardReturn /></ProtectedRoute>} />
          <Route path="/admin/reference-data" element={
            <ProtectedRoute>
              <AdminReferenceData />
            </ProtectedRoute>
          } />
          <Route path="/admin/groom-checklist" element={
            <ProtectedRoute>
              <GroomChecklist />
            </ProtectedRoute>
          } />
          <Route path="/admin/groom-checklists" element={
            <ProtectedRoute>
              <AdminGroomChecklists />
            </ProtectedRoute>
          } />
          <Route path="/staff" element={
            <ProtectedRoute>
              <StaffApp />
            </ProtectedRoute>
          } />
          <Route path="/admin/customer-documents" element={
            <ProtectedRoute>
              <AdminCustomerDocuments />
            </ProtectedRoute>
          } />
                
                {/* Auth routes */}
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={isBookingHost(window.location.hostname) ? <Navigate to="/login" replace /> : <Register />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/member-dashboard" element={
                  <ProtectedRoute>
                    <MemberDashboard />
                  </ProtectedRoute>
                } />
                
                {/* Keep existing routes */}
                <Route path="/pay-with-klarna" element={<PayWithKlarna />} />
                <Route path="/online-check-in" element={<OnlineCheckIn />} />
                <Route path="/nz-self-drive-holiday" element={<NZSelfDriveHoliday />} />
                <Route path="/price-guide" element={<PriceGuide />} />
                <Route path="/people-mover" element={<PeopleMover />} />
                <Route path="/hot-deals/mobil-fuel-discount" element={<MobilFuelDiscount />} />
                <Route path="/hot-deals/midweek-truck-van-discount" element={<MidweekTruckVanDiscount />} />
                <Route path="/hot-deals/courier-operator-deals" element={<CourierOperatorDeals />} />
                <Route path="/hot-deals" element={<HotDeals />} />
                <Route path="/car-rental-wellington-new-zealand" element={<CarRentalWellington />} />
                {Object.entries(wellingtonAliases).map(([path, to]) => (
                  <Route key={path} path={path} element={<WellingtonAliasRedirect to={to} />} />
                ))}
                <Route path="/car-rental-auckland-airport-new-zealand" element={<CarRentalAucklandAirport />} />
                <Route path="/auckland-airport-minibus-rentals-hire" element={<AucklandAirportMinibusRentals />} />
                <Route path="/auckland-airport-car-rentals" element={<AucklandAirportCarRentals />} />
                <Route path="/west-auckland-truck-rentals-hire" element={<WestAucklandTruckRentals />} />
                <Route path="/west-auckland-van-hire" element={<WestAucklandVanHire />} />
                <Route path="/auckland-truck-rentals-hire" element={<AucklandTruckRentals />} />
                <Route path="/moving-truck-hire-auckland" element={<MovingTruckHire />} />
                <Route path="/truck-hire" element={<TruckHire />} />
                <Route path="/one-way-car-hire" element={<OneWayCarHire />} />
                <Route path="/one-way-car-hire/:slug" element={<OneWayRoutePage />} />
                <Route path="/one-way-truck-hire" element={<OneWayTruckHire />} />
                <Route path="/one-way-truck-hire/:slug" element={<OneWayCommercialRoutePage variant="truck" />} />
                <Route path="/one-way-van-hire" element={<OneWayVanHire />} />
                <Route path="/one-way-van-hire/:slug" element={<OneWayCommercialRoutePage variant="van" />} />
                <Route path="/truck-hire-wellington" element={<WellingtonTruckRentals />} />
                <Route path="/truck-hire-christchurch" element={<ChristchurchTruckRentals />} />
                <Route path="/small-truck-hire-christchurch" element={<SmallTruckHireChristchurch />} />
                <Route path="/hamilton-truck-rentals-hire" element={<Navigate to="/truck-hire-hamilton" replace />} />
                <Route path="/truck-hire-hamilton" element={<HamiltonTruckRentals />} />
                <Route path="/hamilton-van-hire" element={<Navigate to="/van-hire-hamilton" replace />} />
                <Route path="/van-hire-hamilton" element={<HamiltonVanHire />} />
                <Route path="/furniture-truck-hire-hamilton" element={<FurnitureTruckHireHamilton />} />
                <Route path="/furniture-truck-hire-auckland" element={<FurnitureTruckHireAuckland />} />
                <Route path="/van-hire" element={<VanHire />} />
                <Route path="/cargo-van-hire" element={<CargoVanHire />} />
                <Route path="/cargo-van-hire-auckland" element={<CargoVanHireAuckland />} />
                <Route path="/list-your-vehicle" element={<ListYourVehicle />} />
                <Route path="/earn-from-your-van-or-truck" element={<RegisterInterestEarn />} />
                <Route path="/partner-with-us" element={<Navigate to="/list-your-vehicle" replace />} />

                <Route path="/trailer-hire-hamilton" element={<TrailerHireHamilton />} />
                <Route path="/trailer-hire-auckland" element={<TrailerHireAuckland />} />
                <Route path="/car-hire-auckland-airport-from-australia" element={<CarHireAucklandAirportFromAustralia />} />
                <Route path="/car-hire-christchurch-airport-from-australia" element={<CarHireChristchurchAirportFromAustralia />} />
                <Route path="/car-hire-new-zealand-from-uk" element={<CarHireNewZealandFromUK />} />
                <Route path="/car-hire-christchurch-from-uk" element={<CarHireChristchurchFromUK />} />
                <Route path="/car-rental-christchurch-airport" element={<CarRentalChristchurchAirport />} />
                <Route path="/trailer-hire-wellington" element={<TrailerHireWellington />} />
                <Route path="/trailer-hire-christchurch" element={<TrailerHireChristchurch />} />
                <Route path="/cheap-trailer-hire" element={<CheapTrailerHire />} />
                <Route path="/moving-truck-hire-hamilton" element={<MovingTruckHireHamilton />} />
                <Route path="/van-hire-christchurch" element={<ChristchurchVanHire />} />
                {christchurchVanPages.map((p) => (
                  <Route key={p.path} path={p.path} element={<ChristchurchVanSubPage page={p} />} />
                ))}
                {wellingtonVanTruckPages.map((p) => (
                  <Route key={p.path} path={p.path} element={<WellingtonVanTruckSubPage page={p} />} />
                ))}
                <Route path="/car-hire-hamilton" element={<HamiltonCarHire />} />
                <Route path="/vehicle-hire-hamilton" element={<HamiltonHire />} />
                <Route path="/car-van-hire-east-auckland" element={<EastAucklandHire />} />
                <Route path="/car-hire-auckland" element={<AucklandCarHire />} />
                <Route path="/car-hire-christchurch" element={<ChristchurchCarHire />} />
                <Route path="/ute-hire" element={<UteHireNZ />} />
                <Route path="/pickup-truck-rental" element={<PickupTruckRental />} />
                <Route path="/tipper-truck-hire" element={<TipperTruckHire />} />
                <Route path="/tautliner-hire" element={<TautlinerHire />} />
                <Route path="/moving-truck-rental" element={<Navigate to="/truck-hire" replace />} />
                <Route path="/central-christchurch-truck-hire" element={<CentralChristchurchTruckHire />} />
                <Route path="/central-christchurch-van-hire" element={<CentralChristchurchVanHire />} />
                <Route path="/central-christchurch-car-hire" element={<CentralChristchurchCarHire />} />
                <Route path="/west-auckland-car-hire" element={<WestAucklandCarHire />} />
                <Route path="/long-term-car-hire-auckland" element={<LongTermCarHireAuckland />} />
                <Route path="/long-term-car-hire-christchurch" element={<LongTermCarHireChristchurch />} />
                <Route path="/christchurch-minibus-hire" element={<ChristchurchMinibusHire />} />
                <Route path="/12-seater-van-hire-christchurch" element={<TwelveSeaterVanHireChristchurch />} />
                <Route path="/hamilton-minibus-hire" element={<HamiltonMinibusHire />} />
                <Route path="/van-hire-wellington" element={<WellingtonCargoVanRentals />} />
                <Route path="/west-auckland-cargo-van-rentals-hire" element={<WestAucklandCargoVanRentals />} />
                <Route path="/south-auckland-cargo-van-rentals-hire" element={<SouthAucklandCargoVanRentals />} />
                <Route path="/central-auckland-cargo-van-rentals-hire" element={<CentralAucklandCargoVanRentals />} />
                <Route path="/auckland-airport-cargo-van-rentals-hire" element={<AucklandAirportCargoVanRentals />} />

                <Route path="/fleet" element={<Fleet />}>
                  <Route path="cars" element={<FleetCars />} />
                  <Route path="cars/premium-seven-seat-suv" element={<PremiumSevenSeatSUVDetail />} />
                  <Route path="cars/premium-2wd-suv" element={<Premium2WDSUVDetail />} />
                  <Route path="cars/premium-compact-suv" element={<PremiumCompactSUVDetail />} />
                  <Route path="cars/premium-awd-suv" element={<PremiumAWDSUVDetail />} />
                  <Route path="cars/premium-economy" element={<PremiumEconomyDetail />} />
                  <Route path="cars/premium-midsize" element={<PremiumMidsizeDetail />} />
                  <Route path="cars/premium-economy-wagon" element={<PremiumEconomyWagonDetail />} />
                  <Route path="vans" element={<FleetVans />} />
                  <Route path="vans/:vanId" element={<VanDetail />} />
                  <Route path="vans/premium-van" element={<PremiumVanDetail />} /> 
                  <Route path="vans/standard-van" element={<StandardVanDetail />} />
                  <Route path="vans/standard-rear-seat-van" element={<StandardRearSeatVanDetail />} />
                  <Route path="vans/jumbo-van" element={<JumboVanDetail />} />
                  <Route path="utes" element={<FleetUtes />} />
                  <Route path="utes/single-cab-ute-petrol" element={<SingleCabUteDetail />} />
                  <Route path="utes/single-cab-ute-diesel" element={<SingleCabUteDieselDetail />} />
                  <Route path="utes/premium-double-cab-ute" element={<PremiumDoubleCabUteDetail />} />
                  <Route path="trucks" element={<FleetTrucks />} />
                  <Route path="trucks/2-tonne-box-9m3" element={<TwoTonneBoxTruckDetail />} />
                  <Route path="trucks/2-tonne-box-12m3" element={<TwoTonneBox12m3Detail />} />
                  <Route path="trucks/2-tonne-box-12m3-tail" element={<TwoTonneBoxTailLiftDetail />} /> 
                  <Route path="trucks/2-tonne-tipper" element={<TwoTonneTipperDetail />} />
                  <Route path="trucks/2-tonne-box-16m3" element={<TwoTonneBox16m3Detail />} />
                  <Route path="trucks/3-tonne-box-18m3" element={<ThreeTonneBoxTailLiftDetail />} />
                  <Route path="trucks/3-tonne-box-19m3" element={<ThreeTonneBox19m3Detail />} /> 
                  <Route path="minibus" element={<FleetMinibuses />} />
                  <Route path="minibus/12-seat-minibus" element={<TwelveSeaterMinibusDetail />} />
                  <Route path="minibus/10-seat-minibus" element={<TenSeaterMinibusDetail />} />
                  <Route path="minibus/premium-12-seat-minibus" element={<Premium12SeatMinibusDetail />} /> {/* Premium 12-Seat Minibus route */}
                  <Route path="trailers" element={<FleetTrailers />} />
                  <Route path="trailers/cage-trailer" element={<CagedTrailerDetail />} />
                  <Route path="trailers/luggage-trailer" element={<LuggageTrailerDetail />} />
                  <Route path="trailers/car-transporter" element={<CarTransporterTrailerDetail />} />
                  <Route path="accessories" element={<FleetAccessories />} />
                  <Route path="accessories/child-seat" element={<ChildSeatDetail />} />
                  <Route path="accessories/booster-seat" element={<BoosterSeatDetail />} />
                  <Route path="accessories/pallet-jack" element={<PalletJackDetail />} />
                  <Route path="accessories/straps-ratchet" element={<StrapsRatchetDetail />} />
                  <Route path="accessories/hand-trolley" element={<HandTrolleyDetail />} />
                  <Route path="accessories/large-hand-trolley" element={<LargeHandTrolleyDetail />} />
                </Route>
                
                <Route path="/fleet/cargo-vans" element={<FleetCargoVans />} />
                
                {/* ... keep existing code (airport routes) */}
                <Route path="/airport" element={<Airport />} />
                <Route path="/airport/shuttle" element={<AirportShuttle />} />
                <Route path="/airport/directions" element={<AirportDirections />} />
                <Route path="/airport/auckland" element={<AirportAuckland />} />
                <Route path="/airport/christchurch" element={<AirportChristchurch />} />
                <Route path="/airport/wellington" element={<AirportWellington />} />
                
                <Route path="/contact/auckland" element={<ContactAuckland />} />
                <Route path="/contact/auckland-airport" element={<ContactAucklandAirport />} />
                <Route path="/contact/wellington" element={<ContactWellington />} />
                <Route path="/contact/christchurch" element={<ContactChristchurch />} />
                <Route path="/contact/christchurch-central" element={<ContactChristchurchCentral />} />
                <Route path="/contact/hamilton" element={<ContactHamilton />} />
                <Route path="/contact/mt-wellington" element={<ContactMtWellington />} />
                <Route path="/contact/new-plymouth" element={<ContactNewPlymouth />} />
                <Route path="/winz-quotes" element={<WinzQuotes />} />
                <Route path="/12-seater-van-hire-auckland" element={<AucklandVanHire />} />
                <Route path="/14-seater-van-hire-auckland" element={<FourteenSeaterVanHireAuckland />} />
                <Route path="/12-seater-van-hire-wellington" element={<TwelveSeaterVanHireWellington />} />
                <Route path="/van-hire-auckland" element={<AucklandVanHireHub />} />
                <Route path="/wedding-minibus-hire" element={<MinibusHireWeddings />} />
                <Route path="/sports-team-minibus-hire" element={<MinibusHireSportsTeams />} />
                <Route path="/airport-transfer-minibus-hire" element={<MinibusAirportTransfers />} />
                <Route path="/auckland-minibus-hire" element={<AucklandMinibusHire />} />
                <Route path="/minibus-hire-auckland" element={<AucklandMinibusHire />} />
                <Route path="/wellington-10-12-seat-van-minibus-rental" element={<WellingtonMinibusHire />} />
                <Route path="/wellington-minibus-hire" element={<WellingtonMinibusHire />} />
                <Route path="/minibus-hire-wellington" element={<WellingtonMinibusRentals />} />
                <Route path="/wellington-minibus-hire-cbd" element={<WellingtonMinibusHireCBD />} />
                <Route path="/fuel-calculator" element={<FuelCalculator />} />
                <Route path="/moving-cost-calculator" element={<MovingCostCalculatorPage />} />
                <Route path="/embed/moving-cost-calculator" element={<EmbedMovingCostCalculator />} />
                <Route path="/buy-used-vehicles" element={<BuyUsedVehicles />} />
                
                <Route path="/jumbo-taxi-launch" element={<JumboTaxiLaunch />} />
                <Route path="/photos" element={<VehiclePhotos />} />
                <Route path="/photo-gallery" element={
                  <ProtectedRoute>
                    <PhotoGallery />
                  </ProtectedRoute>
                } />
                <Route path="/unsubscribe" element={<Unsubscribe />} />
                <Route path="/faq" element={<FAQ />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </AppLayout>
          </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
