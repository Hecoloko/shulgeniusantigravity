import { useState, useEffect } from "react";
import { useParams, Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Menu, X, Calendar, MapPin, LogIn, Heart, FileText, Home, LogOut, LayoutDashboard, ChevronDown, Building2, ArrowLeftRight } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { User } from "@supabase/supabase-js";
import { getTenantSlugFromUrl } from "@/hooks/useTenantRouting";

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
  const [scrolled, setScrolled] = useState(false);
  const [myShuls, setMyShuls] = useState<ShulData[]>([]);

  const slug = getTenantSlugFromUrl() || pathSlug;

  // Track scroll for header background
  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    fetchShul();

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

    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, [slug]);

  useEffect(() => {
    if (user) {
      if (shul?.id) {
        checkAdminRole(user.id, shul.id);
      }
      fetchUserShuls(user.id);
    }
  }, [user, shul?.id]);

  const fetchUserShuls = async (userId: string) => {
    const { data: userRoles } = await supabase
      .from('user_roles')
      .select('shul_id, shuls(id, name, slug, logo_url)')
      .eq('user_id', userId);

    let foundShuls: any[] = [];
    if (userRoles && userRoles.length > 0) {
      foundShuls = userRoles
        .filter(r => r.shuls)
        .map(r => r.shuls);
    }

    // Legacy fallback check if empty
    if (foundShuls.length === 0) {
      const { data: legacyUser } = await supabase
        .from('users')
        .select('shul_id, shuls:shul_id(id, name, slug, logo_url)')
        .eq('id', userId)
        .maybeSingle();

      if (legacyUser?.shul_id && legacyUser?.shuls) {
        foundShuls = [legacyUser.shuls];
      }
    }

    // De-duplicate
    const unique = foundShuls.filter((v, i, a) => a.findIndex(t => t.id === v.id) === i);
    setMyShuls(unique);
  };

  const checkAdminRole = async (userId: string, shulId: string) => {
    const { data: roles } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .or(`shul_id.eq.${shulId},shul_id.is.null`);

    const userRoles = roles?.map(r => r.role) || [];
    setIsAdmin(
      userRoles.includes('shul_admin') ||
      userRoles.includes('super_admin') ||
      userRoles.includes('platform_admin')
    );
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
      <div className="min-h-screen flex items-center justify-center bg-background shul-public-theme">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!shul) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background shul-public-theme">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-2 text-foreground">Shul Not Found</h1>
          <p className="text-muted-foreground">The shul you're looking for doesn't exist.</p>
          <Link to="/" className="text-primary hover:underline mt-4 inline-block">
            Go to Homepage
          </Link>
        </div>
      </div>
    );
  }

  const publicPages = shul?.settings?.publicPages || {};
  const donationsEnabled = publicPages.enableDonations !== false;
  const membershipEnabled = publicPages.enableMembership === true;



  const isActive = (path: string) => {
    if (path === `/s/${slug}`) return location.pathname === path && !location.hash;
    if (path.includes('#')) {
      return location.hash === path.split('#')[1] || (location.pathname === `/s/${slug}` && location.hash === `#${path.split('#')[1]}`);
    }
    return location.pathname === path;
  };

  // Extract campaign ID if we are on a campaign page
  const campaignMatch = location.pathname.match(/\/campaign\/([^\/]+)/);
  const currentCampaignId = campaignMatch ? campaignMatch[1] : null;

  // Donate link logic: 
  // If on campaign page, keep existing behavior (link to specific campaign page)
  // If on home page, scroll to donate section
  const donateLink = currentCampaignId
    ? `/s/${slug}/donate?campaignId=${currentCampaignId}`
    : `/s/${slug}#donate`;

  const navItems = [
    { to: `/s/${slug}`, label: "Home", icon: Home, show: true },
    { to: `/s/${slug}#schedule`, label: "Schedule", icon: Calendar, show: true },
    { to: donateLink, label: "Donate", icon: Heart, show: donationsEnabled },
  ].filter(item => item.show);

  return (
    <div className="min-h-screen bg-background flex flex-col shul-public-theme">
      {/* Header */}
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${scrolled
          ? 'bg-background/80 backdrop-blur-lg border-b border-border/50 shadow-lg shadow-black/5'
          : 'bg-transparent'
          }`}
      >
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-between h-16">
            {/* Logo & Name */}
            {/* Logo & Name - Switcher (Only on Member Portal) */}
            {location.pathname.includes('/portal') && myShuls.length > 0 ? (
              <Button
                variant="ghost"
                className="flex items-center gap-3 p-0 hover:bg-transparent group h-auto"
                onClick={() => navigate(`/select-shul`)}
              >
                {shul.logo_url ? (
                  <img
                    src={shul.logo_url}
                    alt={shul.name}
                    className="h-10 w-10 rounded-full object-cover ring-2 ring-border/50 group-hover:ring-primary/50 transition-all"
                  />
                ) : (
                  <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center ring-2 ring-border/50 group-hover:ring-primary/50 transition-all">
                    <span className="text-lg font-bold text-primary">{shul.name.charAt(0)}</span>
                  </div>
                )}
                <div className="flex flex-col items-start">
                  <span className="font-semibold text-lg text-foreground hidden sm:block flex items-center gap-2">
                    {shul.name}
                  </span>
                  <span className="text-xs text-muted-foreground font-normal ml-0.5 flex items-center gap-1 hover:text-primary transition-colors">
                    <ArrowLeftRight className="h-3 w-3" />
                    Switch Organization
                  </span>
                </div>
              </Button>
            ) : (
              <Link to={`/s/${slug}`} className="flex items-center gap-3 group">
                {shul.logo_url ? (
                  <img
                    src={shul.logo_url}
                    alt={shul.name}
                    className="h-10 w-10 rounded-full object-cover ring-2 ring-border/50 group-hover:ring-primary/50 transition-all"
                  />
                ) : (
                  <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center ring-2 ring-border/50 group-hover:ring-primary/50 transition-all">
                    <span className="text-lg font-bold text-primary">{shul.name.charAt(0)}</span>
                  </div>
                )}
                <span className="font-semibold text-lg text-foreground hidden sm:block">{shul.name}</span>
              </Link>
            )}

            {/* Desktop Navigation */}
            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={(e) => {
                    if (item.to.includes('#')) {
                      const id = item.to.split('#')[1];
                      const element = document.getElementById(id);
                      if (element && location.pathname === `/s/${slug}`) {
                        e.preventDefault();
                        element.scrollIntoView({ behavior: 'smooth' });
                        window.history.pushState(null, '', item.to);
                      }
                    }
                  }}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${isActive(item.to)
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                    }`}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Link>
              ))}

              {/* Auth buttons */}
              <div className="flex items-center gap-2 ml-4 pl-4 border-l border-border/50">
                {user ? (
                  <>
                    <Link to={`/s/${slug}/portal`}>
                      <Button variant="default" size="sm">
                        <LayoutDashboard className="h-4 w-4 mr-2" />
                        Member Portal
                      </Button>
                    </Link>
                    {isAdmin && (
                      <Link to="/dashboard">
                        <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">
                          <LayoutDashboard className="h-4 w-4 mr-2" />
                          Admin
                        </Button>
                      </Link>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleLogout}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <LogOut className="h-4 w-4 mr-2" />
                      Logout
                    </Button>
                  </>
                ) : (
                  <Link to={`/s/${slug}/login`}>
                    <Button variant="outline" size="sm" className="border-border/50 hover:border-primary/50 hover:bg-primary/10">
                      <LogIn className="h-4 w-4 mr-2" />
                      Sign In
                    </Button>
                  </Link>
                )}
              </div>
            </nav>

            {/* Mobile Menu Button */}
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden text-foreground"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </Button>
          </div>
        </div>

        {/* Mobile Navigation Overlay */}
        {menuOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            <div
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setMenuOpen(false)}
            />
            <nav className="absolute top-0 left-0 right-0 bg-background border-b border-border shadow-xl">
              <div className="flex items-center justify-between p-4 border-b border-border">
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
                  onClick={(e) => {
                    setMenuOpen(false);
                    if (item.to.includes('#')) {
                      const id = item.to.split('#')[1];
                      const element = document.getElementById(id);
                      if (element && location.pathname === `/s/${slug}`) {
                        e.preventDefault();
                        element.scrollIntoView({ behavior: 'smooth' });
                        window.history.pushState(null, '', item.to);
                      }
                    }
                  }}
                  className={`flex items-center gap-3 px-4 py-4 text-foreground transition-colors border-b border-border/50 ${isActive(item.to)
                    ? "bg-primary/10 text-primary"
                    : "hover:bg-secondary/50"
                    }`}
                >
                  <item.icon className="h-5 w-5" />
                  {item.label}
                </Link>
              ))}

              {user ? (
                <>
                  <Link
                    to={`/s/${slug}/portal`}
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-4 text-foreground transition-colors border-b border-border/50 hover:bg-secondary/50"
                  >
                    <LayoutDashboard className="h-5 w-5" />
                    Member Portal
                  </Link>
                  {isAdmin && (
                    <Link
                      to="/dashboard"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-3 px-4 py-4 text-foreground transition-colors border-b border-border/50 hover:bg-secondary/50"
                    >
                      <LayoutDashboard className="h-5 w-5" />
                      Admin Dashboard
                    </Link>
                  )}
                  <button
                    onClick={() => {
                      handleLogout();
                      setMenuOpen(false);
                    }}
                    className="flex items-center gap-3 px-4 py-4 text-foreground transition-colors border-b border-border/50 hover:bg-secondary/50 w-full text-left"
                  >
                    <LogOut className="h-5 w-5" />
                    Logout
                  </button>
                </>
              ) : (
                <Link
                  to={`/s/${slug}/login`}
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-3 px-4 py-4 text-foreground transition-colors border-b border-border/50 hover:bg-secondary/50"
                >
                  <LogIn className="h-5 w-5" />
                  Sign In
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
      <footer className="border-t border-border/50 bg-secondary/30 mt-auto">
        <div className="container mx-auto px-4 py-8">
          <div className="flex flex-col items-center justify-center gap-4 text-center">

            {shul.address && (
              <p className="text-sm text-muted-foreground flex items-center gap-2">
                <MapPin className="h-4 w-4 opacity-50" />
                {shul.address}, {shul.city}, {shul.state} {shul.zip}
              </p>
            )}

            <div className="w-full max-w-xs h-px bg-border/50 my-2"></div>

            <div className="flex flex-col gap-1 text-xs text-muted-foreground/70">
              <p>&copy; {new Date().getFullYear()} {shul.name}. All rights reserved.</p>
              <p className="font-medium text-muted-foreground/50">Powered by ShulGenius</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
