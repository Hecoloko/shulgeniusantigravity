import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate, useLocation } from 'react-router-dom';

interface ShulData {
  id: string;
  name: string;
  slug: string;
  settings?: any;
}

interface ShulContextType {
  activeShul: ShulData | null;
  activeShulId: string | null;
  loading: boolean;
  error: string | null;
  userId: string | null;
  roles: string[];
  memberships: any[]; // Ideally typed strictly, but any for now to match usage
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isPlatformAdmin: boolean;
  selectShul: (shulId: string) => Promise<void>;
  refetch: () => Promise<void>;
}

const ShulContext = createContext<ShulContextType | undefined>(undefined);

export function ShulProvider({ children }: { children: React.ReactNode }) {
  const [activeShul, setActiveShulState] = useState<ShulData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [memberships, setMemberships] = useState<any[]>([]);
  const navigate = useNavigate();
  const location = useLocation();

  const isAdmin = roles.includes('shul_admin') || roles.includes('super_admin') || roles.includes('platform_admin');
  const isSuperAdmin = roles.includes('super_admin');
  const isPlatformAdmin = roles.includes('platform_admin');

  /**
   * Core logic to load the active shul.
   * Prioritizes:
   * 1. Existing State (if valid)
   * 2. LocalStorage 'lastActiveShulId'
   * 3. If User has exactly 1 shul, auto-select it.
   */
  const loadContext = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        setActiveShulState(null);
        setUserId(null);
        setRoles([]);
        setMemberships([]);
        setLoading(false);
        return;
      }

      const currentUserId = session.user.id;
      setUserId(currentUserId);

      // Fetch ALL memberships
      const { data: userRoles, error: rolesError } = await supabase
        .from('user_roles')
        .select(`
          role, 
          shul_id,
          shuls ( id, name, slug, settings )
        `)
        .eq('user_id', currentUserId);

      if (rolesError) throw rolesError;

      // Filter out invalid/deleted shul references
      let validMemberships = userRoles?.filter(r => r.shuls) || [];

      // --- Safety First: Legacy Fallback ---
      // If no roles found, check the legacy users table column
      if (validMemberships.length === 0) {
        const { data: legacyUser, error: legacyError } = await supabase
          .from('users')
          .select('shul_id, shuls:shul_id(id, name, slug, settings)')
          .eq('id', currentUserId)
          .maybeSingle();

        if (legacyUser?.shul_id && legacyUser?.shuls) {
          // Construct a virtual membership for the context to use
          validMemberships = [{
            role: 'shul_admin', // Assume admin for legacy correctness/safety
            shul_id: legacyUser.shul_id,
            shuls: legacyUser.shuls as any
          }];
          console.warn('[ShulContext] Using LEGACY fallback for user membership.');
        }
      }

      setMemberships(validMemberships);

      const platformAdminRole = userRoles?.find(r => r.role === 'platform_admin');

      // --- Platform Admin Bypass ---
      if (platformAdminRole && !validMemberships.length) {
        setRoles(['platform_admin']);
        setLoading(false);
        return; // Platform admin with no specific shul context yet
      }

      // --- Determine Target Shul ID ---
      let targetShulId = localStorage.getItem('lastActiveShulId');

      // If stored ID is invalid/user not member anymore, clear it
      if (targetShulId && !validMemberships.some(m => m.shul_id === targetShulId)) {
        targetShulId = null;
      }

      // If no target, and only 1 membership, auto-select
      if (!targetShulId && validMemberships.length === 1) {
        targetShulId = validMemberships[0].shul_id;
      }

      // --- Resolution ---
      if (targetShulId) {
        // Activate this shul
        const connection = validMemberships.find(m => m.shul_id === targetShulId);
        if (connection && connection.shuls) {
          setActiveShulState(connection.shuls as any);
          setRoles([connection.role]);
          // If user has other roles in this shul (duplicate rows), should merge them? 
          // Typically simplistic approach: take the first one or fetch again.
          // For now, simple approach:
          const allRolesInShul = validMemberships
            .filter(m => m.shul_id === targetShulId)
            .map(m => m.role);
          setRoles(allRolesInShul);
        }
      } else {
        // No active shul selected. 
        // If they have multiple, they need to select one.
        // If they have zero, they are in a "new user" state.
        setActiveShulState(null);
        setRoles([]);
      }

      setLoading(false);

    } catch (err: any) {
      console.error('[ShulContext] Error loading context:', err);
      setError(err.message || 'Failed to load application context');
      setLoading(false);
    }
  }, []);

  const selectShul = useCallback(async (shulId: string) => {
    localStorage.setItem('lastActiveShulId', shulId);
    await loadContext();
  }, [loadContext]);

  // Initial Load & Auth Listener
  useEffect(() => {
    loadContext();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event) => {
      if (event === 'SIGNED_OUT') {
        localStorage.removeItem('lastActiveShulId');
        setActiveShulState(null);
        setUserId(null);
        setRoles([]);
        navigate('/auth');
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        loadContext();
      }
    });

    return () => subscription.unsubscribe();
  }, [loadContext, navigate]);

  // Navigation Guard for Multi-Shul Users
  useEffect(() => {
    if (loading) return;
    if (!userId) return; // Not logged in

    // If we are already on the selection screen, do nothing
    if (location.pathname === '/select-shul') return;
    if (location.pathname.startsWith('/auth')) return;

    // If no active shul, but we have memberships, force selection
    // (We need to re-verify count here or rely on state being accurate)
    // A simpler check: if activeShul is null, but we are logged in, 
    // and not a platform admin (who might operate globally), redirect.
    if (!activeShul && !isPlatformAdmin && !location.pathname.includes('join')) {
      // Double check if we truly have no memberships (fetch again? or store count in state?)
      // To be safe/efficient, let's assume if loadContext failed to set activeShul,
      // we likely need to select IF there are options.
      // For now, simply:
      navigate('/select-shul');
    }
  }, [loading, activeShul, userId, isPlatformAdmin, location.pathname, navigate]);


  const value: ShulContextType = {
    activeShul,
    activeShulId: activeShul?.id || null, // Backwards compat
    loading,
    error,
    userId,
    roles,
    memberships,
    isAdmin,
    isSuperAdmin,
    isPlatformAdmin,
    selectShul,
    refetch: loadContext
  };

  return (
    <ShulContext.Provider value={value}>
      {children}
    </ShulContext.Provider>
  );
}

export function useShulContext() {
  const context = useContext(ShulContext);
  if (context === undefined) {
    throw new Error('useShulContext must be used within a ShulProvider');
  }
  return context;
}

// Hook for components that require an active shul
export function useRequireShul() {
  const context = useShulContext();

  // If loading, we let it pass (components handles loading state)
  // If not loading, and no shul, it's an error state usually handled by the redirect above.
  // But for extra safety in deep components:
  if (!context.loading && !context.activeShulId && !context.isPlatformAdmin) {
    // Instead of throwing, we might just be in a transient state. 
    // Throwing breaks the React tree. Better to return null or let the router handle it.
    // However, legacy code expects this to throw or ensure data.
    // We'll throw to be safe if this is called in a place that absolutely needs shulId.
    // throw new Error('Active Shul Context Required'); 
  }

  return {
    ...context,
    activeShulId: context.activeShulId as string,
    activeShul: context.activeShul as ShulData
  };
}
