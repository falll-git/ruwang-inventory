# Ruwang Inventory

Dummy web interaktif untuk pengelolaan persediaan restoran, gudang, dan supplier. Tampilan memakai Studio Mono dengan aksen Everyday Blue. Status Habis, Minimum, Dalam proses, dan Selesai menggunakan warna, ikon, serta teks. Tabel, panel notifikasi, jadwal stock opname, dan indikator minimum dirancang untuk penggunaan sehari-hari di desktop dan ponsel.

## Jalankan untuk review

Dari folder repo, gunakan Node.js 24 dan npm.

```powershell
npm ci
npm run build
npm run preview
```

Buka [dashboard Inventory](http://127.0.0.1:3170/). Perintah `npm run dev` tersedia untuk pengembangan. Demo review memakai build statis dan penyimpanan browser.

## Alur presentasi

1. Mulai di **Nori Karya → Gudang Pusat** sebagai **Admin Gudang**. Cari **Beras sushi** di Persediaan untuk melihat 125 kg dengan minimum 75 kg.
2. Buat permintaan pengeluaran 50 kg untuk Dapur Senayan. Siapkan barang, konfirmasi serah terima, lalu validasi sebagai Admin Gudang. Alarm muncul tepat pada 75 kg.
3. Buka alarm Beras sushi dan buat PO untuk **Mitra Pangan**. Saran 7 karung membawa stok ke target 250 kg. Ganti peran ke **Kepala Gudang** untuk menyetujui dan mengirim PO.
4. Pindah ke workspace **Mitra Pangan**. Konfirmasi PO dan buat surat jalan. Kembali ke Nori Karya untuk memeriksa dan memfinalisasi penerimaan. Masukkan 6 karung layak dan 1 karung rusak untuk menunjukkan retur dan sisa PO. Terima penggantinya untuk menutup PO.
5. Buka **Stock opname** di Gudang Pusat. Mulai sesi sebagai Admin Gudang, isi hitung fisik sebagai Staff Gudang, verifikasi sebagai Admin Gudang, lalu setujui sebagai Kepala Gudang. Untuk contoh selisih, masukkan 247 kg untuk Beras sushi setelah saldo mencapai 250 kg. Untuk mensimulasikan hitung fisik barang lain, siapkan angka dari ekspor persediaan sebelum membuka sesi.
6. Gunakan **Ruwang Platform** untuk onboarding organisasi dan undangan. **Dapur Rasa** adalah organisasi terpisah untuk meninjau perbedaan cakupan.
7. Tombol **Reset demo** mengembalikan data awal. Menu **Keluar akun** membuka pemilih akun simulasi.

## Skenario tambahan

- Buka pengiriman Nusa Dingin yang menunggu penerimaan. Pada pemeriksaan Tuna fillet, gunakan **Pecah lot** untuk mencatat batch berbeda dari satu surat jalan. Gunakan **Catat barang tambahan** apabila ada barang di luar surat jalan. Barang tambahan tercatat untuk retur dan tidak diposting ke stok.
- Transfer 20 kg dari Gudang Pusat ke Gudang Senayan. Terima 18 kg, lalu buat **Kirim balik barang** untuk sisa yang ditolak. Pindah ke gudang asal dan gunakan **Terima barang kembali** setelah kiriman tiba. Surat jalan balik dan jumlah yang diterima terlihat pada detail transfer.

## Penyimpanan dan pemeriksaan

Workspace berbagi satu dataset di penyimpanan browser. Peran, undangan, tanggal simulasi, lampiran bukti, serta notifikasi berjalan lokal. Lampiran transaksi direpresentasikan oleh nama berkas. Ekspor laporan dapat diunduh sebagai CSV dan XLSX. Bukti transaksi memiliki versi cetak dan CSV.

Jalankan `npm run typecheck` dan `npm run test:domain` untuk pemeriksaan tipe serta aturan operasional. Dokumen acuan produk ada di [Spesifikasi v1.0](docs/Ruwang-Inventory-Spesifikasi-v1.0.md).
