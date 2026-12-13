'use client';

// ─── "How Stoic is your week?": where answers and results are kept ───────────
// The public quiz keeps its 18 answers in this browser only (no answer leaves
// the device without an account; track.ts sends only an anonymous step
// count), so a visitor who then signs in answers just the nine questions the
// free quiz left out. A member's finished full
// result is saved to stoic_week_results under their own row-level security.

import { supabase } from '@/lib/supabase';
import type { Responses, Score } from './scoring';

const LOCAL_KEY = 'arete.stoicWeek.v1';

export interface LocalProgress {
  version: 'free' | 'full';
  seed: number;
  responses: Responses;
  /** The scenes of this take, so a reload shows the same ones. Missing on
   *  progress saved before the scene bank: that was always the classic set. */
  items?: number[];
  finishedAt?: string;
}

export function readLocal(): LocalProgress | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalProgress;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.responses !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeLocal(progress: LocalProgress): void {
  try { window.localStorage.setItem(LOCAL_KEY, JSON.stringify(progress)); } catch { /* private mode */ }
}

export function clearLocal(): void {
  try { window.localStorage.removeItem(LOCAL_KEY); } catch { /* private mode */ }
}

// Finished free takes in this browser, newest first, so a retake of the free
// quiz can rotate scenes and step up in difficulty without an account. Only
// scene numbers and the three scores are kept, never the answers.
const HISTORY_KEY = 'arete.stoicWeek.history.v1';
const HISTORY_KEEP = 6;

export interface LocalTake {
  items: number[];
  pct: { desire: number; action: number; assent: number };
  at: string;
}

export function readLocalHistory(): LocalTake[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((t) => t && Array.isArray(t.items) && t.pct && typeof t.pct === 'object')
      : [];
  } catch {
    return [];
  }
}

export function pushLocalHistory(take: LocalTake): void {
  try {
    const next = [take, ...readLocalHistory()].slice(0, HISTORY_KEEP);
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch { /* private mode */ }
}

export interface SavedResult {
  id: string;
  created_at: string;
  version: 'free' | 'full';
  responses: Responses;
  desire_pct: number;
  action_pct: number;
  assent_pct: number;
  overall: number;
  band: string;
  profile: string;
  top_tag: string | null;
}

/** The member's saved results, newest first. */
export async function loadResults(limit = 5): Promise<SavedResult[]> {
  const { data, error } = await supabase
    .from('stoic_week_results')
    .select('id, created_at, version, responses, desire_pct, action_pct, assent_pct, overall, band, profile, top_tag')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as SavedResult[];
}

export async function saveResult(userId: string, responses: Responses, s: Score): Promise<SavedResult> {
  const { data, error } = await supabase
    .from('stoic_week_results')
    .insert({
      user_id: userId,
      version: s.version,
      responses,
      desire_pct: s.pct.desire,
      action_pct: s.pct.action,
      assent_pct: s.pct.assent,
      overall: s.overall,
      band: s.band,
      profile: s.profile,
      top_tag: s.topTag,
      cold_flag: s.coldFlag,
    })
    .select('id, created_at, version, responses, desire_pct, action_pct, assent_pct, overall, band, profile, top_tag')
    .single();
  if (error) throw error;
  return data as SavedResult;
}

export const RETAKE_DAYS = 30;

export function retakeDate(fromIso: string): Date {
  const d = new Date(fromIso);
  d.setDate(d.getDate() + RETAKE_DAYS);
  return d;
}
