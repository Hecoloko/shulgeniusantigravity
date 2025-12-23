import { useMemo } from 'react';

const BASE_DOMAIN = 'shulgenius.primeairupstate.com';

interface TenantInfo {
  slug: string | null;
  isSubdomainMode: boolean;
  baseDomain: string;
  tenantUrl: (slug: string, path?: string) => string;
}

/**
 * Hook to handle tenant (shul) routing.
 * 
 * In production: Extracts shul slug from subdomain (e.g., ksdp.shulgenius.primeairupstate.com)
 * In development: Falls back to path-based routing (e.g., /s/ksdp)
 * 
 * Controlled by VITE_USE_SUBDOMAIN_ROUTING env var.
 */
export function useTenantRouting(): TenantInfo {
  return useMemo(() => {
    const hostname = window.location.hostname;
    const useSubdomainRouting = import.meta.env.VITE_USE_SUBDOMAIN_ROUTING === 'true';
    
    // Check if we're in subdomain mode
    let isSubdomainMode = false;
    let slug: string | null = null;
    
    if (useSubdomainRouting) {
      // Check if hostname ends with base domain and has a subdomain
      if (hostname.endsWith(`.${BASE_DOMAIN}`)) {
        const subdomain = hostname.replace(`.${BASE_DOMAIN}`, '');
        // Valid subdomain should be non-empty and not contain dots
        if (subdomain && !subdomain.includes('.') && subdomain !== 'www') {
          isSubdomainMode = true;
          slug = subdomain.toLowerCase();
        }
      }
    }
    
    // Helper to construct tenant URLs
    const tenantUrl = (tenantSlug: string, path: string = ''): string => {
      if (useSubdomainRouting) {
        const protocol = window.location.protocol;
        return `${protocol}//${tenantSlug}.${BASE_DOMAIN}${path}`;
      }
      // Fall back to path-based routing
      return `/s/${tenantSlug}${path}`;
    };
    
    return {
      slug,
      isSubdomainMode,
      baseDomain: BASE_DOMAIN,
      tenantUrl,
    };
  }, []);
}

/**
 * Get the current tenant slug from either subdomain or path.
 * Returns null if not on a tenant route.
 */
export function getTenantSlugFromUrl(): string | null {
  const hostname = window.location.hostname;
  const pathname = window.location.pathname;
  const useSubdomainRouting = import.meta.env.VITE_USE_SUBDOMAIN_ROUTING === 'true';
  
  // First check subdomain
  if (useSubdomainRouting && hostname.endsWith(`.${BASE_DOMAIN}`)) {
    const subdomain = hostname.replace(`.${BASE_DOMAIN}`, '');
    if (subdomain && !subdomain.includes('.') && subdomain !== 'www') {
      return subdomain.toLowerCase();
    }
  }
  
  // Fall back to path-based routing
  const pathMatch = pathname.match(/^\/s\/([^/]+)/);
  if (pathMatch) {
    return pathMatch[1].toLowerCase();
  }
  
  return null;
}

/**
 * Build a full tenant URL for a given slug and path.
 */
export function buildTenantUrl(slug: string, path: string = ''): string {
  const useSubdomainRouting = import.meta.env.VITE_USE_SUBDOMAIN_ROUTING === 'true';
  
  if (useSubdomainRouting) {
    const protocol = window.location.protocol;
    return `${protocol}//${slug}.${BASE_DOMAIN}${path}`;
  }
  
  // Fall back to path-based routing
  const origin = window.location.origin;
  return `${origin}/s/${slug}${path}`;
}
