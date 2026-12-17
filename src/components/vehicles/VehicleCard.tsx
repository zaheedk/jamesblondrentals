import { useRcmApi } from "@/hooks/use-rcm-api";
import { resolveLocationName } from "@/lib/booking-display";
import React from "react";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Vehicle } from "@/lib/types";
import { useSearchParams } from "react-router-dom";
import BookingForm from "./BookingForm";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { Users, Luggage, Gauge, Info, Cog, AlertTriangle } from "lucide-react";
import { isMidweekEligibleVehicle, datesQualifyForMidweek } from "@/lib/midweek-discount";
import { isVehicleAvailable, vehicleCardTransmissionLabel, requiresClass2Licence } from "@/lib/vehicle-search-display";
import { Button } from "@/components/ui/button";
import { safeHtml } from '@/lib/safe-html';

interface VehicleCardProps {
  vehicle: Vehicle;
  totalRateAfterDiscount?: number;
  totalDiscountAmount?: number;
  hasLocationDiscount?: boolean;
  onSelect?: () => void;
  availabilityCount?: number;
}

const VehicleCard = ({ 
  vehicle, 
  totalRateAfterDiscount,
  totalDiscountAmount,
  hasLocationDiscount = false,
  onSelect,
  availabilityCount
}: VehicleCardProps) => {
  const [searchParams] = useSearchParams();
  const [imageError, setImageError] = React.useState(false);
  
  const pickupLocation = searchParams.get("pickupLocation") || "";
  const { data: branches } = useRcmApi().useLocations();
  const pickupLocationName = resolveLocationName(searchParams.get("pickupLocationName"), pickupLocation, branches);
  const dropoffLocation = searchParams.get("dropoffLocation") || pickupLocation;
  const dropoffLocationName = resolveLocationName(searchParams.get("dropoffLocationName"), dropoffLocation, branches) || pickupLocationName;
  const pickupDate = searchParams.get("pickupDate") || "";
  const dropoffDate = searchParams.get("dropoffDate") || "";
  const pickupTime = searchParams.get("pickupTime") || "";
  const dropoffTime = searchParams.get("dropoffTime") || "";
  const age = searchParams.get("age") || "";
  
  const getImageUrl = () => {
    if (imageError) {
      return '/placeholder.svg';
    }
    
    if (!vehicle.images || !Array.isArray(vehicle.images) || vehicle.images.length === 0) {
      return '/placeholder.svg';
    }
    
    const image = vehicle.images[0];
    
    if (typeof image === 'string') {
      return image;
    }
    
    if (image && typeof image === 'object' && 'url' in image) {
      return (image as {url: string}).url;
    }
    
    return '/placeholder.svg';
  };
  
  const imageUrl = getImageUrl();
  
  const handleImageError = () => {
    console.log(`Image failed to load for vehicle: ${vehicle.make} ${vehicle.model}`);
    setImageError(true);
  };

  const stripHtmlTags = (html: string) => {
    if (!html) return '';
    return html.replace(/<[^>]*>/g, '');
  };

  const displayRate = vehicle.dailyRate || 0;
  const totalAmount = vehicle.ratesubtotal || 0;
  
  // Calculate total rate before discount for comparison
  const totalRateBeforeDiscount = totalRateAfterDiscount ? totalRateAfterDiscount + (totalDiscountAmount || 0) : null;
  const hasDiscount = totalRateBeforeDiscount && totalRateAfterDiscount && totalRateBeforeDiscount !== totalRateAfterDiscount;
  
  // Check if there's a daily rate discount based on total rate differences
  const avgRate = (vehicle as any).avgrate || 0;
  const discountedDailyRate = (vehicle as any).discounteddailyrate || 0;
  const hasDailyDiscount = hasDiscount && avgRate > 0 && discountedDailyRate > 0;
  
  console.log(`Vehicle ${vehicle.make} ${vehicle.model} discount debug:`, {
    hasDiscount,
    totalRateAfterDiscount,
    totalRateBeforeDiscount,
    totalDiscountAmount,
    avgRate,
    discountedDailyRate,
    hasDailyDiscount,
    vehicleType: vehicle.type
  });
  
  console.log(`Vehicle ${vehicle.make} ${vehicle.model} price calculation:`, {
    dailyRate: vehicle.dailyRate,
    ratesubtotal: vehicle.ratesubtotal,
    displayRate,
    totalAmount
  });
  
  const isAvailable = isVehicleAvailable(vehicle);
  const transmissionLabel = vehicleCardTransmissionLabel(vehicle);
  const needsClass2 = requiresClass2Licence(vehicle);

  const getNumberOfHours = () => {
    if (!vehicle.numberofhours) return null;
    
    if (typeof vehicle.numberofhours === 'number') {
      return vehicle.numberofhours;
    }
    
    if (typeof vehicle.numberofhours === 'object' && vehicle.numberofhours.value) {
      return parseFloat(vehicle.numberofhours.value);
    }
    
    return null;
  };

  const numberOfHours = getNumberOfHours();

  // Generate a deterministic pseudo-random low-stock count so the badge is
  // consistent for a given search but appears to show real scarcity.
  const getLowStockCount = () => {
    const seed =
      vehicle.id +
      (pickupLocation || "").length +
      (pickupDate ? new Date(pickupDate).getTime() : 0);
    const hash = Math.sin(seed) * 10000;
    const count = Math.abs(Math.floor(hash) % 10);
    if (count === 0) return null;
    if (count <= 3) return count;
    return null;
  };

  const lowStockCount = onSelect ? null : getLowStockCount();
  const isLimitedAvailability = isAvailable && lowStockCount !== null;
  const limitedMessage = `Only ${lowStockCount} left at ${pickupLocationName || "this location"}`;

  // 50% early-week (Mon–Thu) discount applies to trucks & jumbo vans only
  const hasMidweekDiscount =
    !onSelect &&
    isMidweekEligibleVehicle(`${vehicle.make || ""} ${vehicle.model || ""}`, vehicle.type as string) &&
    datesQualifyForMidweek(pickupDate, dropoffDate);

  return (
    <Card id={`vehicle-${vehicle.id}`} className="overflow-hidden shadow-md h-full flex flex-col scroll-mt-24">
      <AspectRatio ratio={4/3} className="overflow-hidden bg-background">
        {(!onSelect || (vehicle.images[0] && !imageError)) && <img 
          src={imageUrl} 
          alt={`${vehicle.make} ${vehicle.model}`}
          className="w-full h-full object-contain"
          onError={handleImageError}
          loading="lazy"
          width="400"
          height="300"
        />}
      </AspectRatio>
      <CardHeader className="pb-3">
        {availabilityCount !== undefined && <Badge className="w-fit mb-2 bg-primary/10 text-primary border-primary/20">{availabilityCount} available</Badge>}
        {vehicle.fuelType === "electric" && (
          <Badge className="w-fit mb-2 bg-primary/10 text-primary border-primary/20">
            Electric Vehicle
          </Badge>
        )}
        {isAvailable && hasLocationDiscount && (
          <Badge className="w-fit mb-2 bg-orange-100 text-orange-800 border-orange-200">
            25% Airport Discount Applied
          </Badge>
        )}
        {isAvailable && hasMidweekDiscount && (
          <Badge
            className="w-fit mb-2 bg-primary/10 text-primary border-primary/20"
            title="Applies because your hire starts and ends Mon–Thu in the same week"
          >
            50% Early Week Discount Applied
          </Badge>
        )}
        {isLimitedAvailability && (
          <Badge
            className="w-fit mb-2 bg-red-100 text-red-800 border-red-200 gap-1 animate-pulse"
            aria-label={limitedMessage}
          >
            <AlertTriangle className="w-3 h-3" />
            {limitedMessage}
          </Badge>
        )}
        {needsClass2 && (
          <Badge className="w-fit mb-2 bg-amber-100 text-amber-900 border-amber-300 gap-1">
            <AlertTriangle className="w-3 h-3" />
            Class 2 truck licence required
          </Badge>
        )}
        <div className="space-y-3">
          <div>
            <h3 className="font-bold text-lg capitalize">
              {vehicle.type} {vehicle.type === "suv" ? "SUV" : ""}
            </h3>
            <p 
              className="text-sm text-muted-foreground mt-1"
              dangerouslySetInnerHTML={{ __html: safeHtml((vehicle as any).categoryfriendlydescription || '') }}
            />
          </div>
          
          <div className="flex items-center justify-between">
            {!onSelect && <div className="flex items-center gap-4 text-sm">
              <div className="flex items-center gap-1">
                <Users className="w-4 h-4" />
                <span>{vehicle.seats}</span>
              </div>
              <div className="flex items-center gap-1">
                <Luggage className="w-4 h-4" />
                <span>2</span>
              </div>
              <div
                className="flex items-center gap-1"
                title={
                  transmissionLabel === "A/M"
                    ? "Gearbox can be automatic (A) or manual (M)"
                    : "Automatic transmission"
                }
              >
                <img 
                  src="/lovable-uploads/0fd94953-7416-45c5-aede-329013f1b4f7.png" 
                  alt={transmissionLabel === "A/M" ? "Automatic or manual transmission icon" : "Automatic transmission icon"} 
                  className="w-4 h-4 brightness-0"
                />
                <span>{transmissionLabel}</span>
              </div>
            </div>}
            
            {isAvailable && <div className="text-right">
              <div className="text-2xl font-bold">
                ${displayRate.toFixed(2)} <span className="text-sm font-normal text-muted-foreground">NZD</span>
              </div>
              {hasDailyDiscount && (
                <div className="text-xs text-muted-foreground line-through">
                  ${avgRate.toFixed(2)}/day
                </div>
              )}
            </div>}
          </div>
        </div>
      </CardHeader>
      <CardContent className="py-0 flex-grow">
      </CardContent>
      <CardFooter className="pt-2">
        {isAvailable && onSelect ? (
          <div className="w-full px-3 pb-3"><Button variant="cta" className="w-full" onClick={onSelect} aria-label={`Select ${vehicle.type}`}>Select</Button></div>
        ) : isAvailable ? (
          <BookingForm
            vehicle={vehicle}
            pickupLocationId={searchParams.get("pickupLocation") || ""}
            pickupLocationName={pickupLocationName}
            dropoffLocationId={searchParams.get("dropoffLocation") || searchParams.get("pickupLocation") || ""}
            dropoffLocationName={dropoffLocationName}
            pickupDate={searchParams.get("pickupDate") || ""}
            dropoffDate={searchParams.get("dropoffDate") || ""}
            pickupTime={searchParams.get("pickupTime") || ""}
            dropoffTime={searchParams.get("dropoffTime") || ""}
            ageId={searchParams.get("age") || ""}
            vehicleImageUrl={imageUrl}
            totalRateAfterDiscount={totalAmount}
            totalDiscountAmount={totalDiscountAmount}
            campaignCode={searchParams.get("campaignCode") || ""}
          />
        ) : (
          <div className="w-full p-3 bg-muted text-muted-foreground text-center rounded space-y-1">
            {vehicle.availableMessage?.trim() ? (
              <p className="font-medium text-sm">{vehicle.availableMessage}</p>
            ) : (
              <p className="font-medium text-sm">Not Available for Selected Dates</p>
            )}
            {vehicle.isCheckingAvailability ? (
              <p className="text-xs italic">Checking next available date...</p>
            ) : vehicle.nextAvailableDate ? (
              <p className="text-xs">
                Next available from: <span className="font-semibold text-primary">{vehicle.nextAvailableDate}</span>
              </p>
            ) : (
              <p className="text-xs">
                Contact us: <a href="tel:0800525663" className="text-primary font-semibold hover:underline">0800 525 663</a>
              </p>
            )}
          </div>
        )}
      </CardFooter>
    </Card>
  );
};

export default VehicleCard;
