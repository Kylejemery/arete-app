// Arete subscription standing, read from profiles.tier and is_premium. Shared
// by the client entitlement hook (lib/entitlement.ts) and server routes such
// as the app's Academy API (lib/app-academy-auth.ts).

export type AreteTier = 'free' | 'premium' | 'pro';

export function normalizeTier(raw: unknown, isPremium?: boolean | null): AreteTier {
  const value = typeof raw === 'string' ? raw.toLowerCase() : '';
  if (value === 'pro') return 'pro';
  if (value === 'premium' || value === 'arete' || value === 'scholar') return 'premium';
  return isPremium ? 'premium' : 'free';
}
