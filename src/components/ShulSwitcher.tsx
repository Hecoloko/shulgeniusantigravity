import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Building2, ChevronDown, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface Shul {
  id: string;
  name: string;
  slug: string;
}

interface ShulSwitcherProps {
  currentShulName?: string;
  onShulChange?: (shul: Shul) => void;
}

export const ShulSwitcher = ({ currentShulName, onShulChange }: ShulSwitcherProps) => {
  const [shuls, setShuls] = useState<Shul[]>([]);
  const [currentShul, setCurrentShul] = useState<Shul | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchUserShuls = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        // Get all shuls the user has roles in
        const { data: userRoles, error: rolesError } = await supabase
          .from("user_roles")
          .select("shul_id")
          .eq("user_id", user.id);

        if (rolesError) {
          console.error("Error fetching user roles:", rolesError);
          return;
        }

        if (!userRoles || userRoles.length === 0) {
          // User might be a new admin - check users table
          const { data: userData, error: userError } = await supabase
            .from("users")
            .select("shul_id")
            .eq("id", user.id)
            .single();

          if (userError || !userData?.shul_id) {
            setLoading(false);
            return;
          }

          const { data: shulData } = await supabase
            .from("shuls")
            .select("id, name, slug")
            .eq("id", userData.shul_id)
            .single();

          if (shulData) {
            setShuls([shulData]);
            setCurrentShul(shulData);
          }
          setLoading(false);
          return;
        }

        const shulIds = [...new Set(userRoles.map((r) => r.shul_id))];

        // Get shul details
        const { data: shulsData, error: shulsError } = await supabase
          .from("shuls")
          .select("id, name, slug")
          .in("id", shulIds);

        if (shulsError) {
          console.error("Error fetching shuls:", shulsError);
          return;
        }

        setShuls(shulsData || []);

        // Set current shul based on users table
        const { data: userData } = await supabase
          .from("users")
          .select("shul_id")
          .eq("id", user.id)
          .single();

        const current = shulsData?.find((s) => s.id === userData?.shul_id);
        setCurrentShul(current || shulsData?.[0] || null);
      } catch (error) {
        console.error("Error in fetchUserShuls:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchUserShuls();
  }, []);

  const handleShulSwitch = async (shul: Shul) => {
    if (shul.id === currentShul?.id) return;

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Update user's current shul_id in users table
      const { error } = await supabase
        .from("users")
        .update({ shul_id: shul.id })
        .eq("id", user.id);

      if (error) {
        toast.error("Failed to switch shul");
        return;
      }

      setCurrentShul(shul);
      onShulChange?.(shul);
      toast.success(`Switched to ${shul.name}`);
      
      // Reload page to refresh all data for new shul context
      window.location.reload();
    } catch (error) {
      console.error("Error switching shul:", error);
      toast.error("Failed to switch shul");
    }
  };

  // Don't show switcher if user only has access to one shul
  if (loading) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
      </div>
    );
  }

  if (shuls.length <= 1) {
    return (
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-lg bg-gradient-primary flex items-center justify-center">
          <Building2 className="h-5 w-5 text-primary-foreground" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-primary">
            {currentShul?.name || currentShulName || "Your Shul"}
          </h1>
          <p className="text-sm text-muted-foreground">Admin Dashboard</p>
        </div>
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="flex items-center gap-3 h-auto py-2 px-3 hover:bg-accent">
          <div className="h-10 w-10 rounded-lg bg-gradient-primary flex items-center justify-center">
            <Building2 className="h-5 w-5 text-primary-foreground" />
          </div>
          <div className="text-left">
            <h1 className="text-xl font-bold text-primary">
              {currentShul?.name || currentShulName || "Your Shul"}
            </h1>
            <p className="text-sm text-muted-foreground">Admin Dashboard</p>
          </div>
          <ChevronDown className="h-4 w-4 text-muted-foreground ml-2" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Switch Organization</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {shuls.map((shul) => (
          <DropdownMenuItem
            key={shul.id}
            onClick={() => handleShulSwitch(shul)}
            className="flex items-center justify-between cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-muted-foreground" />
              <span>{shul.name}</span>
            </div>
            {currentShul?.id === shul.id && (
              <Check className="h-4 w-4 text-primary" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
