import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Building2, Loader2, Users, Search, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { z } from "zod";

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
  const [searchParams] = useSearchParams();
  const mode = searchParams.get("mode") || "login";
  const [isSignup, setIsSignup] = useState(mode === "signup");
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shulName, setShulName] = useState("");
  const [name, setName] = useState("");
  
  // Member shul finder
  const [showMemberFinder, setShowMemberFinder] = useState(false);
  const [shulSearch, setShulSearch] = useState("");
  const [shulResults, setShulResults] = useState<Array<{ id: string; name: string; slug: string }>>([]);
  const [searchingShuls, setSearchingShuls] = useState(false);

  useEffect(() => {
    const checkUser = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        navigate("/dashboard");
      }
    };
    checkUser();
  }, [navigate]);

  const searchShuls = async (query: string) => {
    if (query.length < 2) {
      setShulResults([]);
      return;
    }
    
    setSearchingShuls(true);
    try {
      const { data, error } = await supabase
        .from('shuls')
        .select('id, name, slug')
        .ilike('name', `%${query}%`)
        .limit(10);
      
      if (error) throw error;
      setShulResults(data || []);
    } catch (error) {
      console.error('Error searching shuls:', error);
    } finally {
      setSearchingShuls(false);
    }
  };

  useEffect(() => {
    const debounce = setTimeout(() => {
      if (shulSearch) {
        searchShuls(shulSearch);
      }
    }, 300);
    return () => clearTimeout(debounce);
  }, [shulSearch]);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      const validatedData = signupSchema.parse({ email, password, shulName, name });
      setLoading(true);

      const { error } = await supabase.auth.signUp({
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

      if (error) {
        if (error.message.includes("already registered")) {
          toast.error("This email is already registered. Please sign in instead.");
        } else {
          toast.error(error.message);
        }
      } else {
        toast.success("Account created! Please check your email to confirm.");
      }
    } catch (error) {
      if (error instanceof z.ZodError) {
        toast.error(error.errors[0].message);
      } else {
        toast.error("An error occurred during signup");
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

      const { error } = await supabase.auth.signInWithPassword({
        email: validatedData.email,
        password: validatedData.password,
      });

      if (error) {
        toast.error(error.message);
      } else {
        navigate("/dashboard");
      }
    } catch (error) {
      if (error instanceof z.ZodError) {
        toast.error(error.errors[0].message);
      } else {
        toast.error("An error occurred during login");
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
            <CardTitle className="text-2xl">Find Your Shul</CardTitle>
            <CardDescription>
              Search for your synagogue to access the member portal
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="shulSearch">Synagogue Name</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="shulSearch"
                  type="text"
                  placeholder="Start typing your shul name..."
                  value={shulSearch}
                  onChange={(e) => setShulSearch(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            {searchingShuls && (
              <div className="flex items-center justify-center py-4">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            )}

            {shulResults.length > 0 && (
              <div className="border rounded-lg divide-y max-h-64 overflow-auto">
                {shulResults.map((shul) => (
                  <button
                    key={shul.id}
                    onClick={() => navigate(`/s/${shul.slug}/auth`)}
                    className="w-full px-4 py-3 text-left hover:bg-muted/50 transition-colors flex items-center justify-between group"
                  >
                    <div>
                      <p className="font-medium">{shul.name}</p>
                      <p className="text-sm text-muted-foreground">/s/{shul.slug}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                  </button>
                ))}
              </div>
            )}

            {shulSearch.length >= 2 && shulResults.length === 0 && !searchingShuls && (
              <p className="text-center text-muted-foreground text-sm py-4">
                No synagogues found. Contact your shul admin for the correct portal link.
              </p>
            )}

            <Button 
              variant="outline" 
              className="w-full"
              onClick={() => {
                setShowMemberFinder(false);
                setShulSearch("");
                setShulResults([]);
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
              ? "Start managing your synagogue with ShulGenius" 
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
