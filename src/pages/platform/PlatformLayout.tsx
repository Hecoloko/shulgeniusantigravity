import { useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
    LayoutDashboard,
    Building2,
    Users,
    Settings,
    LogOut,
    Menu,
    X,
    ShieldAlert
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export default function PlatformLayout() {
    const location = useLocation();
    const navigate = useNavigate();
    const [isMobileOpen, setIsMobileOpen] = useState(false);

    const handleSignOut = async () => {
        await supabase.auth.signOut();
        navigate("/auth");
    };

    const navItems = [
        {
            title: "Dashboard",
            href: "/platform",
            icon: LayoutDashboard,
        },
        {
            title: "Shuls",
            href: "/platform/shuls",
            icon: Building2,
        },
        {
            title: "Members",
            href: "/platform/users",
            icon: Users,
        },
        {
            title: "Admins",
            href: "/platform/admins",
            icon: ShieldAlert,
        },
        {
            title: "Settings",
            href: "/platform/settings",
            icon: Settings,
        },
    ];

    return (
        <div className="min-h-screen bg-gray-50 flex">
            {/* Mobile Sidebar Overlay */}
            {isMobileOpen && (
                <div
                    className="fixed inset-0 bg-black/50 z-40 md:hidden"
                    onClick={() => setIsMobileOpen(false)}
                />
            )}

            {/* Sidebar */}
            <aside className={`
        fixed md:sticky top-0 h-screen w-64 bg-slate-900 text-white z-50
        transition-transform duration-200 ease-in-out
        ${isMobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
      `}>
                <div className="p-6 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className="bg-purple-500 p-2 rounded-lg">
                            <Building2 className="h-5 w-5 text-white" />
                        </div>
                        <span className="font-bold text-lg">ShulGenius</span>
                    </div>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="md:hidden text-white hover:bg-slate-800"
                        onClick={() => setIsMobileOpen(false)}
                    >
                        <X className="h-5 w-5" />
                    </Button>
                </div>

                <div className="px-3 py-2">
                    <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 px-3">
                        Platform Admin
                    </div>
                    <nav className="space-y-1">
                        {navItems.map((item) => {
                            const Icon = item.icon;
                            const isActive = location.pathname === item.href;

                            return (
                                <Link
                                    key={item.href}
                                    to={item.href}
                                    className={`
                    flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors
                    ${isActive
                                            ? "bg-purple-600 text-white"
                                            : "text-slate-300 hover:text-white hover:bg-slate-800"
                                        }
                  `}
                                >
                                    <Icon className="h-5 w-5" />
                                    {item.title}
                                </Link>
                            );
                        })}
                    </nav>
                </div>

                <div className="absolute bottom-0 w-full p-4 border-t border-slate-800">
                    <Button
                        variant="ghost"
                        onClick={handleSignOut}
                        className="w-full justify-start text-slate-300 hover:text-red-400 hover:bg-slate-800 gap-3"
                    >
                        <LogOut className="h-5 w-5" />
                        Sign Out
                    </Button>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 min-w-0">
                <div className="md:hidden p-4 bg-white border-b flex items-center justify-between">
                    <div className="font-semibold text-lg text-slate-900">Platform Admin</div>
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setIsMobileOpen(true)}
                    >
                        <Menu className="h-6 w-6" />
                    </Button>
                </div>

                <div className="p-8">
                    <Outlet />
                </div>
            </main>
        </div>
    );
}
