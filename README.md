# Maucuci Management System

Starter project untuk pengembangan sistem operasional dan akuntansi Maucuci.

## Isi folder
- `index.html`: entry point aplikasi.
- `assets/css/style.css`: UI putih dengan aksen teal/blue-green yang diambil dari identitas logo Maucuci.
- `assets/js/config.js`: konfigurasi Supabase (URL dan anon/publishable key).
- `assets/js/app.js`: navigasi, dashboard contoh, tabel order dan filter demo.
- `assets/images/maucuci-logo.webp`: logo yang diberikan.
- `database/schema.sql`: rancangan tabel awal Supabase dan seed price list treatment.
- `.gitignore`: mengabaikan file lokal/rahasia tertentu.

## Menjalankan
1. Extract ZIP.
2. Buka folder hasil extract di VS Code.
3. Install extension Live Server.
4. Klik kanan `index.html` > Open with Live Server.

## Status versi ini
Ini adalah starter UI / demo, bukan sistem produksi. Data pesanan masih contoh dan tidak disimpan ke Supabase. Modul selain Dashboard dan Shoe Orders masih placeholder. Jangan masukkan data pelanggan asli dulu.

## Supabase
1. Buat project Supabase baru untuk Maucuci.
2. Review `database/schema.sql` sebelum menjalankannya di SQL Editor.
3. Isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` di `assets/js/config.js` ketika kita masuk tahap integrasi.
4. Jangan pernah memasukkan `service_role` key ke frontend.
5. RLS diaktifkan pada tabel, tetapi policy akses belum dibuat. Kita harus mendesain policy dan role sebelum memakai data asli.

## Pengembangan berikutnya
Finalisasi workflow, akses pengguna dan RLS, integrasi Supabase, modul order/customer/pickup/treatment, payroll, payments, expenses, laporan akuntansi, testing, lalu deployment GitHub Pages.

Harga dengan rentang (Hiking/Boots, Express, Extra Treatment) perlu dikonfirmasi per order.
