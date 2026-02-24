-- ============================================================
-- UNDANGAN PERNIKAHAN — Supabase Schema (Guests)
-- Jalankan di: Supabase Dashboard > SQL Editor
-- ============================================================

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

ALTER TABLE public.guests ENABLE ROW LEVEL SECURITY;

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
