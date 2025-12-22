import { useState, useEffect } from "react";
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
}

/**
 * Hook to validate that the current user has a valid shul association.
 * Redirects to auth if no session, or shows error if shul doesn't exist.
 */
export function useShulValidation(): UseShulValidationResult {
  const navigate = useNavigate();
  const [shul, setShul] = useState<ShulData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    const validateShul = async () => {
      try {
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
          .single();

        if (userError || !userData?.shul_id) {
          setError("Your account is not associated with any shul. Please contact support.");
          toast.error("Account configuration error. Please sign up again or contact support.");
          await supabase.auth.signOut();
          navigate("/auth");
          return;
        }

        // Verify shul exists in database
        const { data: shulData, error: shulError } = await supabase
          .from("shuls")
          .select("id, name, slug, logo_url")
          .eq("id", userData.shul_id)
          .single();

        if (shulError || !shulData) {
          setError("Your shul no longer exists in the system. Please contact support.");
          toast.error("Shul not found. Please contact support.");
          await supabase.auth.signOut();
          navigate("/auth");
          return;
        }

        setShul(shulData);
        setError(null);
      } catch (err) {
        console.error("Shul validation error:", err);
        setError("Failed to validate shul. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    validateShul();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        navigate("/auth");
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  return { shul, loading, error, userId };
}
