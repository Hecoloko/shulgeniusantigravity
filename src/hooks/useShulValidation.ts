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

type AppRole = 'super_admin' | 'shul_admin' | 'gabbai' | 'accountant' | 'webmaster' | 'member';

interface UseShulValidationOptions {
  /** If provided, user must have at least one of these roles to access */
  requiredRoles?: AppRole[];
}

interface UseShulValidationResult {
  shul: ShulData | null;
  loading: boolean;
  error: string | null;
  userId: string | null;
  roles: AppRole[];
  isAdmin: boolean;
  refetch: () => Promise<void>;
}

/**
 * Hook to validate that the current user has a valid shul association.
 * Enforces the rule: A user can NEVER be in a shul context unless:
 * 1. The shul exists in the database
 * 2. The user has a proper link to that shul
 * 3. (Optional) The user has one of the required roles
 * 
 * Redirects to auth if no session, or shows error and signs out if shul doesn't exist.
 */
export function useShulValidation(options?: UseShulValidationOptions): UseShulValidationResult {
  const navigate = useNavigate();
  const [shul, setShul] = useState<ShulData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);

  const validateShul = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Check session - always get fresh session
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError) {
        console.error("Session error:", sessionError);
        navigate("/auth");
        return;
      }
      
      if (!session) {
        navigate("/auth");
        return;
      }

      const currentUserId = session.user.id;
      console.log("Validating shul for user:", currentUserId, session.user.email);
      setUserId(currentUserId);

      // Fetch user record to get shul_id - use fresh query
      const { data: userData, error: userError } = await supabase
        .from("users")
        .select("shul_id")
        .eq("id", currentUserId)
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

      console.log("Shul validated:", shulData.id, shulData.name);

      // CRITICAL: Fetch ALL roles for this user (not just one)
      const { data: rolesData, error: roleError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", currentUserId)
        .eq("shul_id", shulData.id);

      console.log("Roles query for user:", currentUserId, "in shul:", shulData.id, "Result:", rolesData, "Error:", roleError);

      if (roleError) {
        console.error("Error fetching user roles:", roleError);
      }

      if (!rolesData || rolesData.length === 0) {
        console.error("User has no roles in shul:", shulData.id, "User ID:", currentUserId);
        setError("You don't have access to this shul.");
        toast.error("Access denied. You don't have permission for this shul.");
        await supabase.auth.signOut();
        navigate("/auth");
        return;
      }

      // Extract role names
      const userRoles = rolesData.map(r => r.role) as AppRole[];
      const userIsAdmin = userRoles.includes('shul_admin') || userRoles.includes('super_admin');
      
      // Check required roles if specified
      if (options?.requiredRoles && options.requiredRoles.length > 0) {
        const hasRequiredRole = options.requiredRoles.some(role => userRoles.includes(role));
        if (!hasRequiredRole) {
          console.error("User lacks required role. Has:", userRoles, "Needs one of:", options.requiredRoles);
          setError("You don't have permission to access this page.");
          
          // Redirect non-admins to member portal instead of signing out
          if (!userIsAdmin) {
            toast.error("Admin access required. Redirecting to member portal.");
            navigate(`/s/${shulData.slug}/portal`);
          } else {
            toast.error("Access denied. Missing required permissions.");
          }
          return;
        }
      }

      // All validations passed - user can access the shul
      setShul(shulData);
      setRoles(userRoles);
      setIsAdmin(userIsAdmin);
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
  }, [navigate, options?.requiredRoles]);

  useEffect(() => {
    validateShul();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        setShul(null);
        setUserId(null);
        setRoles([]);
        setIsAdmin(false);
        navigate("/auth");
      } else if (event === 'SIGNED_IN') {
        // Re-validate on sign in
        validateShul();
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate, validateShul]);

  return { shul, loading, error, userId, roles, isAdmin, refetch: validateShul };
}
