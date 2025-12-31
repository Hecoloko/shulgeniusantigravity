import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate } from 'react-router-dom';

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
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isPlatformAdmin: boolean;
  setActiveShul: (shul: ShulData) => void;
  refetch: () => Promise<void>;
}

const ShulContext = createContext<ShulContextType | undefined>(undefined);

export function ShulProvider({ children }: { children: React.ReactNode }) {
  const [activeShul, setActiveShulState] = useState<ShulData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const navigate = useNavigate();

  const isAdmin = roles.includes('shul_admin') || roles.includes('super_admin') || roles.includes('platform_admin');
  const isSuperAdmin = roles.includes('super_admin');
  const isPlatformAdmin = roles.includes('platform_admin');

  const loadActiveShul = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        setActiveShulState(null);
        setUserId(null);
        setRoles([]);
        setLoading(false);
        return;
      }

      const currentUserId = session.user.id;
      setUserId(currentUserId);

      // Get user's current shul_id from users table
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('shul_id')
        .eq('id', currentUserId)
        .single();

      // IF platform_admin, we don't strictly need a shul_id on the user record 
      // check roles first before shul check
      const { data: globalRolesData } = await supabase
        .from('user_roles')
        .select('role, shul_id')
        .eq('user_id', currentUserId);

      const globalRoles = globalRolesData?.map(r => r.role) || [];
      const hasPlatformAdmin = globalRoles.includes('platform_admin');

      if (hasPlatformAdmin) {
        setRoles(globalRoles);
        // If they have a shul_id, load it, otherwise don't error
        if (userData?.shul_id) {
          const { data: shulData, error: shulError } = await supabase
            .from('shuls')
            .select('id, name, slug, settings')
            .eq('id', userData.shul_id)
            .single();
          if (shulData) setActiveShulState(shulData);
        }
        setLoading(false);
        return;
      }

      if (userError || !userData?.shul_id) {
        setError('No shul associated with user account');
        setLoading(false);
        return;
      }

      // Get shul details
      const { data: shulData, error: shulError } = await supabase
        .from('shuls')
        .select('id, name, slug, settings')
        .eq('id', userData.shul_id)
        .single();

      if (shulError || !shulData) {
        setError('Failed to load shul information');
        setLoading(false);
        return;
      }

      setActiveShulState(shulData);

      // Get user roles for this shul
      const userRoles = globalRolesData?.filter(r => r.shul_id === userData.shul_id).map(r => r.role) || [];
      setRoles(userRoles);

      // Log for debugging
      console.log('[ShulContext] Loaded active shul:', {
        userId: currentUserId,
        shulId: shulData.id,
        shulName: shulData.name,
        roles: userRoles
      });

      setLoading(false);
    } catch (err: any) {
      console.error('[ShulContext] Error loading shul:', err);
      setError(err.message || 'Failed to load shul context');
      setLoading(false);
    }
  }, []);

  const setActiveShul = useCallback((shul: ShulData) => {
    console.log('[ShulContext] Setting active shul:', {
      shulId: shul.id,
      shulName: shul.name
    });
    setActiveShulState(shul);
  }, []);

  useEffect(() => {
    loadActiveShul();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      console.log('[ShulContext] Auth state changed:', event);
      if (event === 'SIGNED_OUT') {
        setActiveShulState(null);
        setUserId(null);
        setRoles([]);
        navigate('/auth');
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        loadActiveShul();
      }
    });

    return () => subscription.unsubscribe();
  }, [loadActiveShul, navigate]);

  const value: ShulContextType = {
    activeShul,
    activeShulId: activeShul?.id || null,
    loading,
    error,
    userId,
    roles,
    isAdmin,
    isSuperAdmin,
    isPlatformAdmin,
    setActiveShul,
    refetch: loadActiveShul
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

  if (!context.loading && !context.activeShulId) {
    throw new Error('No active shul - user must be associated with a shul');
  }

  return {
    ...context,
    activeShulId: context.activeShulId as string, // Assert non-null when not loading
    activeShul: context.activeShul as ShulData
  };
}
