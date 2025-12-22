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
  LayoutDashboard
} from "lucide-react";

const navItems = [
  { path: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { path: "/members", label: "Members", icon: Users },
  { path: "/invoices", label: "Invoices", icon: CreditCard },
  { path: "/campaigns", label: "Campaigns", icon: DollarSign },
  { path: "/activity-log", label: "Activity Log", icon: Activity },
  { path: "/reports", label: "Reports", icon: BarChart3 },
  { path: "/forms", label: "Forms", icon: FileText },
  { path: "/seating", label: "Seating", icon: Armchair },
  { path: "/settings", label: "Settings", icon: Settings },
];

export const AdminNav = () => {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <nav className="flex gap-2 overflow-x-auto">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = location.pathname === item.path;
        
        return (
          <Button
            key={item.path}
            variant="ghost"
            onClick={() => navigate(item.path)}
            className={isActive ? "font-semibold bg-primary/10" : ""}
          >
            <Icon className="h-4 w-4 mr-2" />
            {item.label}
          </Button>
        );
      })}
    </nav>
  );
};
