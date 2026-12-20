# TugasKu

Aplikasi daftar tugas harian tim (Senin–Jumat). Web app (PWA), bisa diinstal di Android, hosting di Netlify, data di Firebase.
Dibuat oleh Anri (@dcknr).

## Isi folder

| File | Fungsi |
|---|---|
| `index.html` | Halaman & seluruh tampilan (CSS) |
| `app.js` | Logika aplikasi: tugas, carry-over, ringkasan, share PNG, sinkron Firebase |
| `firebase-config.js` | **Satu-satunya file yang perlu Anda edit** (config Firebase) |
| `manifest.json`, `sw.js`, `icons/` | Supaya bisa diinstal di Android & dibuka offline |
| `netlify.toml` | Setting Netlify (tanpa build, langsung publish) |
| `firestore.rules` | Aturan keamanan Firestore (tempel di Firebase Console) |

## Cara kerja

- **Pagi**: di tab Harian, isi tugas di kartu tiap orang. Enter = simpan. Tempel beberapa baris sekaligus = beberapa tugas.
- **Sore**: centang yang selesai. Yang belum dicentang **otomatis muncul lagi** di hari kerja berikutnya dengan label *Hari ke-N* (oranye ≥2 hari, merah ≥4 hari).
- **Lama pengerjaan** dihitung dalam hari kerja (Sabtu–Minggu tidak dihitung). Dibuat & selesai di hari yang sama = 1 hari.
- **Minggu**: tab Ringkasan → total selesai, masih berjalan, rata-rata hari per tugas, per orang. Tombol PNG untuk share per orang atau satu tim.
- Ketuk judul tugas untuk edit judul, pindah ke orang lain, ubah tanggal mulai, tambah catatan, atau hapus.
- Tab Pengaturan: ekspor/impor cadangan JSON.

## Langkah 1 — Coba dulu (mode lokal, tanpa Firebase)

Biarkan `firebase-config.js` berisi `null`, lalu deploy ke Netlify (langkah 3). Data tersimpan di browser HP itu saja. Cocok untuk mencoba alurnya.

> Membuka `index.html` dengan double-click tidak akan jalan (module JS butuh http). Untuk lokal: `npx serve .` atau `python -m http.server`.

## Langkah 2 — Firebase (supaya data aman & sinkron HP ↔ laptop)

1. Buka https://console.firebase.google.com → **Add project** → nama `tugasku` (Google Analytics boleh dimatikan).
2. **Build → Firestore Database → Create database** → pilih lokasi `asia-southeast2 (Jakarta)` → Production mode.
3. Tab **Rules** → hapus isinya, tempel isi file `firestore.rules` → **Publish**.
4. **Build → Authentication → Get started → Sign-in method → Email/Password → Enable**.
5. Tab **Users → Add user** → isi email & password Anda (ini akun login TugasKu).
6. (Disarankan) **Authentication → Settings → User actions** → matikan **Enable create (sign-up)** supaya orang lain tidak bisa daftar.
7. **Project settings (ikon gerigi) → General → Your apps → ikon `</>` (Web)** → nama `TugasKu` → Register. Salin objek `firebaseConfig`.
8. Edit `firebase-config.js`: ganti `export const firebaseConfig = null;` dengan config tadi.
9. Setelah deploy (langkah 3): **Authentication → Settings → Authorized domains → Add domain** → isi domain Netlify Anda, mis. `tugasku-anri.netlify.app`.

Data disimpan di `users/{uid}/members` dan `users/{uid}/tasks`; rules hanya mengizinkan akun Anda sendiri.

## Langkah 3 — Deploy ke Netlify

**Cara cepat (drag & drop):** https://app.netlify.com/drop → seret folder `tugasku` → selesai. Ganti nama site di *Site configuration → Change site name*.

**Cara Git:** push folder ke GitHub → Netlify **Add new site → Import from Git** → Build command kosong, Publish directory `.` → Deploy.

Setiap update: deploy ulang. Kalau ada perubahan besar, naikkan `CACHE = 'tugasku-v1'` di `sw.js` menjadi `v2` dst.

## Langkah 4 — Instal di Android

Buka URL Netlify di Chrome Android → menu ⋮ → **Instal aplikasi** / **Tambahkan ke layar utama** (atau tombol *Instal TugasKu* di tab Pengaturan). TugasKu terbuka layar penuh seperti aplikasi biasa, dan tetap bisa dibuka saat offline.

## Share PNG

Tombol ⤴ di kartu orang (Harian/Ringkasan), **Bagikan semua** (Harian) dan **PNG tim** (Ringkasan). Di Android langsung muncul menu share (WhatsApp, dll.); di laptop file PNG terunduh.

## Catatan

- Hari libur nasional belum dikecualikan: tetap dihitung hari kerja.
- Pindah dari mode lokal ke Firebase: di mode lokal **Ekspor JSON** dulu, isi config & deploy, login, lalu **Impor JSON**.
