import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface ShulData {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
}

interface UseShulValidationResult {
  shul: ShulData | null;
  loading: boolean;
  error: string | null;
  userId: string | null;
  refetch: () => Promise<void>;
}

/**
 * Hook to validate that the current user has a valid shul association.
 * Enforces the rule: A user can NEVER be in a shul context unless:
 * 1. The shul exists in the database
 * 2. The user has a proper link to that shul
 * 
 * Redirects to auth if no session, or shows error and signs out if shul doesn't exist.
 */
export function useShulValidation(): UseShulValidationResult {
  const navigate = useNavigate();
  const [shul, setShul] = useState<ShulData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  const validateShul = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Check session
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        navigate("/auth");
        return;
      }

      setUserId(session.user.id);

      // Fetch user record to get shul_id
      const { data: userData, error: userError } = await supabase
        .from("users")
        .select("shul_id")
        .eq("id", session.user.id)
        .maybeSingle();

      if (userError) {
        console.error("Error fetching user:", userError);
        setError("Failed to load user data. Please try again.");
        toast.error("Failed to load user data. Please sign in again.");
        await supabase.auth.signOut();
        navigate("/auth");
        return;
      }

      // CRITICAL: User record MUST exist with a shul_id
      if (!userData || !userData.shul_id) {
        console.error("User record missing or has no shul_id");
        setError("Your account is not properly configured. Please sign up again.");
        toast.error("Account setup incomplete. Please sign up again or contact support.");
        await supabase.auth.signOut();
        navigate("/auth");
        return;
      }

      // CRITICAL: Verify shul exists in database (prevents phantom shul state)
      const { data: shulData, error: shulError } = await supabase
        .from("shuls")
        .select("id, name, slug, logo_url")
        .eq("id", userData.shul_id)
        .maybeSingle();

      if (shulError) {
        console.error("Error fetching shul:", shulError);
        setError("Failed to load shul data. Please try again.");
        toast.error("Failed to load your shul. Please sign in again.");
        await supabase.auth.signOut();
        navigate("/auth");
        return;
      }

      // CRITICAL: Shul MUST exist - block access if not
      if (!shulData) {
        console.error("Shul does not exist for user's shul_id:", userData.shul_id);
        setError("Your shul no longer exists. Please contact support.");
        toast.error("Shul not found. Your account may need to be reconfigured.");
        await supabase.auth.signOut();
        navigate("/auth");
        return;
      }

      // CRITICAL: Verify user has a role in this shul
      const { data: roleData, error: roleError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", session.user.id)
        .eq("shul_id", shulData.id)
        .maybeSingle();

      if (roleError) {
        console.error("Error fetching user role:", roleError);
        // Don't block on role fetch error, but log it
      }

      if (!roleData) {
        console.error("User has no role in shul:", shulData.id);
        setError("You don't have access to this shul.");
        toast.error("Access denied. You don't have permission for this shul.");
        await supabase.auth.signOut();
        navigate("/auth");
        return;
      }

      // All validations passed - user can access the shul
      setShul(shulData);
      setError(null);
    } catch (err) {
      console.error("Shul validation error:", err);
      setError("An unexpected error occurred. Please try again.");
      toast.error("Something went wrong. Please sign in again.");
      await supabase.auth.signOut();
      navigate("/auth");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    validateShul();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        setShul(null);
        setUserId(null);
        navigate("/auth");
      } else if (event === 'SIGNED_IN') {
        // Re-validate on sign in
        validateShul();
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate, validateShul]);

  return { shul, loading, error, userId, refetch: validateShul };
}
