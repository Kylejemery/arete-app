import { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { toRoman } from '@/lib/academyNative';
import {
    likelyBook, loadFocusBooks, percentThrough, saveFocusBooks, unitStanding,
    type FocusBook, type TrackedWork,
} from '@/lib/seminarBook';
import { GOLD, MUTED, academy as s } from '@/components/academy/AcademyUI';

/**
 * "Your copy" on a seminar's page: how far the member is through the
 * seminar's book, as a percent of their own edition, from Focus. Before a
 * book is linked it offers "Track this book", which links the Focus book of
 * the same title (or adds one) with the pages in the member's copy. The
 * Academy site has the same card (SeminarBookCard.tsx there).
 */
export default function SeminarBookCard({ courseId, work, onReadThrough }: {
    courseId: string;
    work: TrackedWork;
    onReadThrough?: (n: number) => void;
}) {
    const [books, setBooks] = useState<FocusBook[] | null>(null);
    const [editing, setEditing] = useState(false);
    const [total, setTotal] = useState('');
    const [page, setPage] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        loadFocusBooks().then(r => { if (!cancelled && r) setBooks(r.books); });
        return () => { cancelled = true; };
    }, []);

    const linked = books?.find(b => b.seminarId === courseId) ?? null;
    const pct = linked ? percentThrough(linked) : null;
    const standing = pct === null ? { unit: null, readThrough: 0 } : unitStanding(pct, work.unitPctEnds);

    useEffect(() => { onReadThrough?.(standing.readThrough); }, [standing.readThrough, onReadThrough]);

    const open = () => {
        const start = linked ?? (books ? likelyBook(books, work) : null);
        setTotal(start?.totalPages ? String(start.totalPages) : '');
        setPage(start?.currentPage ? String(start.currentPage) : '');
        setError(null);
        setEditing(true);
    };

    const save = async () => {
        const totalPages = parseInt(total, 10);
        const currentPage = page.trim() === '' ? 0 : parseInt(page, 10);
        if (!Number.isInteger(totalPages) || totalPages < 1) { setError('Enter the number of pages in your copy.'); return; }
        if (!Number.isInteger(currentPage) || currentPage < 0 || currentPage > totalPages) { setError(`Enter a page from 0 to ${totalPages}.`); return; }
        setSaving(true); setError(null);
        const saved = await saveFocusBooks(list => {
            const target = list.find(b => b.seminarId === courseId) ?? likelyBook(list, work);
            if (!target) {
                return [...list, {
                    id: Date.now().toString(), title: work.work, author: work.author,
                    startPage: 1, currentPage, totalPages, seminarId: courseId,
                }];
            }
            return list.map(b => (b.id === target.id ? { ...b, currentPage, totalPages, seminarId: courseId } : b));
        });
        setSaving(false);
        if (!saved) { setError('That did not save. Try again.'); return; }
        setBooks(saved);
        setEditing(false);
    };

    if (!books) return null;

    const card = [s.card, { marginTop: 18, gap: 8 }];
    const input = { borderWidth: 1, borderColor: '#333', borderRadius: 8, color: '#fff', paddingHorizontal: 10, paddingVertical: 8, fontSize: 15, marginTop: 4 };

    if (editing) {
        return (
            <View style={card}>
                <Text style={s.kicker}>Your copy</Text>
                <Text style={s.meta}>Progress is a percent of your own edition of {work.work}.</Text>
                <View>
                    <Text style={s.meta}>Pages in your copy</Text>
                    <TextInput value={total} onChangeText={t => setTotal(t.replace(/\D/g, ''))} keyboardType="number-pad" style={input} accessibilityLabel="Pages in your copy" />
                </View>
                <View>
                    <Text style={s.meta}>Page you&apos;re on</Text>
                    <TextInput value={page} onChangeText={t => setPage(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="0" placeholderTextColor={MUTED} style={input} accessibilityLabel="Page you're on" />
                </View>
                {error ? <Text style={{ color: '#e07070', fontSize: 13 }}>{error}</Text> : null}
                <View style={{ flexDirection: 'row', gap: 20, marginTop: 4 }}>
                    <TouchableOpacity onPress={save} disabled={saving} hitSlop={8}>
                        <Text style={[s.link, saving && { opacity: 0.5 }]}>{saving ? 'Saving...' : linked ? 'Save' : 'Track this book'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => setEditing(false)} hitSlop={8}>
                        <Text style={[s.link, { color: MUTED }]}>Cancel</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    if (!linked || pct === null) {
        return (
            <View style={card}>
                <Text style={s.kicker}>Your copy</Text>
                <Text style={s.meta}>
                    {linked ? 'Add the pages in your copy to see how far you are.' : `See how far you are through ${work.work} as you read.`}
                </Text>
                <TouchableOpacity onPress={open} hitSlop={8}>
                    <Text style={s.link}>{linked ? 'Add pages' : 'Track this book'}</Text>
                </TouchableOpacity>
            </View>
        );
    }

    const ends = work.unitPctEnds;
    return (
        <View style={card}>
            <Text style={s.kicker}>Your copy</Text>
            <Text style={{ color: '#fff', fontSize: 15 }}>
                <Text style={{ fontSize: 20, fontWeight: '700' }}>{Math.round(pct)}%</Text> through {work.work}
            </Text>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: '#333', overflow: 'hidden' }}>
                <View style={{ width: `${pct}%`, height: 6, backgroundColor: GOLD }} />
            </View>
            <Text style={s.meta}>
                Page {String(linked.currentPage ?? 0)} of {String(linked.totalPages)}
                {ends ? (standing.unit ? ` · in the stretch for unit ${toRoman(standing.unit)}` : ' · past every unit') : ''}
            </Text>
            <Text style={s.meta}>Your page moves on when you log a reading session in Focus.</Text>
            <TouchableOpacity onPress={open} hitSlop={8}><Text style={s.link}>Update page</Text></TouchableOpacity>
        </View>
    );
}
