'use client';

// Reads and saves the member's Focus books for SeminarBookCard.

import { supabase } from '@/lib/supabase';
import type { FocusBook } from '@/lib/seminarBook';

export async function loadFocusBooks(): Promise<{ userId: string; books: FocusBook[] } | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from('reading_data').select('current_books').eq('user_id', user.id).maybeSingle();
  return { userId: user.id, books: ((data?.current_books ?? []) as FocusBook[]) };
}

/**
 * Changes the member's Focus books and saves them. It reads the list fresh
 * first, so a session saved meanwhile in Focus is kept. Returns the saved
 * list, or null when the save failed.
 */
export async function saveFocusBooks(change: (books: FocusBook[]) => FocusBook[]): Promise<FocusBook[] | null> {
  const fresh = await loadFocusBooks();
  if (!fresh) return null;
  const books = change(fresh.books);
  const { error } = await supabase
    .from('reading_data')
    .upsert({ user_id: fresh.userId, current_books: books, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  return error ? null : books;
}
