import { useState, useEffect } from "react";
import { useOutletContext, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, LogIn, UserPlus, Info, KeyRound, ArrowLeft } from "lucide-react";
import { toast } from "sonner";

interface ShulContext {
  shul: {
    id: string;
    name: string;
    slug: string;
  };
}

export default function ShulAuthPage() {
  const { shul } = useOutletContext<ShulContext>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  
  // Pre-fill email from URL params (from main auth page redirect)
  const prefilledEmail = searchParams.get('email') || '';
  
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [activeTab, setActiveTab] = useState("login");
  const [showResetPassword, setShowResetPassword] = useState(false);

  // Login form - pre-fill if email passed in URL
  const [loginEmail, setLoginEmail] = useState(prefilledEmail);
  const [loginPassword, setLoginPassword] = useState("");

  // Reset password form
  const [resetEmail, setResetEmail] = useState("");
  const [resetSent, setResetSent] = useState(false);

  // Signup form - only for existing members - pre-fill if email passed in URL
  const [signupEmail, setSignupEmail] = useState(prefilledEmail);
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirmPassword, setSignupConfirmPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [verifyingMember, setVerifyingMember] = useState(false);
  const [memberVerified, setMemberVerified] = useState(false);
  const [existingPerson, setExistingPerson] = useState<any>(null);

  // Check if already logged in
  useEffect(() => {
    const checkSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        navigate(`/s/${shul.slug}/portal`);
      }
      setCheckingSession(false);
    };
    checkSession();
  }, [shul.slug, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password: loginPassword,
      });

      if (error) throw error;

      toast.success("Logged in successfully!");
      navigate(`/s/${shul.slug}/portal`);
    } catch (error: any) {
      console.error('Login error:', error);
      toast.error(error.message || "Failed to log in");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail) {
      toast.error("Please enter your email address");
      return;
    }

    setLoading(true);

    try {
      const redirectUrl = `${window.location.origin}/s/${shul.slug}/login`;
      
      const { error } = await supabase.auth.resetPasswordForEmail(resetEmail, {
        redirectTo: redirectUrl,
      });

      if (error) throw error;

      setResetSent(true);
      toast.success("Password reset email sent! Check your inbox.");
    } catch (error: any) {
      console.error('Reset password error:', error);
      toast.error(error.message || "Failed to send reset email");
    } finally {
      setLoading(false);
    }
  };

  const verifyMember = async () => {
    if (!signupEmail) {
      toast.error("Please enter your email address");
      return;
    }

    setVerifyingMember(true);

    try {
      // Check if email exists in people table for this shul
      const { data: person, error } = await supabase
        .from('people')
        .select('id, first_name, last_name, email')
        .eq('shul_id', shul.id)
        .eq('email', signupEmail.toLowerCase())
        .single();

      if (error || !person) {
        toast.error("Email not found in our member records. Please contact the shul office if you believe this is an error.");
        setMemberVerified(false);
        setExistingPerson(null);
        return;
      }

      // Found the member
      setExistingPerson(person);
      setFirstName(person.first_name || '');
      setLastName(person.last_name || '');
      setMemberVerified(true);
      toast.success("Member verified! Please create your password.");
    } catch (error: any) {
      console.error('Error verifying member:', error);
      toast.error("Unable to verify membership");
    } finally {
      setVerifyingMember(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!memberVerified || !existingPerson) {
      toast.error("Please verify your email first");
      return;
    }

    if (signupPassword !== signupConfirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    if (signupPassword.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }

    setLoading(true);

    try {
      const redirectUrl = `${window.location.origin}/`;
      
      const { data, error } = await supabase.auth.signUp({
        email: signupEmail,
        password: signupPassword,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            full_name: `${firstName} ${lastName}`,
            shul_name: shul.name,
            person_id: existingPerson.id,
          },
        },
      });

      if (error) throw error;

      if (data.user?.identities?.length === 0) {
        toast.error("An account with this email already exists. Please log in instead.");
        setActiveTab("login");
        setLoginEmail(signupEmail);
        return;
      }

      toast.success("Account created! Please check your email to verify, then log in.");
      setActiveTab("login");
      setLoginEmail(signupEmail);
      
      // Reset signup form
      setSignupPassword("");
      setSignupConfirmPassword("");
      setMemberVerified(false);
      setExistingPerson(null);
    } catch (error: any) {
      console.error('Signup error:', error);
      toast.error(error.message || "Failed to create account");
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <div className="py-12 flex justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Password Reset View
  if (showResetPassword) {
    return (
      <div className="py-12">
        <div className="container mx-auto px-4 max-w-md">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold mb-2">Reset Password</h1>
            <p className="text-muted-foreground">Enter your email to receive a reset link</p>
          </div>

          <Card>
            <CardContent className="pt-6">
              {resetSent ? (
                <div className="text-center space-y-4">
                  <div className="mx-auto w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
                    <KeyRound className="h-6 w-6 text-green-600" />
                  </div>
                  <h3 className="font-semibold text-lg">Check Your Email</h3>
                  <p className="text-muted-foreground text-sm">
                    We've sent a password reset link to <strong>{resetEmail}</strong>. 
                    Click the link in the email to reset your password.
                  </p>
                  <Button 
                    variant="outline" 
                    className="w-full mt-4"
                    onClick={() => {
                      setShowResetPassword(false);
                      setResetSent(false);
                      setResetEmail("");
                    }}
                  >
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Back to Login
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleResetPassword} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="reset-email">Email Address</Label>
                    <Input
                      id="reset-email"
                      type="email"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <KeyRound className="h-4 w-4 mr-2" />
                    )}
                    Send Reset Link
                  </Button>
                  <Button 
                    type="button"
                    variant="ghost" 
                    className="w-full"
                    onClick={() => setShowResetPassword(false)}
                  >
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Back to Login
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="py-12">
      <div className="container mx-auto px-4 max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold mb-2">Member Portal</h1>
          <p className="text-muted-foreground">Access your {shul.name} account</p>
        </div>

        <Card>
          <CardHeader className="pb-2">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="login">Log In</TabsTrigger>
                <TabsTrigger value="signup">Sign Up</TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>
          <CardContent>
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsContent value="login" className="mt-4">
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="login-email">Email</Label>
                    <Input
                      id="login-email"
                      type="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="login-password">Password</Label>
                      <Button 
                        type="button"
                        variant="link" 
                        className="px-0 h-auto text-xs text-muted-foreground hover:text-primary"
                        onClick={() => {
                          setShowResetPassword(true);
                          setResetEmail(loginEmail);
                        }}
                      >
                        Forgot password?
                      </Button>
                    </div>
                    <Input
                      id="login-password"
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <LogIn className="h-4 w-4 mr-2" />
                    )}
                    Log In
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="signup" className="mt-4">
                <Alert className="mb-4">
                  <Info className="h-4 w-4" />
                  <AlertDescription>
                    Only existing members can create an account. Enter the email address on file with {shul.name}.
                  </AlertDescription>
                </Alert>

                <form onSubmit={handleSignup} className="space-y-4">
                  {/* Step 1: Email verification */}
                  <div className="space-y-2">
                    <Label htmlFor="signup-email">Email</Label>
                    <div className="flex gap-2">
                      <Input
                        id="signup-email"
                        type="email"
                        value={signupEmail}
                        onChange={(e) => {
                          setSignupEmail(e.target.value);
                          setMemberVerified(false);
                          setExistingPerson(null);
                        }}
                        placeholder="you@example.com"
                        required
                        disabled={memberVerified}
                      />
                      {!memberVerified && (
                        <Button 
                          type="button" 
                          variant="outline"
                          onClick={verifyMember}
                          disabled={verifyingMember || !signupEmail}
                        >
                          {verifyingMember ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            "Verify"
                          )}
                        </Button>
                      )}
                    </div>
                    {memberVerified && (
                      <p className="text-sm text-green-600">✓ Member verified</p>
                    )}
                  </div>

                  {/* Step 2: Show name fields and password only after verification */}
                  {memberVerified && (
                    <>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="first-name">First Name</Label>
                          <Input
                            id="first-name"
                            value={firstName}
                            onChange={(e) => setFirstName(e.target.value)}
                            required
                            disabled
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="last-name">Last Name</Label>
                          <Input
                            id="last-name"
                            value={lastName}
                            onChange={(e) => setLastName(e.target.value)}
                            required
                            disabled
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="signup-password">Password</Label>
                        <Input
                          id="signup-password"
                          type="password"
                          value={signupPassword}
                          onChange={(e) => setSignupPassword(e.target.value)}
                          placeholder="••••••••"
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="confirm-password">Confirm Password</Label>
                        <Input
                          id="confirm-password"
                          type="password"
                          value={signupConfirmPassword}
                          onChange={(e) => setSignupConfirmPassword(e.target.value)}
                          placeholder="••••••••"
                          required
                        />
                      </div>
                      <Button type="submit" className="w-full" disabled={loading}>
                        {loading ? (
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        ) : (
                          <UserPlus className="h-4 w-4 mr-2" />
                        )}
                        Create Account
                      </Button>
                    </>
                  )}
                </form>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
