import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface ShulData {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
}

type AppRole =
  | "super_admin"
  | "shul_admin"
  | "gabbai"
  | "accountant"
  | "webmaster"
  | "member";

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
 */
export function useShulValidation(
  options?: UseShulValidationOptions,
): UseShulValidationResult {
  const navigate = useNavigate();
  const [shul, setShul] = useState<ShulData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);

  // Prevent overlapping validations (can otherwise cause "infinite loading")
  const inFlightRef = useRef(false);

  // Make required roles dependency stable even if callers pass array literals
  const requiredRolesKey = (options?.requiredRoles ?? []).slice().sort().join("|");

  const validateShul = useCallback(async (isBackground = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    try {
      if (!isBackground) {
        setLoading(true);
      }
      setError(null);

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session) {
        navigate("/auth");
        return;
      }

      // ... existing logic ...

      // (Optimization: If we are in background and user/shul hasn't changed, we could skip fetching)
      // For now, let's just run the checks but silent the loader.

      const currentUserId = session.user.id;
      setUserId(currentUserId);

      // 1. Get ALL roles for this user first
      const { data: allRoles, error: rolesError } = await supabase
        .from("user_roles")
        .select("role, shul_id")
        .eq("user_id", currentUserId);

      if (rolesError) {
        console.error("Error fetching user roles:", rolesError);
        throw rolesError;
      }

      const globalRoles = allRoles?.filter(r => !r.shul_id).map(r => r.role) || [];
      const isPlatformAdmin = globalRoles.includes("platform_admin");

      // 2. Get User's Shul Association
      const { data: userData, error: userError } = await supabase
        .from("users")
        .select("shul_id")
        .eq("id", currentUserId)
        .maybeSingle();

      let targetShulId = userData?.shul_id;

      // If no shul association but is Platform Admin, pick the first available shul to use as context
      if (!targetShulId && isPlatformAdmin) {
        const { data: anyShul } = await supabase
          .from("shuls")
          .select("id")
          .limit(1)
          .maybeSingle();
        targetShulId = anyShul?.id;
      }

      if (!targetShulId) {
        console.error("User has no shul_id and no fallback found");
        setError("Your account is not properly configured.");
        await supabase.auth.signOut();
        navigate("/auth");
        return;
      }

      // 3. Fetch Shul Data
      const { data: shulData, error: shulError } = await supabase
        .from("shuls")
        .select("id, name, slug, logo_url")
        .eq("id", targetShulId)
        .maybeSingle();

      if (shulError || !shulData) {
        console.error("Error fetching shul:", shulError);
        setError("Failed to load shul data.");
        await supabase.auth.signOut();
        navigate("/auth");
        return;
      }

      // 4. Construct effective roles for this context
      // Filter roles that are either Global (null shul_id) or match the target shul
      const effectiveRoles = allRoles
        ?.filter(r => r.shul_id === null || r.shul_id === targetShulId)
        .map(r => r.role as AppRole) || [];

      const userRoles = effectiveRoles;

      if (userRoles.length === 0 && !isPlatformAdmin) {
        console.error("User has no roles in shul:", shulData.id);
        setError("You don't have access to this shul.");
        await supabase.auth.signOut();
        navigate("/auth");
        return;
      }

      console.log("[useShulValidation] Effective roles:", userRoles, "Is Platform Admin:", isPlatformAdmin);
      const userIsAdmin =
        userRoles.includes("shul_admin") ||
        userRoles.includes("super_admin") ||
        userRoles.includes("platform_admin");

      const requiredRoles = requiredRolesKey
        ? (requiredRolesKey.split("|") as AppRole[])
        : [];

      if (requiredRoles.length > 0) {
        const hasRequiredRole = requiredRoles.some((r) => userRoles.includes(r));
        if (!hasRequiredRole) {
          setError("You don't have permission to access this page.");

          // For member-only users trying to hit admin pages, send them to their portal.
          if (!userIsAdmin) {
            toast.error("Admin access required. Redirecting to member portal.");
            navigate(`/s/${shulData.slug}/portal`);
          } else {
            toast.error("Access denied. Missing required permissions.");
          }
          return;
        }
      }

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
      inFlightRef.current = false;
      setLoading(false);
    }
  }, [navigate, requiredRolesKey]);

  useEffect(() => {
    validateShul();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        setShul(null);
        setUserId(null);
        setRoles([]);
        setIsAdmin(false);
        navigate("/auth");
        return;
      }

      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        // Defer to avoid calling other auth methods inside the callback.
        setTimeout(() => {
          validateShul(true); // Run in background mode
        }, 0);
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate, validateShul]);

  return { shul, loading, error, userId, roles, isAdmin, refetch: validateShul };
}
