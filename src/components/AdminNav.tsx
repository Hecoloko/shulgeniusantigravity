import { useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Users,
  CreditCard,
  BarChart3,
  DollarSign,
  Settings,
  FileText,
  Armchair,
  Activity,
  LayoutDashboard,
  Mail,
  Building2,
  ShieldAlert,
  Globe,
  Calendar,
  ChevronDown,
  ChevronRight,
  Shield // Using Shield as a icon for the main Platform Admin button
} from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

const navItems = [
  { path: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { path: "/members", label: "Members", icon: Users },
  { path: "/invoices", label: "Invoices", icon: CreditCard },
  { path: "/campaigns", label: "Campaigns", icon: DollarSign },
  { path: "/activity-log", label: "Activity Log", icon: Activity },
  { path: "/reports", label: "Reports", icon: BarChart3 },
  { path: "/statements", label: "Statements", icon: FileText },
  { path: "/accounts-payable", label: "Accounts Payable", icon: DollarSign },
  { path: "/communications", label: "Communications", icon: Mail },
  { path: "/forms", label: "Forms", icon: FileText },
  { path: "/events", label: "Events", icon: Calendar },
  { path: "/seating", label: "Seating", icon: Armchair },
  { path: "/settings", label: "Settings", icon: Settings },
];

const NavButton = ({ item, isActive, isPlatform }: { item: any; isActive: boolean; isPlatform?: boolean }) => {
  const navigate = useNavigate();
  const Icon = item.icon;

  return (
    <Button
      variant={isActive ? "secondary" : "ghost"}
      onClick={() => navigate(item.path)}
      className={`w-full justify-start mb-1
        ${isActive ? "font-semibold bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"}
        ${isPlatform ? "pl-8 text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50" : ""}
      `}
    >
      <Icon className={`h-4 w-4 mr-3 ${isPlatform ? "text-indigo-500" : ""}`} />
      {item.label}
    </Button>
  );
};

export const AdminNav = ({ className }: { className?: string }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const [isPlatformOpen, setIsPlatformOpen] = useState(true);

  useEffect(() => {
    const checkRole = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const { data: roles } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", session.user.id)
        .eq("role", "platform_admin");

      if (roles && roles.length > 0) {
        setIsPlatformAdmin(true);
      }
    };
    checkRole();
  }, []);

  return (
    <nav className={`flex flex-col gap-2 ${className}`}>
      <div className="space-y-1">
        {navItems.map((item) => (
          <NavButton
            key={item.path}
            item={item}
            isActive={location.pathname === item.path}
          />
        ))}
      </div>

      {isPlatformAdmin && (
        <div className="pt-4 mt-4 border-t border-border">
          <Collapsible open={isPlatformOpen} onOpenChange={setIsPlatformOpen} className="space-y-1">
            <CollapsibleTrigger asChild>
              <Button variant="ghost" className="w-full justify-between hover:bg-muted/50 group">
                <div className="flex items-center">
                  <Shield className="h-4 w-4 mr-3 text-indigo-600" />
                  <span className="font-semibold text-indigo-600 group-hover:text-indigo-700">Platform Admin</span>
                </div>
                {isPlatformOpen ? (
                  <ChevronDown className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                )}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-1 pt-1">
              <NavButton
                item={{ path: "/platform/shuls", label: "Shuls", icon: Building2 }}
                isActive={location.pathname === "/platform/shuls"}
                isPlatform
              />
              <NavButton
                item={{ path: "/platform/users", label: "Global Members", icon: Globe }}
                isActive={location.pathname === "/platform/users"}
                isPlatform
              />
              <NavButton
                item={{ path: "/platform/admins", label: "Admins", icon: ShieldAlert }}
                isActive={location.pathname === "/platform/admins"}
                isPlatform
              />
            </CollapsibleContent>
          </Collapsible>
        </div>
      )}
    </nav>
  );
};
