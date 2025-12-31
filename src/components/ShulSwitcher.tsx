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
import { useShulContext } from "@/contexts/ShulContext";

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
  const { activeShul, setActiveShul, userId, refetch } = useShulContext();
  const [shuls, setShuls] = useState<Shul[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchUserShuls = async () => {
      if (!userId) {
        setLoading(false);
        return;
      }

      try {
        // Get all shuls the user has roles in
        const { data: userRoles, error: rolesError } = await supabase
          .from("user_roles")
          .select("shul_id")
          .eq("user_id", userId);

        if (rolesError) {
          console.error("Error fetching user roles:", rolesError);
          setLoading(false);
          return;
        }

        if (!userRoles || userRoles.length === 0) {
          // User might be a new admin - check users table
          const { data: userData, error: userError } = await supabase
            .from("users")
            .select("shul_id")
            .eq("id", userId)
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
          }
          setLoading(false);
          return;
        }

        const shulIds = [...new Set(userRoles.map((r) => r.shul_id).filter(id => id !== null))];

        // Get shul details
        const { data: shulsData, error: shulsError } = await supabase
          .from("shuls")
          .select("id, name, slug")
          .in("id", shulIds);

        if (shulsError) {
          console.error("Error fetching shuls:", shulsError);
          setLoading(false);
          return;
        }

        setShuls(shulsData || []);
      } catch (error) {
        console.error("Error in fetchUserShuls:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchUserShuls();
  }, [userId]);

  const handleShulSwitch = async (shul: Shul) => {
    if (shul.id === activeShul?.id) return;

    try {
      if (!userId) return;

      console.log('[ShulSwitcher] Switching shul:', {
        fromShulId: activeShul?.id,
        fromShulName: activeShul?.name,
        toShulId: shul.id,
        toShulName: shul.name,
        userId
      });

      // Update user's current shul_id in users table
      const { error } = await supabase
        .from("users")
        .update({ shul_id: shul.id })
        .eq("id", userId);

      if (error) {
        console.error('Error updating shul_id:', error);
        toast.error("Failed to switch shul");
        return;
      }

      // Update the context
      setActiveShul({
        id: shul.id,
        name: shul.name,
        slug: shul.slug
      });

      onShulChange?.(shul);
      toast.success(`Switched to ${shul.name}`);

      // Refetch context to ensure roles are updated for new shul
      await refetch();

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
            {activeShul?.name || currentShulName || "Your Shul"}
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
              {activeShul?.name || currentShulName || "Your Shul"}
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
            {activeShul?.id === shul.id && (
              <Check className="h-4 w-4 text-primary" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
