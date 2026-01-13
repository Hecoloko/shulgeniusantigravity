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
  Calendar,
  ChevronDown,
  ChevronRight,
  Shield,
  RefreshCw,
  MoreHorizontal,
  ScrollText
} from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

// Essential Items + Enter Aliyahs
const mainNavItems = [
  { path: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { path: "/members", label: "Members", icon: Users },
  { path: "/invoices", label: "Invoices", icon: CreditCard },
  { path: "/campaigns", label: "Campaigns", icon: DollarSign },
  { path: "/enter-aliyahs", label: "Enter Aliyahs", icon: ScrollText },
];

// Items to move to "Coming Soon" / "More"
const moreNavItems = [
  { path: "/activity-log", label: "Activity Log", icon: Activity },
  { path: "/reports", label: "Reports", icon: BarChart3 },
  { path: "/statements", label: "Statements", icon: FileText },
  { path: "/accounts-payable", label: "Accounts Payable", icon: DollarSign },
  { path: "/communications", label: "Communications", icon: Mail },
  { path: "/forms", label: "Forms", icon: FileText },
  { path: "/events", label: "Events", icon: Calendar },
  { path: "/seating", label: "Seating", icon: Armchair },
];

const NavButton = ({ item, isActive, isPlatform, onClick }: { item: any; isActive: boolean; isPlatform?: boolean, onClick?: () => void }) => {
  const navigate = useNavigate();
  const Icon = item.icon;

  return (
    <Button
      variant={isActive ? "secondary" : "ghost"}
      onClick={() => {
        if (onClick) onClick();
        else navigate(item.path);
      }}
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
  const [showMoreDialog, setShowMoreDialog] = useState(false);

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
        {mainNavItems.map((item) => (
          <NavButton
            key={item.path}
            item={item}
            isActive={location.pathname === item.path}
          />
        ))}

        <Dialog open={showMoreDialog} onOpenChange={setShowMoreDialog}>
          <DialogTrigger asChild>
            <Button
              variant="ghost"
              className="w-full justify-start mb-1 text-muted-foreground hover:text-foreground"
            >
              <MoreHorizontal className="h-4 w-4 mr-3" />
              More Applications...
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Coming Soon</DialogTitle>
              <DialogDescription>
                Additional modules and features currently in development.
              </DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-2 py-4">
              {moreNavItems.map((item) => (
                <Button
                  key={item.path}
                  variant="outline"
                  className="h-24 flex-col gap-2 hover:border-primary hover:text-primary"
                  onClick={() => {
                    setShowMoreDialog(false);
                    navigate(item.path);
                  }}
                >
                  <item.icon className="h-6 w-6" />
                  {item.label}
                </Button>
              ))}
            </div>
          </DialogContent>
        </Dialog>

        <NavButton
          item={{ path: "/settings", label: "Settings", icon: Settings }}
          isActive={location.pathname === "/settings"}
        />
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
                item={{ path: "/billing", label: "Billing & Subscription", icon: RefreshCw }}
                isActive={location.pathname === "/billing"}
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
