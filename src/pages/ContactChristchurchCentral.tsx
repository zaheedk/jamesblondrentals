import BranchDetails from '@/components/BranchDetails';

import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Phone, Mail, Facebook, Clock } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import ContactForm from '@/components/ContactForm';
import PageSEO from '@/components/PageSEO';
import JsonLd from '@/components/JsonLd';
import { bookingHowTo, pickupHowTo } from '@/seo/howToJsonLd';


const ContactChristchurchCentral = () => {
  return (
    <div className="container mx-auto px-4 py-12">
    <PageSEO title="James Blond Rentals Christchurch Central | Truck, Van & Car Hire in Waltham" description="James Blond Rentals Christchurch Central, 515 Moorhouse Avenue, Waltham. Truck, van, car and 12-seater hire. Open 7 days, 8am to 5pm. Phone 0800 525 663." canonical="/contact/christchurch-central" />
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "AutoRental",
        name: "James Blond Rentals — Christchurch Central",
        url: "https://www.jamesblond.co.nz/contact/christchurch-central",
        telephone: "+64800525663",
        email: "christchurch@jamesblond.co.nz",
        priceRange: "$$",
        address: {
          "@type": "PostalAddress",
          streetAddress: "515 Moorhouse Avenue",
          addressLocality: "Waltham",
          addressRegion: "Christchurch",
          postalCode: "8011",
          addressCountry: "NZ",
        },
        geo: {
          "@type": "GeoCoordinates",
          latitude: "-43.5400",
          longitude: "172.6478",
        },
        openingHours: "Mo-Su 08:00-17:00",
        areaServed: {
          "@type": "City",
          name: "Christchurch",
        },
      }}
    />
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: "What do I need to bring when collecting my rental vehicle?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "You need a full, valid driver's licence (in English or with an approved translation) and a credit or debit card for the bond. Prepaid cards are not accepted.",
            },
          },
          {
            "@type": "Question",
            name: "What is the minimum age to rent a vehicle?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "You must be at least 21 years old to rent a vehicle with James Blond Rentals. Additional ID may be requested at pickup.",
            },
          },
          {
            "@type": "Question",
            name: "Can I pick up or drop off my rental outside opening hours?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "After-hours pickup and drop-off are available only at our airport locations, by prior arrangement. Our Christchurch Central city branch operates during opening hours only.",
            },
          },
          {
            "@type": "Question",
            name: "Is insurance included in the rental price?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Basic cover is included, and you can upgrade to Premium or Ultimate cover at checkout for reduced excess and extra protection.",
            },
          },
          {
            "@type": "Question",
            name: "Do you require a bond or security deposit?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Yes, a pre-authorisation hold is placed on your card at pickup. The amount varies by vehicle type and insurance option selected.",
            },
          },
        ],
      }}
    />
    <JsonLd data={bookingHowTo("https://www.jamesblond.co.nz/contact/christchurch-central")} />
    <JsonLd data={pickupHowTo({ pageUrl: "https://www.jamesblond.co.nz/contact/christchurch-central", locationName: "Christchurch Central", address: "515 Moorhouse Avenue, Waltham, Christchurch", isAirport: false })} />
      <h1 className="text-4xl font-bold mb-8 text-center">Christchurch Central Branch</h1>
      <p className="text-center text-muted-foreground mb-8 max-w-2xl mx-auto">
        Looking for a rental vehicle? <Link to="/car-hire-christchurch" className="text-primary hover:underline font-medium">Explore our Christchurch car hire range</Link> — cars, SUVs, vans and trucks.
      </p>
      <p className="text-center text-gray-600 mb-8 max-w-2xl mx-auto">
        Moving house from the central city? See our <Link to="/truck-hire-christchurch" className="text-primary hover:underline font-medium">truck hire Christchurch</Link> options — 2-tonne and 3-tonne moving trucks. Car licence for 2-tonne models. All our trucks up to 18m³ — including the 16m³ and 18m³ 3-tonne models — can be driven on a standard Class 1 car licence. Only the 19–20m³ truck requires a Class 2 licence.
      </p>
      
      <div className="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto">
        {/* Contact Information */}
        <Card>
          <CardContent className="p-6">
            <h2 className="text-2xl font-semibold mb-6">Contact Information</h2>
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 mt-1 text-primary" />
                <div>
                  <p className="font-medium">Address:</p>
                  <p>515 Moorhouse Avenue</p>
                  <p>Waltham</p>
                  <p>Christchurch 8011</p>
                  <p>New Zealand</p>
                </div>
              </div>
              
              <div className="flex items-center gap-3">
                <Phone className="w-5 h-5 text-primary" />
                <div>
                  <p className="font-medium">Phone:</p>
                  <a href="tel:0800525663" className="hover:text-primary">0800 525 663</a>
                </div>
              </div>
              
              <div className="flex items-center gap-3">
                <Mail className="w-5 h-5 text-primary" />
                <div>
                  <p className="font-medium">Email:</p>
                  <a href="mailto:christchurch@jamesblond.co.nz" className="hover:text-primary">
                    christchurch@jamesblond.co.nz
                  </a>
                </div>
              </div>
              
              <div className="flex items-center gap-3">
                <Facebook className="w-5 h-5 text-primary" />
                <div>
                  <p className="font-medium">Facebook:</p>
                  <a 
                    href="https://www.facebook.com/jamesblondrentals" 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    className="hover:text-primary"
                  >
                    James Blond Christchurch
                  </a>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Opening Hours */}
        <Card>
          <CardContent className="p-6">
            <h2 className="text-2xl font-semibold mb-6">Opening Hours</h2>
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="font-medium">Monday - Sunday:</span>
                <span>8:00 AM - 5:00 PM</span>
              </div>
              <div className="mt-4 text-sm text-muted-foreground">
                <p>After-hours pickup and drop-off are available at airport locations only, by prior arrangement.</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Contact Form */}
      <div className="max-w-2xl mx-auto mb-12">
        <ContactForm />
      </div>

      {/* Map */}
      <div className="mt-12 max-w-5xl mx-auto">
        <Card>
          <CardContent className="p-6">
            <h2 className="text-2xl font-semibold mb-6">Location</h2>
            <div className="aspect-video">
              <iframe 
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d2891.5!2d172.6478!3d-43.5400!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x6d318a3a8b7b1b1b%3A0x1!2s515%20Moorhouse%20Avenue%2C%20Waltham%2C%20Christchurch%208011!5e0!3m2!1sen!2snz"
                className="w-full h-full border-0"
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                title="James Blond Christchurch Central Location"
              ></iframe>
            </div>
          </CardContent>
        </Card>
      </div>
      <BranchDetails path="/contact/christchurch-central" />
    </div>
  );
};

export default ContactChristchurchCentral;
