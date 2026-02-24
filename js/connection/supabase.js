import { createClient } from '@supabase/supabase-js';

// =============================================================
// ⚙️  KONFIGURASI — ganti dengan nilai dari project Supabase Anda
// =============================================================
const SUPABASE_URL = 'https://peioeegprcqppsrhuyhy.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBlaW9lZWdwcmNxcHBzcmh1eWh5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE4NDI1NDUsImV4cCI6MjA4NzQxODU0NX0.K7ANXL3asjV_bmvas2loc7AmWrZbnLFh1oy4wCVIEDo';
// =============================================================

/**
 * Supabase client singleton.
 * @type {import('@supabase/supabase-js').SupabaseClient}
 */
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON, {
    auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'sb_session',
    },
});

// ────────────────────────────────────────────────────────────
// AUTH
// ────────────────────────────────────────────────────────────

/**
 * Login admin dengan email & password.
 * @param {string} email
 * @param {string} password
 * @returns {Promise<{token: string}|null>}
 */
export const apiLogin = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(`🟨 ${error.message}`);
    return { token: data.session.access_token };
};

/**
 * Logout admin.
 * @returns {Promise<void>}
 */
export const apiLogout = async () => {
    await supabase.auth.signOut();
};

/**
 * Cek apakah admin sudah login (ada session aktif).
 * @returns {Promise<import('@supabase/supabase-js').Session|null>}
 */
export const getSession = async () => {
    const { data } = await supabase.auth.getSession();
    return data.session;
};

// ────────────────────────────────────────────────────────────
// USER CONFIG
// ────────────────────────────────────────────────────────────

/**
 * Ambil config user (admin) berdasarkan user_id dari auth.
 * @returns {Promise<object>}
 */
export const apiGetUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('🟨 Not authenticated');

    const { data, error } = await supabase
        .from('user_config')
        .select('*')
        .eq('user_id', user.id)
        .single();

    if (error) throw new Error(`🟥 ${error.message}`);
    return { ...data, email: user.email };
};

/**
 * Ambil config berdasarkan access_key (untuk tamu).
 * @param {string} accessKey
 * @returns {Promise<object>}
 */
export const apiGetConfig = async (accessKey) => {
    const { data, error } = await supabase
        .from('user_config')
        .select('is_confetti_animation, can_reply, can_edit, can_delete, tenor_key, tz')
        .eq('access_key', accessKey)
        .single();

    if (error) throw new Error('🟨 Access key tidak valid');
    return data;
};

/**
 * Update field user_config untuk admin yang sedang login.
 * @param {object} fields
 * @returns {Promise<{status: boolean}>}
 */
export const apiUpdateUser = async (fields) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('🟨 Not authenticated');

    // Ganti password jika ada
    if (fields.old_password || fields.new_password) {
        const { error } = await supabase.auth.updateUser({ password: fields.new_password });
        if (error) throw new Error(`🟨 ${error.message}`);
        return { status: true };
    }

    // Update field config
    const allowed = ['name', 'tz', 'is_filter', 'is_confetti_animation',
        'can_reply', 'can_edit', 'can_delete', 'tenor_key'];
    const update = Object.fromEntries(
        Object.entries(fields).filter(([k]) => allowed.includes(k))
    );

    if (Object.keys(update).length === 0) return { status: true };

    const { error } = await supabase
        .from('user_config')
        .update(update)
        .eq('user_id', user.id);

    if (error) throw new Error(`🟥 ${error.message}`);
    return { status: true };
};

/**
 * Generate ulang access_key admin.
 * @returns {Promise<{status: boolean}>}
 */
export const apiRegenerateKey = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('🟨 Not authenticated');

    const newKey = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');

    const { error } = await supabase
        .from('user_config')
        .update({ access_key: newKey })
        .eq('user_id', user.id);

    if (error) throw new Error(`🟥 ${error.message}`);
    return { status: true };
};

// ────────────────────────────────────────────────────────────
// STATS
// ────────────────────────────────────────────────────────────

/**
 * Ambil statistik: jumlah komentar, present, absent, likes.
 * @returns {Promise<{comments: number, present: number, absent: number, likes: number}>}
 */
