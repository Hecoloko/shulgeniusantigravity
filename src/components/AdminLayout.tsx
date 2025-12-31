import { ReactNode } from "react";
import { useNavigate, Outlet } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LogOut, Eye, Loader2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { ShulSwitcher } from "@/components/ShulSwitcher";
import { AdminNav } from "@/components/AdminNav";
import { ShulProvider } from "@/contexts/ShulContext";
import { useShulValidation } from "@/hooks/useShulValidation";

interface AdminLayoutProps {
    children?: ReactNode;
}

const AdminLayout = ({ children }: AdminLayoutProps) => {
    return (
        <ShulProvider>
            <AdminLayoutInner>{children}</AdminLayoutInner>
        </ShulProvider>
    );
};

const AdminLayoutInner = ({ children }: AdminLayoutProps) => {
    const navigate = useNavigate();
    const { shul, loading, error } = useShulValidation({
        requiredRoles: ['shul_admin', 'super_admin', 'platform_admin']
    });

    const handleSignOut = async () => {
        await supabase.auth.signOut();
        toast.success("Signed out successfully");
        navigate("/auth");
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    if (error || !shul) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gradient-hero p-4">
                <Card className="w-full max-w-md">
                    <CardHeader className="text-center">
                        <div className="flex justify-center mb-4">
                            <div className="h-12 w-12 rounded-lg bg-destructive/10 flex items-center justify-center">
                                <AlertTriangle className="h-6 w-6 text-destructive" />
                            </div>
                        </div>
                        <CardTitle className="text-xl">Account Configuration Error</CardTitle>
                        <CardDescription>
                            {error || "Your account is not properly configured. Please contact support or try signing up again."}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <Button variant="outline" className="w-full" onClick={handleSignOut}>
                            <LogOut className="h-4 w-4 mr-2" />
                            Sign Out & Try Again
                        </Button>
                    </CardContent>
                </Card>
            </div>
        );
    }

    return (
        <div className="flex h-screen bg-gray-50/50">
            {/* Desktop Sidebar */}
            <aside className="hidden md:flex flex-col w-64 border-r bg-background">
                <div className="p-6 border-b">
                    <ShulSwitcher currentShulName={shul.name} />
                </div>
                <div className="flex-1 overflow-y-auto py-6 px-4">
                    <AdminNav />
                </div>
                <div className="p-4 border-t space-y-2">
                    <Button variant="outline" className="w-full justify-start" onClick={() => navigate(`/s/${shul.slug}/portal`)}>
                        <Eye className="h-4 w-4 mr-2" />
                        Member Portal
                    </Button>
                    <Button variant="ghost" className="w-full justify-start text-muted-foreground hover:text-destructive" onClick={handleSignOut}>
                        <LogOut className="h-4 w-4 mr-2" />
                        Sign Out
                    </Button>
                </div>
            </aside>

            {/* Content Area */}
            <div className="flex-1 flex flex-col overflow-hidden">
                <header className="md:hidden border-b bg-background p-4 flex items-center justify-between">
                    <div className="font-semibold">{shul.name}</div>
                    <Button variant="ghost" size="icon" onClick={() => toast.info("Mobile menu coming soon")}>
                        <Eye className="h-5 w-5" />
                    </Button>
                </header>

                <main className="flex-1 overflow-y-auto bg-gradient-hero p-8">
                    <div className="max-w-7xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
                        {children || <Outlet />}
                    </div>
                </main>
            </div>
        </div>
    );
};



export default AdminLayout;
