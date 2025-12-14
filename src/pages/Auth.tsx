import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Building2, Loader2, Users, ArrowRight } from "lucide-react";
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
  const [memberEmail, setMemberEmail] = useState("");
  const [memberShuls, setMemberShuls] = useState<Array<{ id: string; name: string; slug: string }>>([]);
  const [searchingMember, setSearchingMember] = useState(false);
  const [memberSearchDone, setMemberSearchDone] = useState(false);

  useEffect(() => {
    const checkUser = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        navigate("/dashboard");
      }
    };
    checkUser();
  }, [navigate]);

  const findMemberShuls = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const emailValidation = z.string().trim().email().safeParse(memberEmail);
    if (!emailValidation.success) {
      toast.error("Please enter a valid email address");
      return;
    }

    setSearchingMember(true);
    setMemberSearchDone(false);
    
    try {
      // Query people table to find all shuls where this email exists
      const { data: people, error } = await supabase
        .from('people')
        .select('shul_id, shuls!inner(id, name, slug)')
        .eq('email', memberEmail.trim().toLowerCase());
      
      if (error) throw error;
      
      // Extract unique shuls
      const shuls = people?.map((p: any) => ({
        id: p.shuls.id,
        name: p.shuls.name,
        slug: p.shuls.slug
      })) || [];
      
      // Remove duplicates based on id
      const uniqueShuls = shuls.filter((shul, index, self) => 
        index === self.findIndex(s => s.id === shul.id)
      );
      
      setMemberShuls(uniqueShuls);
      setMemberSearchDone(true);
      
      // If only one shul, auto-redirect
      if (uniqueShuls.length === 1) {
        navigate(`/s/${uniqueShuls[0].slug}/auth?email=${encodeURIComponent(memberEmail.trim())}`);
      }
    } catch (error) {
      console.error('Error finding member shuls:', error);
      toast.error("An error occurred. Please try again.");
    } finally {
      setSearchingMember(false);
    }
  };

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
            <CardTitle className="text-2xl">Member Login</CardTitle>
            <CardDescription>
              Enter your email to find your shul's member portal
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={findMemberShuls} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="memberEmail">Your Email Address</Label>
                <Input
                  id="memberEmail"
                  type="email"
                  placeholder="you@example.com"
                  value={memberEmail}
                  onChange={(e) => {
                    setMemberEmail(e.target.value);
                    setMemberSearchDone(false);
                    setMemberShuls([]);
                  }}
                  disabled={searchingMember}
                />
              </div>
              <Button 
                type="submit" 
                className="w-full bg-gradient-primary"
                disabled={searchingMember || !memberEmail}
              >
                {searchingMember && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Find My Shul
              </Button>
            </form>

            {/* Results: Multiple shuls found */}
            {memberSearchDone && memberShuls.length > 1 && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground text-center">
                  You're a member at multiple shuls. Select one:
                </p>
                <div className="border rounded-lg divide-y">
                  {memberShuls.map((shul) => (
                    <button
                      key={shul.id}
                      onClick={() => navigate(`/s/${shul.slug}/auth?email=${encodeURIComponent(memberEmail.trim())}`)}
                      className="w-full px-4 py-3 text-left hover:bg-muted/50 transition-colors flex items-center justify-between group"
                    >
                      <p className="font-medium">{shul.name}</p>
                      <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Results: No shuls found */}
            {memberSearchDone && memberShuls.length === 0 && (
              <div className="text-center py-4 space-y-2">
                <p className="text-muted-foreground text-sm">
                  No account found for this email.
                </p>
                <p className="text-muted-foreground text-sm">
                  Contact your shul administrator to be added as a member.
                </p>
              </div>
            )}

            <Button 
              variant="outline" 
              className="w-full"
              onClick={() => {
                setShowMemberFinder(false);
                setMemberEmail("");
                setMemberShuls([]);
                setMemberSearchDone(false);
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