export const apiGetStats = async () => {
    const [commentsRes, presentRes, absentRes, likesRes] = await Promise.all([
        supabase.from('comments').select('id', { count: 'exact', head: true }).is('parent_id', null),
        supabase.from('comments').select('id', { count: 'exact', head: true }).eq('presence', true).is('parent_id', null),
        supabase.from('comments').select('id', { count: 'exact', head: true }).eq('presence', false).is('parent_id', null),
        supabase.from('likes').select('id', { count: 'exact', head: true }),
    ]);

    return {
        comments: commentsRes.count ?? 0,
        present: presentRes.count ?? 0,
        absent: absentRes.count ?? 0,
        likes: likesRes.count ?? 0,
    };
};

// ────────────────────────────────────────────────────────────
// COMMENTS
// ────────────────────────────────────────────────────────────

/**
 * Ambil daftar komentar parent dengan replies & like_count.
 * @param {{per: number, next: number, lang: string}} opts
 * @returns {Promise<{count: number, lists: object[]}>}
 */
export const apiGetComments = async ({ per = 10, next = 0 }) => {
    // Hitung total parent comment
    const { count } = await supabase
        .from('comments')
        .select('id', { count: 'exact', head: true })
        .is('parent_id', null);

    // Ambil parent comments
    const { data: parents, error } = await supabase
        .from('comments')
        .select(`
            id,
            own,
            name,
            presence,
            comment,
            created_at,
            is_admin,
            gif_url,
            ip,
            user_agent,
            likes(count)
        `)
        .is('parent_id', null)
        .order('created_at', { ascending: false })
        .range(next, next + per - 1);

    if (error) throw new Error(`🟥 ${error.message}`);

    // Ambil replies untuk setiap parent
    const parentIds = (parents ?? []).map(p => p.id);
    let repliesMap = {};

    if (parentIds.length > 0) {
        const { data: replies } = await supabase
            .from('comments')
            .select(`
                id,
                own,
                name,
                presence,
                comment,
                created_at,
                is_admin,
                gif_url,
                ip,
                user_agent,
                parent_id,
                likes(count)
            `)
            .in('parent_id', parentIds)
            .order('created_at', { ascending: true });

        (replies ?? []).forEach(r => {
            if (!repliesMap[r.parent_id]) repliesMap[r.parent_id] = [];
            repliesMap[r.parent_id].push(r);
        });
    }

    /**
     * @param {object} c
     * @param {boolean} isParent
     */
    const formatComment = (c, isParent) => ({
        uuid: c.id,
        own: c.own,
        name: c.name,
        presence: c.presence,
        comment: c.comment,
        created_at: c.created_at,
        is_admin: c.is_admin ?? false,
        is_parent: isParent,
        gif_url: c.gif_url ?? null,
        ip: c.ip ?? null,
        user_agent: c.user_agent ?? null,
        like_count: c.likes?.[0]?.count ?? 0,
        comments: (repliesMap[c.id] ?? []).map(r => formatComment(r, false)),
    });

    return {
        count: count ?? 0,
        lists: (parents ?? []).map(p => formatComment(p, true)),
    };
};

/**
 * Kirim komentar baru atau reply.
 * @param {{id?: string, name: string, presence: boolean, comment?: string, gif_id?: string}} body
 * @param {string|null} token  — JWT admin atau null untuk tamu
 * @returns {Promise<object>}
 */
export const apiPostComment = async (body, token = null) => {
    const isAdmin = token !== null;
    const own = crypto.randomUUID();

    // Resolve gif_url dari Tenor jika ada gif_id
    let gif_url = null;
    if (body.gif_id) {
        // gif_id dari Tenor search — simpan langsung sebagai ID agar card.js bisa render
        gif_url = body.gif_id;
    }

    const userInfo = await getUserIP();

    const payload = {
        own,
        name: body.name,
        presence: body.presence ?? true,
        comment: body.comment ?? null,
        gif_url,
        parent_id: body.id ?? null,
        is_admin: isAdmin,
        ip: userInfo.ip,
        user_agent: navigator.userAgent,
    };

    const { data, error } = await supabase
        .from('comments')
        .insert(payload)
        .select()
        .single();

    if (error) throw new Error(`🟥 ${error.message}`);

    return {
        uuid: data.id,
        own: data.own,
        name: data.name,
        presence: data.presence,
        comment: data.comment,
        created_at: data.created_at,
        is_admin: data.is_admin,
        is_parent: !body.id,
        gif_url: data.gif_url,
        ip: data.ip,
        user_agent: data.user_agent,
        like_count: 0,
        comments: [],
    };
};

