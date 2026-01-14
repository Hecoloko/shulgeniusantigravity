import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Building2, Loader2, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { z } from "zod";
// import { buildTenantUrl } from "@/hooks/useTenantRouting";

// Inline helper to avoid circular dependency risks
const buildTenantUrl = (slug: string, path: string = ''): string => {
  const BASE_DOMAIN = 'shulgenius.primeairupstate.com';
  const useSubdomainRouting = import.meta.env.VITE_USE_SUBDOMAIN_ROUTING === 'true';

  if (useSubdomainRouting) {
    const protocol = window.location.protocol;
    return `${protocol}//${slug}.${BASE_DOMAIN}${path}`;
  }

  // Fall back to path-based routing
  const origin = window.location.origin;
  return `${origin}/s/${slug}${path}`;
};

const signupSchema = z.object({
  email: z.string().trim().email({ message: "Invalid email address" }).max(255),
  password: z.string().min(8, { message: "Password must be at least 8 characters" }).max(100),
  shulName: z.string().trim().min(2, { message: "Shul name must be at least 2 characters" }).max(100),
  name: z.string().trim().min(2, { message: "Name must be at least 2 characters" }).max(100),
});

const loginSchema = z.object({
  email: z.string().trim().email({ message: "Invalid email address" }).max(255),
  password: z.string().min(1, { message: "Password is required" }),
});

