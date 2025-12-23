import { useState, useEffect } from "react";
import { useParams, Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Menu, X, Calendar, MapPin, LogIn, Heart, FileText, Home, LogOut, LayoutDashboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { User } from "@supabase/supabase-js";
import { getTenantSlugFromUrl, buildTenantUrl } from "@/hooks/useTenantRouting";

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
  const { slug: pathSlug } = useParams<{ slug: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [shul, setShul] = useState<ShulData | null>(null);
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  
  // Get slug from subdomain or path
  const slug = getTenantSlugFromUrl() || pathSlug;

  useEffect(() => {
    fetchShul();
    
    // Set up auth state listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setUser(session?.user ?? null);
        if (session?.user && shul?.id) {
          setTimeout(() => {
            checkAdminRole(session.user.id, shul.id);
          }, 0);
        } else {
          setIsAdmin(false);
        }
      }
    );
    
    // Check existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });
    
    return () => subscription.unsubscribe();
  }, [slug]);
  
  // Check admin role when shul is loaded
  useEffect(() => {
    if (user && shul?.id) {
      checkAdminRole(user.id, shul.id);
    }
  }, [user, shul?.id]);
  
  const checkAdminRole = async (userId: string, shulId: string) => {
    const { data: roles } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .eq('shul_id', shulId);
    
    const userRoles = roles?.map(r => r.role) || [];
    setIsAdmin(userRoles.includes('shul_admin') || userRoles.includes('super_admin'));
  };
  
  const handleLogout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setIsAdmin(false);
    toast.success("Signed out successfully");
  };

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
              
              {/* Auth buttons */}
              {user ? (
                <div className="flex items-center gap-1 ml-2 pl-2 border-l border-primary-foreground/20">
                  {isAdmin && (
                    <Link
                      to="/dashboard"
                      className="px-4 py-2 rounded-md transition-colors flex items-center gap-2 hover:bg-primary-foreground/10"
                    >
                      <LayoutDashboard className="h-4 w-4" />
                      Admin
                    </Link>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleLogout}
                    className="text-primary-foreground hover:bg-primary-foreground/10"
                  >
                    <LogOut className="h-4 w-4 mr-2" />
                    Logout
                  </Button>
                </div>
              ) : (
                <Link
                  to={`/s/${slug}/login`}
                  className="px-4 py-2 rounded-md transition-colors flex items-center gap-2 hover:bg-primary-foreground/10 ml-2 pl-2 border-l border-primary-foreground/20"
                >
                  <LogIn className="h-4 w-4" />
                  Login
                </Link>
              )}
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
              
              {/* Mobile Auth buttons */}
              {user ? (
                <>
                  {isAdmin && (
                    <Link
                      to="/dashboard"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-3 px-4 py-4 text-foreground transition-colors border-b border-border hover:bg-muted"
                    >
                      <LayoutDashboard className="h-5 w-5 text-muted-foreground" />
                      Admin Dashboard
                    </Link>
                  )}
                  <button
                    onClick={() => {
                      handleLogout();
                      setMenuOpen(false);
                    }}
                    className="flex items-center gap-3 px-4 py-4 text-foreground transition-colors border-b border-border hover:bg-muted w-full text-left"
                  >
                    <LogOut className="h-5 w-5 text-muted-foreground" />
                    Logout
                  </button>
                </>
              ) : (
                <Link
                  to={`/s/${slug}/login`}
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-3 px-4 py-4 text-foreground transition-colors border-b border-border hover:bg-muted"
                >
                  <LogIn className="h-5 w-5 text-muted-foreground" />
                  Login
                </Link>
              )}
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
