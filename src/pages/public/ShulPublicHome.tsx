import { useOutletContext, Link } from "react-router-dom";
import { Calendar, Heart, MapPin, Phone, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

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
  const heroImage = settings.hero_image_url || "https://images.unsplash.com/photo-1519677584237-752f8853252e?w=1920&q=80";
  const tagline = settings.tagline || "Welcome to our community";

  const fullAddress = [shul.address, shul.city, shul.state, shul.zip].filter(Boolean).join(", ");
  const mapsUrl = settings.google_maps_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`;

  // Check which features are enabled - donations default to true (anyone can donate)
  const donationsEnabled = publicPages.enableDonations !== false;
  const membershipEnabled = publicPages.enableMembership === true;

  // Build quick links based on enabled features
  const quickLinks = [
    {
      to: `/s/${shul.slug}/schedule`,
      icon: Calendar,
      title: "Davening Schedule",
      description: "View our minyan times and zmanim",
      iconColor: "text-primary",
      show: true, // Always show schedule
    },
    {
      to: `/s/${shul.slug}/donate`,
      icon: Heart,
      title: "Donate",
      description: "Support our shul with a donation",
      iconColor: "text-accent",
      show: donationsEnabled,
    },
    {
      to: `/s/${shul.slug}/login`,
      icon: MapPin,
      title: "Member Portal",
      description: "Access your account and balances",
      iconColor: "text-primary",
      show: membershipEnabled,
    },
  ].filter(link => link.show);

  // Determine grid columns based on number of visible links
  const gridCols = quickLinks.length === 1 
    ? "md:grid-cols-1 max-w-md mx-auto" 
    : quickLinks.length === 2 
    ? "md:grid-cols-2 max-w-2xl mx-auto" 
    : "md:grid-cols-3";

  return (
    <div>
      {/* Hero Section */}
      <section 
        className="relative h-[60vh] min-h-[400px] flex items-center justify-center bg-cover bg-center"
        style={{ backgroundImage: `url(${heroImage})` }}
      >
        <div className="absolute inset-0 bg-primary/70" />
        <div className="relative z-10 text-center text-primary-foreground px-4">
          <h1 className="text-4xl md:text-6xl font-bold mb-4 drop-shadow-lg">
            WELCOME TO
          </h1>
          <h2 className="text-3xl md:text-5xl font-bold mb-6 drop-shadow-lg text-accent">
            {shul.name.toUpperCase()}
          </h2>
          <p className="text-xl md:text-2xl mb-8 opacity-90">{tagline}</p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to={`/s/${shul.slug}/schedule`}>
              <Button size="lg" variant="secondary" className="w-full sm:w-auto">
                <Calendar className="h-5 w-5 mr-2" />
                View Schedule
              </Button>
            </Link>
            {donationsEnabled && (
              <Link to={`/s/${shul.slug}/donate`}>
                <Button size="lg" className="w-full sm:w-auto bg-accent hover:bg-accent/90 text-accent-foreground">
                  <Heart className="h-5 w-5 mr-2" />
                  Make a Donation
                </Button>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Quick Links */}
      <section className="py-12 bg-background">
        <div className="container mx-auto px-4">
          <div className={`grid grid-cols-1 ${gridCols} gap-6`}>
            {quickLinks.map((link) => (
              <Link key={link.to} to={link.to}>
                <Card className="h-full hover:shadow-lg transition-shadow cursor-pointer group">
                  <CardContent className="p-6 text-center">
                    <link.icon className={`h-12 w-12 mx-auto mb-4 ${link.iconColor} group-hover:scale-110 transition-transform`} />
                    <h3 className="text-xl font-bold mb-2">{link.title}</h3>
                    <p className="text-muted-foreground">{link.description}</p>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Location Section */}
      <section className="py-12 bg-muted">
        <div className="container mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-8">Our Location</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <Card>
              <CardContent className="p-6">
                <h3 className="text-xl font-bold mb-4">Contact Information</h3>
                {fullAddress && (
                  <div className="flex items-start gap-3 mb-4">
                    <MapPin className="h-5 w-5 text-primary mt-1" />
                    <div>
                      <p className="font-medium">Address</p>
                      <p className="text-muted-foreground">{fullAddress}</p>
                    </div>
                  </div>
                )}
                {shul.phone && (
                  <div className="flex items-start gap-3 mb-4">
                    <Phone className="h-5 w-5 text-primary mt-1" />
                    <div>
                      <p className="font-medium">Phone</p>
                      <a href={`tel:${shul.phone}`} className="text-muted-foreground hover:text-primary">
                        {shul.phone}
                      </a>
                    </div>
                  </div>
                )}
                {shul.email && (
                  <div className="flex items-start gap-3">
                    <Mail className="h-5 w-5 text-primary mt-1" />
                    <div>
                      <p className="font-medium">Email</p>
                      <a href={`mailto:${shul.email}`} className="text-muted-foreground hover:text-primary">
                        {shul.email}
                      </a>
                    </div>
                  </div>
                )}
                <Button className="mt-6 w-full" variant="outline" asChild>
                  <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                    <MapPin className="h-4 w-4 mr-2" />
                    Get Directions
                  </a>
                </Button>
              </CardContent>
            </Card>
            <div className="h-[300px] lg:h-auto rounded-lg overflow-hidden shadow-lg">
              <iframe
                src={`https://www.google.com/maps?q=${encodeURIComponent(fullAddress)}&output=embed`}
                width="100%"
                height="100%"
                style={{ border: 0, minHeight: "300px" }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
