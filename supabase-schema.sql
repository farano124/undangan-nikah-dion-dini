-- ============================================================
-- UNDANGAN PERNIKAHAN — Supabase Schema
-- Jalankan di: Supabase Dashboard > SQL Editor
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ────────────────────────────────────────────────────────────
-- Tabel: user_config
-- Menyimpan konfigurasi admin (1 row per admin user)
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.user_config (
    id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id               UUID        UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    name                  TEXT        NOT NULL DEFAULT 'Admin',
    tz                    TEXT        NOT NULL DEFAULT 'Asia/Jakarta',
    access_key            TEXT        UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(24), 'hex'),
    is_filter             BOOLEAN     NOT NULL DEFAULT false,
    is_confetti_animation BOOLEAN     NOT NULL DEFAULT true,
    can_reply             BOOLEAN     NOT NULL DEFAULT true,
    can_edit              BOOLEAN     NOT NULL DEFAULT true,
    can_delete            BOOLEAN     NOT NULL DEFAULT true,
    tenor_key             TEXT,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ────────────────────────────────────────────────────────────
-- Tabel: comments
-- Menyimpan komentar & balasan tamu
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.comments (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_id   UUID        REFERENCES public.comments(id) ON DELETE CASCADE,
    own         TEXT        NOT NULL UNIQUE,         -- token kepemilikan (untuk edit/delete tamu)
    name        TEXT        NOT NULL,
    presence    BOOLEAN     NOT NULL DEFAULT true,
    comment     TEXT,
    gif_url     TEXT,
    is_admin    BOOLEAN     NOT NULL DEFAULT false,
    ip          TEXT,
    user_agent  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index untuk mempercepat query
CREATE INDEX IF NOT EXISTS idx_comments_parent_id   ON public.comments(parent_id);
CREATE INDEX IF NOT EXISTS idx_comments_created_at  ON public.comments(created_at DESC);

-- ────────────────────────────────────────────────────────────
-- Tabel: likes
-- Menyimpan data like per komentar
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.likes (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    comment_id  UUID        NOT NULL REFERENCES public.comments(id) ON DELETE CASCADE,
    own         TEXT        NOT NULL,                -- identifier milik user (dari localStorage)
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(comment_id, own)
);

CREATE INDEX IF NOT EXISTS idx_likes_comment_id ON public.likes(comment_id);

-- ────────────────────────────────────────────────────────────
-- Tabel: guests
-- Menyimpan daftar tamu undangan
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.guests (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    name        TEXT        NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_guests_created_at ON public.guests(created_at);

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================

ALTER TABLE public.user_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.likes       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guests      ENABLE ROW LEVEL SECURITY;

-- ────────────────────────────── user_config ──────────────────
-- Admin bisa baca & update config miliknya sendiri
CREATE POLICY "admin_select_own_config"
    ON public.user_config FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "admin_update_own_config"
    ON public.user_config FOR UPDATE
    USING (auth.uid() = user_id);

-- Tamu bisa baca config via access_key (anon role)
CREATE POLICY "guest_select_config_by_key"
    ON public.user_config FOR SELECT
    TO anon
    USING (true);   -- filter di-handle di query (WHERE access_key = ?)

-- ────────────────────────────── comments ──────────────────────
-- Siapa saja bisa baca komentar
CREATE POLICY "public_select_comments"
    ON public.comments FOR SELECT
    TO anon, authenticated
    USING (true);

-- Siapa saja bisa insert komentar (tamu & admin)
CREATE POLICY "public_insert_comments"
    ON public.comments FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

-- Update hanya jika own cocok (tamu) ATAU admin (authenticated + is_admin check)
CREATE POLICY "owner_update_comment"
    ON public.comments FOR UPDATE
    TO anon, authenticated
    USING (true);   -- filter WHERE own = ? di query

-- Delete hanya jika own cocok (tamu) ATAU admin
CREATE POLICY "owner_delete_comment"
    ON public.comments FOR DELETE
    TO anon, authenticated
    USING (true);   -- filter WHERE own = ? atau WHERE id = ? di query

-- ────────────────────────────── likes ──────────────────────────
-- Siapa saja bisa baca likes
CREATE POLICY "public_select_likes"
    ON public.likes FOR SELECT
    TO anon, authenticated
    USING (true);

-- Siapa saja bisa insert likes
CREATE POLICY "public_insert_likes"
    ON public.likes FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

-- Hapus likes hanya berdasarkan own (identifier user)
CREATE POLICY "owner_delete_like"
    ON public.likes FOR DELETE
    TO anon, authenticated
    USING (true);   -- filter WHERE id = ? di query

-- ────────────────────────────── guests ──────────────────────────
-- Siapa saja bisa baca daftar tamu
CREATE POLICY "public_select_guests"
    ON public.guests FOR SELECT
    TO anon, authenticated
    USING (true);

-- Siapa saja bisa insert tamu
CREATE POLICY "public_insert_guests"
    ON public.guests FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

-- Siapa saja bisa update tamu
CREATE POLICY "public_update_guests"
    ON public.guests FOR UPDATE
    TO anon, authenticated
    USING (true);

-- Siapa saja bisa delete tamu
CREATE POLICY "public_delete_guests"
    ON public.guests FOR DELETE
    TO anon, authenticated
    USING (true);

-- ============================================================
-- TRIGGER: Auto-create user_config saat admin baru daftar
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    INSERT INTO public.user_config (user_id, name)
    VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'name', 'Admin'))
    ON CONFLICT (user_id) DO NOTHING;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- ============================================================
-- VIEW: comments_with_like_count
-- Memudahkan query komentar + jumlah likes sekaligus
-- ============================================================
CREATE OR REPLACE VIEW public.comments_with_likes AS
SELECT
    c.*,
    COALESCE(l.like_count, 0) AS like_count
FROM public.comments c
LEFT JOIN (
    SELECT comment_id, COUNT(*) AS like_count
    FROM public.likes
    GROUP BY comment_id
) l ON l.comment_id = c.id;
