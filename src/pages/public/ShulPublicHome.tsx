import { useOutletContext, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { HeroSection } from "@/components/public/HeroSection";
import { FeatureCards } from "@/components/public/FeatureCards";
import { LocationSection } from "@/components/public/LocationSection";
import ShulSchedulePage from "./ShulSchedulePage";
import ShulDonatePage from "./ShulDonatePage";
import ShulFormsPage from "./ShulFormsPage";

interface ShulContext {
  shul: {
    id: string;
    name: string;
    slug: string;
    logo_url: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    zip: string | null;
    phone: string | null;
    email: string | null;
    settings: any;
  };
}

export default function ShulPublicHome() {
  const { shul } = useOutletContext<ShulContext>();
  const location = useLocation();

  const settings = shul.settings || {};
  const publicPages = settings.publicPages || {};
  const tagline = settings.tagline || "A Place of Prayer & Community";

  // Check which features are enabled
  const donationsEnabled = publicPages.enableDonations !== false;
  const membershipEnabled = publicPages.enableMembership === true;

  // Handle hash scrolling on mount or hash change
  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace('#', '');
      const element = document.getElementById(id);
      if (element) {
        setTimeout(() => {
          element.scrollIntoView({ behavior: 'smooth' });
        }, 100);
      }
    }
  }, [location]);

  return (
    <div className="relative">
      {/* Hero Section */}
      <div id="home">
        <HeroSection
          shulName={shul.name}
          tagline={tagline}
          slug={shul.slug}
          donationsEnabled={donationsEnabled}
        />
      </div>

      {/* Feature Cards */}
      <FeatureCards
        slug={shul.slug}
        donationsEnabled={donationsEnabled}
        membershipEnabled={membershipEnabled}
      />

      {/* Schedule Section */}
      <section id="schedule" className="bg-muted/30 border-y border-border/50 scroll-mt-16">
        <ShulSchedulePage />
      </section>

      {/* Donate Section */}
      {donationsEnabled && (
        <section id="donate" className="bg-background border-b border-border/50 scroll-mt-16">
          <ShulDonatePage />
        </section>
      )}

      {/* Forms Section */}
      <section id="forms" className="bg-muted/30 border-b border-border/50 scroll-mt-16">
        <ShulFormsPage />
      </section>

      {/* Location Section */}
      <LocationSection
        address={shul.address}
        city={shul.city}
        state={shul.state}
        zip={shul.zip}
        phone={shul.phone}
        email={shul.email}
        mapsUrl={settings.google_maps_url}
      />
    </div>
  );
}