const Auth = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const mode = searchParams.get("mode") || "login";
  const [isSignup, setIsSignup] = useState(mode === "signup");
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shulName, setShulName] = useState("");
  const [name, setName] = useState("");

  // Member shul finder - using shul slug/code
  const [showMemberFinder, setShowMemberFinder] = useState(false);
  const [shulCode, setShulCode] = useState("");
  const [searchingShul, setSearchingShul] = useState(false);
  const [shulNotFound, setShulNotFound] = useState(false);

  useEffect(() => {
    const checkUser = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        navigate("/dashboard");
      }
    };
    checkUser();
  }, [navigate]);

  const findShulByCode = async (e: React.FormEvent) => {
    e.preventDefault();

    const code = shulCode.trim().toLowerCase();
    if (!code) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please enter a shul code"
      });
      return;
    }

    setSearchingShul(true);
    setShulNotFound(false);

    try {
      // Look up shul by slug
      const { data: shul, error } = await supabase
        .from('shuls')
        .select('id, name, slug')
        .eq('slug', code)
        .single();

      if (error || !shul) {
        setShulNotFound(true);
        return;
      }

      // Found - redirect to shul auth page
      navigate(`/s/${shul.slug}/login`);
    } catch (error) {
      console.error('Error finding shul:', error);
      setShulNotFound(true);
    } finally {
      setSearchingShul(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log("Debug: Starting signup handleSignup - v1.0.6 (Shadowing Fix)");

    // Hoist userData to top of scope to avoid any possible block-scope/minification issues
    let userData: any = null;

    try {
      console.log("Debug: validating data");
      const validatedData = signupSchema.parse({ email, password, shulName, name });
      setLoading(true);

      console.log("Debug: calling supabase.auth.signUp");
      const { data, error } = await supabase.auth.signUp({
        email: validatedData.email,
        password: validatedData.password,
        options: {
          emailRedirectTo: `${window.location.origin}/dashboard`,
          data: {
            shul_name: validatedData.shulName,
            full_name: validatedData.name,
          }
        }
      });
      console.log("Debug: supabase.auth.signUp result", { data, error });

      if (error) {
        if (error.message.includes("already exists")) {
          // console.error("A shul with this name already exists. Please use a different name.");
          toast({
            variant: "destructive",
            title: "Shul name not available",
            description: "A shul with this name already exists. Please use a different name."
          });
        } else if (error.message.includes("already registered")) {
          // console.error("This email is already registered. Please sign in instead.");
          toast({
            variant: "destructive",
            title: "Email already registered",
            description: "This email is already registered. Please sign in instead."
          });
        } else if (error.message.includes("Signup failed")) {
          toast({
            variant: "destructive",
            title: "Signup failed",
            description: error.message.replace("Signup failed: ", "")
          });
        } else {
          toast({
            variant: "destructive",
            title: "Error",
            description: error.message
          });
        }
        return;
      }

      // Verify the user was created and has a shul
      if (data.user) {
        console.log("Debug: user created", { userId: data.user.id, hasSession: !!data.session });

        // If no session, it likely means Email Confirmation is enabled.
        // We cannot poll for the user record because RLS requires a logged-in user.
        if (!data.session) {
          console.log("Debug: No session returned. Assuming email confirmation required.");
          toast({
            title: "Account Created - Please Confirm Email",
            description: "Please check your email to confirm your account before logging in.",
          });
          return;
        }

        console.log("Debug: Session active, checking for shul_id via polling");

        // Check if shul was actually created using the authenticated client
        if (!userData?.shul_id) {
          console.log("Debug: entering polling loop");
          let attempts = 0;
          const maxAttempts = 15;

          while (attempts < maxAttempts) {
            console.log(`Debug: loop attempt ${attempts}`);
            try {
              console.log("Debug: calling supabase.from('users')");
              // Rename variables to avoid shadowing 'data' from the outer scope (which holds user.id)
              const { data: pollingData, error: pollingError } = await supabase
                .from("users")
                .select("shul_id")
                .eq("id", data.user.id)
                .maybeSingle();
              console.log("Debug: supabase response", { pollingData, pollingError });

              if (pollingData?.shul_id) {
                console.log("Debug: shul_id found:", pollingData.shul_id);
                userData = pollingData;
                break;
              }
            } catch (err) {
              console.error("Debug: error in loop attempt", err);
            }

            // Wait 1 second before retrying
            await new Promise(resolve => setTimeout(resolve, 1000));
            attempts++;
          }
        }

        if (!userData?.shul_id) {
          toast({
            variant: "destructive",
            title: "Setup Incomplete",
            description: "Account setup incomplete. Please try again or contact support."
          });
          // Clean up the auth user if shul wasn't created
          await supabase.auth.signOut();
          return;
        }

        // Verify shul exists
        const { data: shulData, error: shulError } = await supabase
          .from("shuls")
          .select("id, name, slug")
          .eq("id", userData.shul_id)
          .single();

        if (shulError || !shulData) {
          toast({
            variant: "destructive",
            title: "Creation Failed",
            description: "Shul creation failed. Please try again."
          });
          await supabase.auth.signOut();
          return;
        }

        // Send welcome email to the new shul admin
        try {
          console.log("Debug: sending welcome email");
          console.log("[Auth] Sending welcome email for new shul:", shulData.name);
          const { error: emailError } = await supabase.functions.invoke('send-welcome-email', {
            body: {
              shulId: shulData.id,
              userId: data.user.id,
              userEmail: validatedData.email,
              userName: validatedData.name,
            }
          });

          if (emailError) {
            console.error("[Auth] Welcome email failed:", emailError);
            // Don't block signup if email fails
          } else {
            console.log("[Auth] Welcome email sent successfully");
          }
        } catch (emailErr) {
          console.error("[Auth] Welcome email error:", emailErr);
          // Don't block signup if email fails
        }

        toast({
          title: "Account created!",
          description: `Account created for ${shulData.name}! Check your email for next steps.`,
        });

        // Navigate to dashboard
        const useSubdomainRouting = import.meta.env.VITE_USE_SUBDOMAIN_ROUTING === 'true';

        console.log("Debug: navigating to dashboard", { useSubdomainRouting });
        if (useSubdomainRouting) {
          // In subdomain mode, we need to do a full page load to switch subdomains
          const dashboardUrl = buildTenantUrl(shulData.slug, '/dashboard');
          console.log("Debug: built dashboardUrl", dashboardUrl);
          window.location.href = dashboardUrl;
        } else {
          // In path-based mode (local/preview), dashboard is always at root /dashboard
          navigate("/dashboard");
        }
      }
    } catch (error) {
      if (error instanceof z.ZodError) {
        toast({
          variant: "destructive",
          title: "Validation Error",
          description: error.errors[0].message
        });
      } else {
        console.error("Signup error:", error);
        toast({
          variant: "destructive",
          title: "Error",
          description: "An error occurred during signup"
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      const validatedData = loginSchema.parse({ email, password });
      setLoading(true);

      const { data, error } = await supabase.auth.signInWithPassword({
        email: validatedData.email,
        password: validatedData.password,
      });

      if (error) {
        toast({
          variant: "destructive",
          title: "Login failed",
          description: error.message
        });
        return;
      }

      // CRITICAL: Check user roles first (Platform Admin bypasses shul checks)
      if (data.user) {
        // Fetch global roles
        const { data: globalRolesData } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", data.user.id);

        const globalRoles = globalRolesData?.map(r => r.role) || [];

        // Platform admins also go to the main dashboard now, as requested.
        // The AdminNav component handles showing their special tools.
        if (globalRoles.includes('platform_admin')) {
          navigate("/dashboard");
          return;
        }

        const { data: userData, error: userError } = await supabase
          .from("users")
          .select("shul_id")
          .eq("id", data.user.id)
          .maybeSingle();

        if (userError || !userData?.shul_id) {
          toast({
            variant: "destructive",
            title: "Configuration Error",
            description: "Your account is not properly configured. Please contact support."
          });
          await supabase.auth.signOut();
          return;
        }

        // Verify shul exists (include slug for member redirect)
        const { data: shulData, error: shulError } = await supabase
          .from("shuls")
          .select("id, name, slug")
          .eq("id", userData.shul_id)
          .maybeSingle();

        if (shulError || !shulData) {
          toast({
            variant: "destructive",
            title: "Shul Not Found",
            description: "Your shul no longer exists. Please contact support."
          });
          await supabase.auth.signOut();
          return;
        }

        // Fetch ALL roles for this user in this shul (admins have multiple: member + shul_admin)
        const { data: rolesData } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", data.user.id)
          .eq("shul_id", shulData.id);

        if (!rolesData || rolesData.length === 0) {
          toast({
            variant: "destructive",
            title: "Access Denied",
            description: "You don't have access to any shul. Please contact support."
          });
          await supabase.auth.signOut();
          return;
        }

        // Check what roles the user has
        const roles = rolesData.map(r => r.role);
        const isAdmin = roles.includes('shul_admin') || roles.includes('super_admin');

        if (isAdmin) {
          // Admins go to admin dashboard
          navigate("/dashboard");
        } else {
          // Non-admin members go to member portal
          navigate(`/s/${shulData.slug}/portal`);
        }
      }
    } catch (error) {
      if (error instanceof z.ZodError) {
        toast({
          variant: "destructive",
          title: "Validation Error",
          description: error.errors[0].message
        });
      } else {
        toast({
          variant: "destructive",
          title: "Error",
          description: "An error occurred during login"
        });
      }
    } finally {
      setLoading(false);
    }
  };

  // Member Finder View
  if (showMemberFinder) {
    return (
      <div className="min-h-screen bg-gradient-hero flex items-center justify-center p-4">
        <Card className="w-full max-w-md shadow-elegant animate-fade-in">
          <CardHeader className="text-center">
            <div className="flex justify-center mb-4">
              <div className="h-12 w-12 rounded-lg bg-gradient-primary flex items-center justify-center">
                <Users className="h-6 w-6 text-primary-foreground" />
              </div>
            </div>
            <CardTitle className="text-2xl">Member Login</CardTitle>
            <CardDescription>
              Enter your shul's code to access the member portal
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={findShulByCode} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="shulCode">Shul Code</Label>
                <Input
                  id="shulCode"
                  type="text"
                  placeholder="e.g., ksdp, beth-israel"
                  value={shulCode}
                  onChange={(e) => {
                    setShulCode(e.target.value);
                    setShulNotFound(false);
                  }}
                  disabled={searchingShul}
                />
                <p className="text-xs text-muted-foreground">
                  Ask your shul administrator for the code if you don't know it.
                </p>
              </div>
              <Button
                type="submit"
                className="w-full bg-gradient-primary"
                disabled={searchingShul || !shulCode.trim()}
              >
                {searchingShul && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Go to My Shul
              </Button>
            </form>

            {/* Shul not found */}
            {shulNotFound && (
              <div className="text-center py-4 space-y-2">
                <p className="text-destructive text-sm">
                  Shul code "{shulCode}" not found.
                </p>
                <p className="text-muted-foreground text-sm">
                  Please check the code and try again, or contact your shul administrator.
                </p>
              </div>
            )}

            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                setShowMemberFinder(false);
                setShulCode("");
                setShulNotFound(false);
              }}
            >
              Back to Admin Login
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-hero flex items-center justify-center p-4">
      <Card className="w-full max-w-md shadow-elegant animate-fade-in">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <div className="h-12 w-12 rounded-lg bg-gradient-primary flex items-center justify-center">
              <Building2 className="h-6 w-6 text-primary-foreground" />
            </div>
          </div>
          <CardTitle className="text-2xl">
            {isSignup ? "Create Your Shul Account" : "Welcome Back"}
          </CardTitle>
          <CardDescription>
            {isSignup
              ? "Start your 30-day free trial with ShulGenius"
              : "Sign in to access your dashboard"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={isSignup ? handleSignup : handleLogin} className="space-y-4">
            {isSignup && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="shulName">Synagogue Name</Label>
                  <Input
                    id="shulName"
                    type="text"
                    placeholder="Beth Israel Congregation"
                    value={shulName}
                    onChange={(e) => setShulName(e.target.value)}
                    required
                    disabled={loading}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="name">Your Full Name</Label>
                  <Input
                    id="name"
                    type="text"
                    placeholder="Rabbi Moshe Cohen"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    disabled={loading}
                  />
                </div>
              </>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="rabbi@shul.org"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={loading}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                placeholder={isSignup ? "Minimum 8 characters" : "Enter your password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
              />
            </div>
            <Button
              type="submit"
              className="w-full bg-gradient-primary shadow-elegant hover:shadow-glow transition-all"
              disabled={loading}
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isSignup ? "Create Account" : "Sign In"}
            </Button>
          </form>
          <div className="mt-4 text-center text-sm">
            <button
              type="button"
              onClick={() => setIsSignup(!isSignup)}
              className="text-primary hover:underline"
              disabled={loading}
            >
              {isSignup
                ? "Already have an account? Sign in"
                : "Need an account? Sign up"}
            </button>
          </div>

          {/* Member Portal Link */}
          <div className="mt-6 pt-6 border-t">
            <p className="text-center text-sm text-muted-foreground mb-3">
              Are you a member looking for your shul's portal?
            </p>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => setShowMemberFinder(true)}
            >
              <Users className="h-4 w-4 mr-2" />
              Find My Shul's Member Portal
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Auth;
