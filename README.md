# Website Dealer Hyundai Jogja (GitHub Pages)

Website statis yang bisa di-hosting gratis di **GitHub Pages**. Datanya disimpan di **Google Sheets** lewat **Google Apps Script** (juga gratis): data customer, test drive, harga, promo, galeri, berita, dan pengaturan.

```
index.html            tampilan website + admin panel
config.js             isi API_URL (URL Google Apps Script)
logo.png              logo header
apps-script/Code.gs   kode backend untuk Google Apps Script
video/                tempat file video header (opsional)
.nojekyll, robots.txt
```

---

## Langkah 1: Upload ke GitHub dan aktifkan GitHub Pages

1. Buat repository baru di github.com, misalnya `hyundai-jogja` (Public).
2. Klik **Add file › Upload files**, lalu seret semua isi folder ini (termasuk `.nojekyll`). Klik **Commit changes**.
   - File `.nojekyll` tersembunyi di Mac/Windows. File ini tidak wajib, website tetap jalan tanpanya.
3. Buka **Settings › Pages**. Di **Build and deployment**, pilih **Source: Deploy from a branch**, **Branch: main**, folder **/(root)**, lalu **Save**.
4. Tunggu 1–2 menit. Website tampil di `https://USERNAME.github.io/hyundai-jogja/`.

Sampai langkah 2 selesai, website berjalan dalam **mode demo**: data customer hanya tersimpan di browser masing-masing pengunjung.

## Langkah 2: Sambungkan ke Google Sheets (wajib agar data customer terkumpul)

1. Buka sheets.new dan beri nama, misalnya "Database Hyundai Jogja".
2. Buka menu **Ekstensi › Apps Script**.
3. Hapus isi `Code.gs`, tempel seluruh isi `apps-script/Code.gs`, lalu simpan (ikon disket).
4. Pilih fungsi **setup** di toolbar, klik **Jalankan**, lalu klik **Izinkan akses** dengan akun Google Anda. Jika muncul "Google belum memverifikasi aplikasi ini", klik *Lanjutan › Buka (tidak aman)*. Ini normal karena skrip milik Anda sendiri.
5. **Ganti password admin.** Buka **Setelan proyek** (ikon roda gigi) › **Properti skrip** › **Tambahkan properti skrip**:

   | Properti | Isi |
   |---|---|
   | `ADMIN_EMAIL` | admin@hyundaijogja.com |
   | `ADMIN_PASSWORD` | password baru (jangan admin123) |
   | `NOTIFY_EMAIL` | *(opsional)* email penerima notifikasi customer dan test drive baru |
   | `ANTHROPIC_API_KEY` | *(opsional)* kunci API Claude agar chat AI bisa menjawab bebas |

6. Klik **Terapkan › Deployment baru**. Pada ikon roda gigi pilih **Aplikasi web**, lalu atur:
   - Jalankan sebagai: **Saya**
   - Yang memiliki akses: **Siapa saja**

   Klik **Terapkan**, lalu salin **URL aplikasi web** (berakhiran `/exec`).
7. Di GitHub, buka `config.js` dan klik ikon pensil. Tempel URL tadi:
   ```js
   window.HJ_CONFIG = {
     API_URL: 'https://script.google.com/macros/s/XXXX/exec'
   };
   ```
   Klik **Commit changes**. Setelah ±1 menit, website sudah online dengan database.
8. Buka website, klik **Admin** di bar bawah, lalu login. Label di admin akan berubah menjadi **Online · Google Sheets**. Buka tab **Harga, Promo & Galeri**, isi harga OTR Yogyakarta, lalu klik **Simpan semua**. Penyimpanan pertama ini sekaligus mengisi data unit ke Sheets.

Data customer masuk ke tab **Customer**, dan permintaan test drive ke tab **TestDrive** di Google Sheets. Data bisa dibuka dari Sheets langsung maupun dari admin panel.

> **Jika kode `Code.gs` diubah nanti**, pilih **Terapkan › Kelola deployment › Edit (ikon pensil) › Versi: Versi baru › Terapkan**. Dengan cara ini URL tidak berubah.

## Fitur admin
- **Harga, Promo & Galeri**: atur harga OTR Jogja, diskon, promo, dan foto. Tombol **+ Tambah unit baru** untuk menambah unit, **Hapus unit** untuk menghapus, dan "Edit nama, kategori, spesifikasi & fitur" untuk mengubah detail unit. Klik **Simpan semua** setelah selesai.
- **Header Video**: atur slider video di bagian atas halaman. Setiap slide punya:
  - **Sumber video**, ada tiga pilihan: tempel link YouTube; klik **Upload video** (MP4/WEBM, maks 25 MB, disimpan di Google Drive, hanya tersedia dalam mode online); atau taruh file di folder `video/` repository GitHub, lalu isi `video/nama-file.mp4`. **Cara ketiga paling stabil.**
  - **Timeline**: klik **Buka pratinjau & timeline**, putar atau geser video, lalu klik **Jadikan titik mulai** dan **Jadikan titik selesai**. Waktu juga bisa diketik manual dalam format menit:detik. Klik **Putar cuplikan** untuk mengecek hasilnya. Durasi disarankan 10–15 detik, dan video selalu diputar tanpa suara.
  - **Teks**: label kecil, judul, deskripsi, unit terkait (untuk tombol Detail dan Test Drive), dan gambar yang tampil sebelum video siap.
- **Handover**: galeri serah terima unit, tampil di menu **Handover**. Upload foto, isi nama customer, unit, tanggal, dan keterangan. Pastikan customer sudah setuju fotonya ditampilkan di website.

> **Sudah memasang Code.gs versi sebelumnya?** Ganti isinya dengan `apps-script/Code.gs` yang baru, lalu pilih **Terapkan › Kelola deployment › Edit › Versi baru › Terapkan**. Tanpa langkah ini, Header Video, upload video, dan Handover tidak bisa disimpan.

## Domain sendiri (opsional)
Buka **Settings › Pages › Custom domain**, isi misalnya `hyundaijogja.com`, lalu atur DNS di penyedia domain sesuai petunjuk GitHub.

## Catatan
- Harga awal adalah harga OTR Jakarta dari hyundai.com, hanya sebagai acuan. Sesuaikan di admin.
- Foto unit diambil langsung dari situs hyundai.com. Foto yang Anda upload lewat admin disimpan di Google Drive, di folder "Hyundai Jogja – Foto Website".
- Berita punya alamat sendiri, misalnya `…/?berita=judul-artikel`, agar bisa diindeks Google. Daftarkan website ke Google Search Console untuk mempercepat indeks.
- Tanpa `ANTHROPIC_API_KEY`, chat dan pencarian AI menjawab dari data unit di website.
