# 🚀 Panduan Setup Supabase untuk Undangan Pernikahan

## Prasyarat
- Akun Supabase di [supabase.com](https://supabase.com)
- Project Supabase sudah dibuat

---

## Langkah 1: Buat Tabel di Supabase

1. Buka **Supabase Dashboard** → project Anda
2. Klik **SQL Editor** di sidebar kiri
3. Klik **+ New query**
4. Copy seluruh isi file `supabase-schema.sql` dan paste ke SQL Editor
5. Klik **Run** ▶️
6. Pastikan semua tabel berhasil dibuat (cek di **Table Editor**)

Tabel yang dibuat:
| Tabel        | Fungsi                                  |
|-------------|------------------------------------------|
| `user_config` | Konfigurasi admin (nama, timezone, dll) |
| `comments`    | Komentar tamu & balasan                 |
| `likes`       | Like pada komentar                      |

---

## Langkah 2: Buat Admin User

1. Buka **Authentication** → **Users** di sidebar
2. Klik **+ Add user** → **Create new user**
3. Isi:
   - **Email**: email admin Anda (misal: `admin@undangan.com`)
   - **Password**: password yang aman
   - **Auto Confirm User**: ✅ centang
4. Klik **Create user**

> Trigger otomatis akan membuat row `user_config` untuk admin ini.

---

## Langkah 3: Konfigurasi di Kode

1. Buka **Settings** → **API** di Supabase Dashboard
2. Catat:
   - **Project URL** (misal: `https://abcdefg.supabase.co`)
   - **anon public** key (di bagian Project API keys)

3. Edit file `js/connection/supabase.js`, ganti baris:

```javascript
const SUPABASE_URL  = 'https://YOUR_PROJECT_ID.supabase.co';
const SUPABASE_ANON = 'YOUR_ANON_KEY';
```

Menjadi:

```javascript
const SUPABASE_URL  = 'https://abcdefg.supabase.co';    // ← URL Anda
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI...'; // ← anon key Anda
```

---

## Langkah 4: Konfigurasi Access Key untuk Tamu

Setelah admin login ke dashboard (`dashboard.html`), access key akan
otomatis ter-generate. Anda perlu:

1. Login ke dashboard → lihat **Access Key** di bagian Setting
2. Copy access key tersebut
3. Edit `index.html`, ganti `data-key` dengan access key Anda:

```html
<body data-key="ACCESS_KEY_ANDA_DISINI" data-audio="..." data-confetti="true" data-time="...">
```

Atau, tamu bisa mengakses via URL:
```
https://domain-anda.com/?k=ACCESS_KEY_ANDA_DISINI&to=Nama%20Tamu
```

---

## Langkah 5: Build & Deploy

```bash
# Build untuk production
npm run build

# Atau build + copy ke folder public
npm run build:public
```

Deploy folder `public/` ke hosting pilihan Anda (Vercel, Netlify, GitHub Pages, dll).

---

## Langkah 6: Test

1. Buka `dashboard.html` → login dengan email & password admin
2. Pastikan statistik tampil (Comments, Present, Absent, Likes)
3. Buka `index.html` → pastikan komentar bisa dimuat
4. Coba kirim komentar sebagai tamu
5. Cek kembali di dashboard apakah komentar muncul

---

## Struktur File yang Berubah

| File | Perubahan |
|------|-----------|
| `js/connection/supabase.js` | **BARU** — Supabase client & semua fungsi API |
| `js/common/session.js` | Migrasi ke Supabase Auth |
| `js/app/admin/auth.js` | Migrasi ke Supabase |
| `js/app/admin/admin.js` | Semua API call dialihkan ke Supabase |
| `js/app/components/comment.js` | CRUD komentar via Supabase |
| `js/app/components/like.js` | Like/unlike via Supabase |
| `index.html` | Hapus `data-url` |
| `dashboard.html` | Hapus `data-url` |
| `supabase-schema.sql` | **BARU** — Schema database |

---

## FAQ

**Q: Apakah saya perlu backend server?**
A: Tidak! Supabase berfungsi sebagai "backendless" — semua koneksi langsung dari browser ke Supabase.

**Q: Apakah aman meletakkan anon key di kode frontend?**
A: Ya, `anon key` dirancang untuk dipakai di frontend. Keamanan data dijaga oleh **Row Level Security (RLS)** yang sudah dikonfigurasi di schema SQL.

**Q: Bagaimana jika saya ingin menambah admin?**
A: Buat user baru di Supabase Dashboard → Authentication → Users. Trigger otomatis akan membuat config-nya.
