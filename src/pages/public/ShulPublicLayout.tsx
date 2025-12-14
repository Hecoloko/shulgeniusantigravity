import { useState, useEffect } from "react";
import { useParams, Link, Outlet, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Menu, X, Calendar, MapPin, LogIn, Heart, FileText, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";

interface ShulData {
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
}

export default function ShulPublicLayout() {
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();
  const [shul, setShul] = useState<ShulData | null>(null);
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    fetchShul();
  }, [slug]);

  const fetchShul = async () => {
    if (!slug) return;
    
    const { data, error } = await supabase
      .from('shuls')
      .select('*')
      .eq('slug', slug.toLowerCase())
      .single();

    if (error) {
      console.error('Error fetching shul:', error);
    } else {
      setShul(data);
    }
    setLoading(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!shul) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-2">Shul Not Found</h1>
          <p className="text-muted-foreground">The shul you're looking for doesn't exist.</p>
          <Link to="/" className="text-primary hover:underline mt-4 inline-block">
            Go to Homepage
          </Link>
        </div>
      </div>
    );
  }

  // Get public pages settings
  const publicPages = shul?.settings?.publicPages || {};
  const donationsEnabled = publicPages.enableDonations !== false; // Default to true for donations
  const membershipEnabled = publicPages.enableMembership === true;

  const navItems = [
    { to: `/s/${slug}`, label: "Home", icon: Home, show: true },
    { to: `/s/${slug}/schedule`, label: "Schedule", icon: Calendar, show: true },
    { to: `/s/${slug}#location`, label: "Location", icon: MapPin, show: true },
    { to: `/s/${slug}/login`, label: "My Account", icon: LogIn, show: membershipEnabled },
    { to: `/s/${slug}/donate`, label: "Donate", icon: Heart, show: donationsEnabled },
    { to: `/s/${slug}/forms`, label: "Forms", icon: FileText, show: true },
  ].filter(item => item.show);

  const isActive = (path: string) => location.pathname === path;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <header className="bg-primary text-primary-foreground sticky top-0 z-50 shadow-lg">
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-between h-16">
            {/* Logo & Name */}
            <Link to={`/s/${slug}`} className="flex items-center gap-3">
              {shul.logo_url ? (
                <img src={shul.logo_url} alt={shul.name} className="h-10 w-10 rounded-full object-cover" />
              ) : (
                <div className="h-10 w-10 rounded-full bg-primary-foreground/20 flex items-center justify-center">
                  <span className="text-lg font-bold">{shul.name.charAt(0)}</span>
                </div>
              )}
              <span className="font-bold text-lg hidden sm:block">{shul.name}</span>
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-4 py-2 rounded-md transition-colors flex items-center gap-2 ${
                    isActive(item.to)
                      ? "bg-primary-foreground/20 font-medium"
                      : "hover:bg-primary-foreground/10"
                  }`}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Link>
              ))}
            </nav>

            {/* Mobile Menu Button */}
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden text-primary-foreground hover:bg-primary-foreground/10"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </Button>
          </div>
        </div>

        {/* Mobile Navigation Overlay */}
        {menuOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            {/* Backdrop */}
            <div 
              className="absolute inset-0 bg-black/50" 
              onClick={() => setMenuOpen(false)}
            />
            {/* Menu Panel */}
            <nav className="absolute top-0 left-0 right-0 bg-background shadow-lg">
              <div className="flex items-center justify-between p-4 border-b">
                <span className="font-semibold text-foreground">{shul?.name}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setMenuOpen(false)}
                >
                  <X className="h-6 w-6" />
                </Button>
              </div>
              {navItems.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMenuOpen(false)}
                  className={`flex items-center gap-3 px-4 py-4 text-foreground transition-colors border-b border-border ${
                    isActive(item.to)
                      ? "bg-muted font-medium"
                      : "hover:bg-muted"
                  }`}
                >
                  <item.icon className="h-5 w-5 text-muted-foreground" />
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        <Outlet context={{ shul }} />
      </main>

      {/* Footer */}
      <footer className="bg-muted border-t py-8">
        <div className="container mx-auto px-4">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="text-center md:text-left">
              <h3 className="font-bold text-lg">{shul.name}</h3>
              {shul.address && (
                <p className="text-sm text-muted-foreground flex items-center gap-1 justify-center md:justify-start">
                  <MapPin className="h-4 w-4" />
                  {shul.address}, {shul.city}, {shul.state} {shul.zip}
                </p>
              )}
              {shul.phone && (
                <p className="text-sm text-muted-foreground">{shul.phone}</p>
              )}
            </div>
            <div className="flex gap-4">
              <Link to={`/s/${slug}/donate`}>
                <Button variant="default" className="bg-accent hover:bg-accent/90">
                  <Heart className="h-4 w-4 mr-2" />
                  Donate
                </Button>
              </Link>
            </div>
          </div>
          <div className="mt-6 pt-6 border-t text-center text-sm text-muted-foreground">
            Powered by ShulGenius
          </div>
        </div>
      </footer>
    </div>
  );
}
