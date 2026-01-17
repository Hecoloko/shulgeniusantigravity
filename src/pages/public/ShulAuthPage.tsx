import { useState, useEffect } from "react";
import { useOutletContext, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, LogIn, KeyRound, ArrowLeft, Info, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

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

  // Pre-fill email from URL params (from invite link)
  const prefilledEmail = searchParams.get('email') || '';
  const isSignup = searchParams.get('signup') === 'true';

  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showSetNewPassword, setShowSetNewPassword] = useState(false);
  const [activeTab, setActiveTab] = useState<string>(isSignup ? "signup" : "login");

  // Login form
  const [loginEmail, setLoginEmail] = useState(prefilledEmail);
  const [loginPassword, setLoginPassword] = useState("");

  // Signup form
  const [signupEmail, setSignupEmail] = useState(prefilledEmail);
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirmPassword, setSignupConfirmPassword] = useState("");
  const [signupFirstName, setSignupFirstName] = useState("");
  const [signupLastName, setSignupLastName] = useState("");

  useEffect(() => {
    const emailFromUrl = searchParams.get("email") || "";
    const signupFromUrl = searchParams.get("signup") === "true";

    if (signupFromUrl) setActiveTab("signup");
    if (emailFromUrl) {
      setLoginEmail(emailFromUrl);
      setSignupEmail(emailFromUrl);
    }
  }, [searchParams]);

  // Reset password form
  const [resetEmail, setResetEmail] = useState("");
  const [resetSent, setResetSent] = useState(false);

  // Set new password form (for password reset callback)
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  // Check if already logged in or if this is a password reset callback
  useEffect(() => {
    const checkSession = async () => {
      // Check for password reset token in URL (from email link)
      const hashParams = new URLSearchParams(window.location.hash.substring(1));
      const accessToken = hashParams.get('access_token');
      const type = hashParams.get('type');

      if (accessToken && type === 'recovery') {
        // User clicked password reset link - show set new password form
        setShowSetNewPassword(true);
        setCheckingSession(false);
        return;
      }

      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        // Check user roles to determine redirect
        const { data: roles } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', session.user.id)
          .eq('shul_id', shul.id);

        const userRoles = roles?.map(r => r.role) || [];
        const isAdmin = userRoles.includes('shul_admin') || userRoles.includes('super_admin');

        if (isAdmin) {
          navigate('/dashboard');
        } else {
          navigate(`/s/${shul.slug}/portal`);
        }
      }
      setCheckingSession(false);
    };
    checkSession();
  }, [shul.slug, shul.id, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password: loginPassword,
      });

      if (error) throw error;

      // Check user roles for THIS shul
      const { data: roles } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', data.user.id)
        .eq('shul_id', shul.id);

      let userRoles = roles?.map(r => r.role) || [];

      // 4. Check for multiple memberships to determine redirect
      const { data: allRoles } = await supabase
        .from('user_roles')
        .select('shul_id')
        .eq('user_id', data.user.id);

      const distinctShuls = new Set(allRoles?.map(r => r.shul_id)).size;
      const shulIds = Array.from(new Set(allRoles?.map(r => r.shul_id)));

      // FIX: If user logs in but has no role in this shul
      // Only auto-join if they have NO other memberships (fresh user)
      // If they are members elsewhere, they probably logged in here by mistake or want to switch context, 
      // but we shouldn't force-join them as a member without consent.
      if (userRoles.length === 0 && distinctShuls === 0) {
        console.log('User logged in but has no role in this shul. Auto-joining as it is their first shul.');

        // 1. Check/Link Person Record
        const { data: existingPerson } = await supabase
          .from('people')
          .select('id')
          .eq('shul_id', shul.id)
          .eq('email', loginEmail.toLowerCase())
          .maybeSingle();

        // 2. Insert Role
        const { error: roleError } = await supabase
          .from('user_roles')
          .insert({
            user_id: data.user.id,
            shul_id: shul.id,
            role: 'member'
          });

        if (!roleError) {
          userRoles = ['member'];
          toast.success("You have successfully joined this shul!");
        }
      }

      const isAdmin = userRoles.includes('shul_admin') || userRoles.includes('super_admin');

      toast.success("Logged in successfully!");

      // 5. Smart Redirect Logic
      if (distinctShuls > 1) {
        navigate('/select-shul');
      } else if (distinctShuls === 1) {
        // If they only have one shul, check if it's the current one
        const myShulId = shulIds[0];

        if (myShulId === shul.id) {
          // Yes, they are in their home shul.
          if (isAdmin) {
            navigate('/dashboard');
          } else {
            navigate(`/s/${shul.slug}/portal`);
          }
        } else {
          // No, they are a member of another shul. Redirect them THERE.
          try {
            const { data: otherShul } = await supabase.from('shuls').select('slug').eq('id', myShulId).single();
            if (otherShul) {
              navigate(`/s/${otherShul.slug}/portal`);
            } else {
              navigate('/select-shul');
            }
          } catch (e) {
            navigate('/select-shul');
          }
        }
      } else {
        // No roles at all (fresh user)
        navigate(`/s/${shul.slug}/portal`);
      }
    } catch (error: any) {
      console.error('Login error:', error);
      toast.error(error.message || "Failed to log in");
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();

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
      // First check if a member record exists with this email
      const { data: existingMember, error: memberError } = await supabase
        .from('people')
        .select('id, first_name, last_name')
        .eq('shul_id', shul.id)
        .eq('email', signupEmail.toLowerCase())
        .maybeSingle();

      if (memberError) {
        console.error('Error checking member:', memberError);
      }

      // Sign up the user
      const { data, error } = await supabase.auth.signUp({
        email: signupEmail,
        password: signupPassword,
        options: {
          emailRedirectTo: `${window.location.origin}/s/${shul.slug}/portal`,
          data: {
            full_name: `${signupFirstName} ${signupLastName}`.trim(),
            shul_id: shul.id,
            person_id: existingMember?.id || null,
          }
        }
      });

      if (error) throw error;

      if (data.user) {
        // If member exists, update their record to link to this user
        if (existingMember) {
          // Create user record in users table
          const { error: userError } = await supabase
            .from('users')
            .upsert({
              id: data.user.id,
              email: signupEmail.toLowerCase(),
              full_name: `${signupFirstName || existingMember.first_name} ${signupLastName || existingMember.last_name}`.trim(),
              shul_id: shul.id,
              person_id: existingMember.id,
            });

          if (userError) {
            console.error('Error creating user record:', userError);
          }

          // Add member role
          const { error: roleError } = await supabase
            .from('user_roles')
            .upsert({
              user_id: data.user.id,
              shul_id: shul.id,
              role: 'member' as const,
            });

          if (roleError) {
            console.error('Error adding member role:', roleError);
          }

          toast.success("Account created! You can now log in.");
          setActiveTab("login");
          setLoginEmail(signupEmail);
        } else {
          // No member record found - still create account but warn
          toast.success("Account created! Please contact the shul to link your membership.", {
            duration: 5000,
          });
          setActiveTab("login");
          setLoginEmail(signupEmail);
        }
      }
    } catch (error: any) {
      console.error('Signup error:', error);
      if (error.message?.includes('already registered')) {
        toast.error("This email is already registered. Try logging in instead.");
        setActiveTab("login");
        setLoginEmail(signupEmail);
      } else {
        toast.error(error.message || "Failed to create account");
      }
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

  const handleSetNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (newPassword !== confirmNewPassword) {
      toast.error("Passwords do not match");
      return;
    }

    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword
      });

      if (error) throw error;

      toast.success("Password updated successfully! You can now log in.");
      setShowSetNewPassword(false);
      window.history.replaceState(null, '', window.location.pathname);
    } catch (error: any) {
      console.error('Set password error:', error);
      toast.error(error.message || "Failed to update password");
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

  // Set New Password View (for password reset)
  if (showSetNewPassword) {
    return (
      <div className="py-12">
        <div className="container mx-auto px-4 max-w-md">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold mb-2">Set Your Password</h1>
            <p className="text-muted-foreground">Create a secure password for your account</p>
          </div>

          <Card>
            <CardContent className="pt-6">
              <form onSubmit={handleSetNewPassword} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="new-password">New Password</Label>
                  <Input
                    id="new-password"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm-new-password">Confirm Password</Label>
                  <Input
                    id="confirm-new-password"
                    type="password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <KeyRound className="h-4 w-4 mr-2" />
                  )}
                  Set Password
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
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

  // Main Login/Signup View
  return (
    <div className="py-12">
      <div className="container mx-auto px-4 max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold mb-2">Member Portal</h1>
          <p className="text-muted-foreground">Access your {shul.name} account</p>
        </div>

        <Card>
          <CardContent className="pt-6">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="grid w-full grid-cols-2 mb-6">
                <TabsTrigger value="login">Log In</TabsTrigger>
                <TabsTrigger value="signup">Sign Up</TabsTrigger>
              </TabsList>

              <TabsContent value="login">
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

              <TabsContent value="signup">
                <Alert className="mb-4">
                  <Info className="h-4 w-4" />
                  <AlertDescription>
                    Use the same email address that the shul has on file for you.
                  </AlertDescription>
                </Alert>
                <form onSubmit={handleSignup} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="signup-first-name">First Name</Label>
                      <Input
                        id="signup-first-name"
                        type="text"
                        value={signupFirstName}
                        onChange={(e) => setSignupFirstName(e.target.value)}
                        placeholder="John"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="signup-last-name">Last Name</Label>
                      <Input
                        id="signup-last-name"
                        type="text"
                        value={signupLastName}
                        onChange={(e) => setSignupLastName(e.target.value)}
                        placeholder="Smith"
                        required
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-email">Email</Label>
                    <Input
                      id="signup-email"
                      type="email"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                    />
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
                    <Label htmlFor="signup-confirm-password">Confirm Password</Label>
                    <Input
                      id="signup-confirm-password"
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
                </form>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