/**
 * Update komentar (edit teks / presence / gif).
 * @param {string} own     — token kepemilikan
 * @param {{presence?: boolean, comment?: string, gif_id?: string}} body
 * @returns {Promise<{status: boolean}>}
 */
export const apiUpdateComment = async (own, body) => {
    const update = {};
    if (body.presence !== null && body.presence !== undefined) update.presence = body.presence;
    if (body.comment !== null && body.comment !== undefined) update.comment = body.comment;
    if (body.gif_id !== null && body.gif_id !== undefined) update.gif_url = body.gif_id;

    if (Object.keys(update).length === 0) return { status: true };

    const { error } = await supabase
        .from('comments')
        .update(update)
        .eq('own', own);

    if (error) throw new Error(`🟥 ${error.message}`);
    return { status: true };
};

/**
 * Hapus komentar beserta replies-nya.
 * @param {string} own — token kepemilikan
 * @returns {Promise<{status: boolean}>}
 */
export const apiDeleteComment = async (own) => {
    // Cari comment berdasarkan own
    const { data: found } = await supabase
        .from('comments')
        .select('id, parent_id')
        .eq('own', own)
        .single();

    if (!found) return { status: false };

    // Hapus replies jika parent
    if (!found.parent_id) {
        await supabase.from('comments').delete().eq('parent_id', found.id);
    }

    const { error } = await supabase.from('comments').delete().eq('id', found.id);
    if (error) throw new Error(`🟥 ${error.message}`);
    return { status: true };
};

// ────────────────────────────────────────────────────────────
// LIKES
// ────────────────────────────────────────────────────────────

/**
 * Tambah like ke komentar.
 * @param {string} commentId — uuid komentar
 * @param {string} likerOwn  — identifier likes milik user (dari localStorage)
 * @returns {Promise<{uuid: string}>}
 */
export const apiPostLike = async (commentId, likerOwn) => {
    const { data, error } = await supabase
        .from('likes')
        .insert({ comment_id: commentId, own: likerOwn })
        .select('id')
        .single();

    if (error) throw new Error(`🟥 ${error.message}`);
    return { uuid: data.id };
};

/**
 * Hapus like dari komentar.
 * @param {string} likeId — uuid row likes
 * @returns {Promise<{status: boolean}>}
 */
export const apiDeleteLike = async (likeId) => {
    const { error } = await supabase
        .from('likes')
        .delete()
        .eq('id', likeId);

    if (error) throw new Error(`🟥 ${error.message}`);
    return { status: true };
};

// ────────────────────────────────────────────────────────────
// DOWNLOAD (CSV)
// ────────────────────────────────────────────────────────────

/**
 * Download daftar komentar sebagai CSV.
 * @returns {Promise<void>}
 */
export const apiDownloadCSV = async () => {
    const { data, error } = await supabase
        .from('comments')
        .select('name, presence, comment, created_at')
        .is('parent_id', null)
        .order('created_at', { ascending: false });

    if (error) throw new Error(`🟥 ${error.message}`);

    const rows = [['Nama', 'Kehadiran', 'Ucapan', 'Waktu']];
    (data ?? []).forEach(r => {
        rows.push([
            r.name ?? '',
            r.presence ? 'Hadir' : 'Tidak Hadir',
            (r.comment ?? '').replace(/"/g, '""'),
            r.created_at,
        ]);
    });

    const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tamu-undangan.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
};

// ────────────────────────────────────────────────────────────
// HELPER
// ────────────────────────────────────────────────────────────

/**
 * Ambil IP publik user (best-effort, tidak wajib berhasil).
 * @returns {Promise<{ip: string|null}>}
 */
const getUserIP = async () => {
    try {
        const res = await fetch('https://api.ipify.org?format=json', { signal: AbortSignal.timeout(3000) });
        const json = await res.json();
        return { ip: json.ip };
    } catch {
        return { ip: null };
    }
};
