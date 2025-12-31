import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, CreditCard, CheckCircle2, AlertTriangle, Clock } from "lucide-react";
import { toast } from "sonner";
import { format, differenceInDays } from "date-fns";

interface ShulSubscription {
    id: string;
    name: string;
    subscription_status: 'trial' | 'active' | 'past_due' | 'canceled' | 'incomplete' | 'incomplete_expired' | 'unpaid' | 'paused' | null;
    trial_ends_at: string | null;
    stripe_customer_id: string | null;
}

const Billing = () => {
    const [loading, setLoading] = useState(true);
    const [shul, setShul] = useState<ShulSubscription | null>(null);
    const [checkingOut, setCheckingOut] = useState(false);

    useEffect(() => {
        fetchSubscription();
    }, []);

    const fetchSubscription = async () => {
        try {
            // Get current user's shul
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data: userData } = await supabase
                .from('users')
                .select('shul_id')
                .eq('id', user.id)
                .single();

            if (!userData?.shul_id) return;

            const { data, error } = await supabase
                .from('shuls')
                .select('id, name, subscription_status, trial_ends_at, stripe_customer_id')
                .eq('id', userData.shul_id)
                .single();

            if (error) throw error;
            setShul(data as ShulSubscription);
        } catch (error) {
            console.error('Error fetching subscription:', error);
            toast.error('Failed to load subscription details');
        } finally {
            setLoading(false);
        }
    };

    const handleSubscribe = async () => {
        setCheckingOut(true);
        try {
            // Call Edge Function to create checkout session
            const { data, error } = await supabase.functions.invoke('create-platform-checkout', {
                body: { returnUrl: window.location.href }
            });

            if (error) {
                console.error('Invoke error:', error);
                throw error;
            }

            if (data?.error) {
                throw new Error(data.error);
            }

            if (data?.url) {
                window.location.href = data.url;
            } else {
                throw new Error('No checkout URL returned');
            }
        } catch (error: any) {
            console.error('Checkout error:', error);
            const message = error?.message || 'Failed to start checkout. Please try again or contact support.';
            toast.error(message);
        } finally {
            setCheckingOut(false);
        }
    };

    const handleManageSubscription = async () => {
        setCheckingOut(true);
        try {
            // Call Edge Function to create portal session
            const { data, error } = await supabase.functions.invoke('create-platform-portal', {
                body: { returnUrl: window.location.href }
            });

            if (error) {
                console.error('Invoke error:', error);
                throw error;
            }

            if (data?.error) {
                throw new Error(data.error);
            }

            if (data?.url) {
                window.location.href = data.url;
            }
        } catch (error: any) {
            console.error('Portal error:', error);
            const message = error?.message || 'Failed to open billing portal';
            toast.error(message);
        } finally {
            setCheckingOut(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center p-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    if (!shul) {
        return (
            <div className="p-6">
                <AlertTriangle className="h-10 w-10 text-destructive mb-4" />
                <h2 className="text-xl font-bold">Subscription Info Unavailable</h2>
            </div>
        );
    }

    const isTrial = shul.subscription_status === 'trial';
    const isActive = shul.subscription_status === 'active';
    const daysRemaining = shul.trial_ends_at
        ? differenceInDays(new Date(shul.trial_ends_at), new Date())
        : 0;

    return (
        <div className="space-y-6 max-w-4xl mx-auto p-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Billing & Subscription</h1>
                    <p className="text-muted-foreground mt-2">
                        Manage your ShulGenius platform subscription
                    </p>
                </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
                {/* Current Plan Card */}
                <Card className="shadow-md border-t-4 border-t-primary">
                    <CardHeader>
                        <CardTitle className="flex items-center justify-between">
                            Current Plan
                            {isActive ? (
                                <Badge className="bg-green-500 hover:bg-green-600">Active</Badge>
                            ) : isTrial ? (
                                <Badge variant="secondary" className="bg-blue-100 text-blue-800 hover:bg-blue-200">
                                    Free Trial
                                </Badge>
                            ) : (
                                <Badge variant="destructive">Inactive</Badge>
                            )}
                        </CardTitle>
                        <CardDescription>
                            {shul.name} Subscription
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex items-center justify-between py-2 border-b">
                            <span className="text-sm font-medium">Plan</span>
                            <span className="font-bold">ShulGenius Pro</span>
                        </div>
                        <div className="flex items-center justify-between py-2 border-b">
                            <span className="text-sm font-medium">Price</span>
                            <span>$39.00 / month</span>
                        </div>

                        {isTrial && (
                            <div className="bg-blue-50/50 p-4 rounded-lg border border-blue-100 flex items-start gap-3 mt-4">
                                <Clock className="h-5 w-5 text-blue-600 mt-0.5" />
                                <div>
                                    <p className="font-medium text-blue-900">Trial Period Active</p>
                                    <p className="text-sm text-blue-700 mt-1">
                                        Your free trial ends on {shul.trial_ends_at ? format(new Date(shul.trial_ends_at), 'MMM d, yyyy') : 'N/A'}.
                                        You have <span className="font-bold">{Math.max(0, daysRemaining)} days</span> remaining.
                                    </p>
                                </div>
                            </div>
                        )}
                    </CardContent>
                    <CardFooter>
                        {isActive ? (
                            <Button
                                onClick={handleManageSubscription}
                                disabled={checkingOut}
                                variant="outline"
                                className="w-full"
                            >
                                {checkingOut && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Manage Subscription
                            </Button>
                        ) : (
                            <Button
                                onClick={handleSubscribe}
                                disabled={checkingOut}
                                className="w-full bg-gradient-primary"
                            >
                                {checkingOut ? (
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                ) : (
                                    <CreditCard className="mr-2 h-4 w-4" />
                                )}
                                {isTrial ? "Upgrade to Pro Now" : "Subscribe to Restore Access"}
                            </Button>
                        )}
                    </CardFooter>
                </Card>

                {/* Features Card */}
                <Card className="shadow-sm">
                    <CardHeader>
                        <CardTitle>Plan Features</CardTitle>
                        <CardDescription>
                            Everything you need to run your shul efficiently
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <ul className="space-y-3">
                            {[
                                "Unlimited Members",
                                "Advanced Aliyah Tracking",
                                "Full Accounting Suite",
                                "Seating Management",
                                "Form Builder",
                                "Email & SMS Notifications",
                                "Priority Support"
                            ].map((feature) => (
                                <li key={feature} className="flex items-center gap-3">
                                    <CheckCircle2 className="h-5 w-5 text-green-500 flex-shrink-0" />
                                    <span className="text-sm">{feature}</span>
                                </li>
                            ))}
                        </ul>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
};

export default Billing;
