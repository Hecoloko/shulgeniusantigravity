import { useOutletContext } from "react-router-dom";
import { HeroSection } from "@/components/public/HeroSection";
import { FeatureCards } from "@/components/public/FeatureCards";
import { LocationSection } from "@/components/public/LocationSection";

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
  
  const settings = shul.settings || {};
  const publicPages = settings.publicPages || {};
  const tagline = settings.tagline || "A Place of Prayer & Community";

  // Check which features are enabled
  const donationsEnabled = publicPages.enableDonations !== false;
  const membershipEnabled = publicPages.enableMembership === true;

  return (
    <div className="relative">
      {/* Hero Section */}
      <HeroSection
        shulName={shul.name}
        tagline={tagline}
        slug={shul.slug}
        donationsEnabled={donationsEnabled}
      />

      {/* Feature Cards */}
      <FeatureCards
        slug={shul.slug}
        donationsEnabled={donationsEnabled}
        membershipEnabled={membershipEnabled}
      />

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
