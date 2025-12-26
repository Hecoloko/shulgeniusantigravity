import { MapPin, Phone, Mail, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface LocationSectionProps {
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  phone: string | null;
  email: string | null;
  mapsUrl?: string;
}

export function LocationSection({ 
  address, 
  city, 
  state, 
  zip, 
  phone, 
  email,
  mapsUrl 
}: LocationSectionProps) {
  const fullAddress = [address, city, state, zip].filter(Boolean).join(", ");
  const googleMapsUrl = mapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`;

  if (!fullAddress && !phone && !email) return null;

  return (
    <section className="py-20 px-4 relative">
      <div className="absolute inset-0 bg-gradient-to-b from-background via-secondary/20 to-background" />
      
      <div className="container mx-auto relative z-10">
        {/* Section header */}
        <div className="text-center mb-12">
          <span className="inline-block text-primary text-sm font-medium uppercase tracking-wider mb-2">
            Visit Us
          </span>
          <h2 className="text-3xl md:text-4xl font-bold text-foreground">
            Our Location
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-5xl mx-auto">
          {/* Contact info card */}
          <Card className="bg-card/50 backdrop-blur-sm border-border/50">
            <CardContent className="p-8 space-y-6">
              <h3 className="text-xl font-semibold text-foreground mb-6">Contact Information</h3>
              
              {fullAddress && (
                <div className="flex items-start gap-4 group">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 group-hover:bg-primary/20 transition-colors">
                    <MapPin className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground">Address</p>
                    <p className="text-muted-foreground">{fullAddress}</p>
                  </div>
                </div>
              )}
              
              {phone && (
                <div className="flex items-start gap-4 group">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 group-hover:bg-primary/20 transition-colors">
                    <Phone className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground">Phone</p>
                    <a 
                      href={`tel:${phone}`} 
                      className="text-muted-foreground hover:text-primary transition-colors"
                    >
                      {phone}
                    </a>
                  </div>
                </div>
              )}
              
              {email && (
                <div className="flex items-start gap-4 group">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 group-hover:bg-primary/20 transition-colors">
                    <Mail className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground">Email</p>
                    <a 
                      href={`mailto:${email}`} 
                      className="text-muted-foreground hover:text-primary transition-colors"
                    >
                      {email}
                    </a>
                  </div>
                </div>
              )}

              {fullAddress && (
                <Button 
                  className="w-full mt-4 bg-foreground text-background hover:bg-foreground/90" 
                  asChild
                >
                  <a href={googleMapsUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-4 w-4 mr-2" />
                    Get Directions
                  </a>
                </Button>
              )}
            </CardContent>
          </Card>

          {/* Map embed */}
          {fullAddress && (
            <Card className="bg-card/50 backdrop-blur-sm border-border/50 overflow-hidden">
              <iframe
                src={`https://www.google.com/maps?q=${encodeURIComponent(fullAddress)}&output=embed`}
                width="100%"
                height="100%"
                style={{ border: 0, minHeight: "350px" }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="rounded-lg"
              />
            </Card>
          )}
        </div>
      </div>
    </section>
  );
}
