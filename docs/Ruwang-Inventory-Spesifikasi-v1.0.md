# Ruwang Inventory

**Spesifikasi kebutuhan produk dan flowchart final**

Versi 1.0 · Acuan dummy web dan pengembangan berikutnya

## 01 / Keputusan produk

Ruwang Inventory adalah platform persediaan multi-organisasi dan multi-lokasi yang menghubungkan toko, gudang, dan supplier. Pengguna memantau persediaan aktual, mencatat pergerakan barang, melakukan stock opname berkala, menerima peringatan stok minimum, serta memesan dan menerima barang dari supplier dalam satu siklus operasional.

| Aspek | Keputusan final |
| --- | --- |
| Target awal | Restoran dan bisnis F&B, termasuk toko dengan banyak outlet. Katalog dan lokasi bersifat generik agar dapat digunakan bisnis lain yang menjual atau menggunakan barang habis pakai. |
| Model organisasi | Satu platform untuk banyak organisasi independen dengan banyak lokasi. Toko dan supplier dapat memiliki hubungan banyak-ke-banyak. |
| Supplier | Portal supplier menerima, menanggapi, memproses, dan mengirim pesanan. Pengelolaan gudang internal supplier masuk pengembangan lanjutan. |
| Pengeluaran ke dapur | Petugas gudang mencatat pengeluaran untuk penggunaan operasional. Jika dapur memiliki persediaan tersendiri, perpindahannya dicatat sebagai transfer dan pemakaiannya dicatat dari dapur. |
| Stock opname | Rutin setiap akhir bulan, per lokasi. Admin memeriksa, Kepala Gudang/Owner menyetujui, lalu sistem mem-posting penyesuaian. Finance dapat memeriksa laporan. |
| Alarm | Otomatis ketika stok aktual ≤ batas minimum, termasuk tepat pada ambang. Admin meninjau dan membuat pesanan secara sadar. |
| Pembayaran | PO memuat jumlah, harga yang disepakati dan informasi pengiriman. Pembayaran dan akuntansi penuh dilaksanakan di luar aplikasi pada rilis awal. |
| Akuisisi | Ruwang mengundang toko dan supplier. Barter promosi merupakan strategi bisnis. Sistem mendukung onboarding dan hubungan toko-supplier. |

**Cakupan inti.** Penerimaan, pengeluaran, transfer, stock opname, alarm, pemesanan dan penerimaan pesanan supplier. Ketiganya (penerimaan, pengeluaran, dan stock opname) merupakan proses utama yang diminta Kepala IT. Transfer, persetujuan, retur, dan pengadaan menyelesaikan kebutuhan operasional di antara proses tersebut.

**Keputusan produk.** Spesifikasi ini menjadi sumber acuan fitur, alur, data, hak akses, status, tampilan, dan kriteria penerimaan dummy. Keputusan di dalamnya diambil berdasarkan mandat pengguna, arahan Kepala IT, dan penyempurnaan flowchart. Nama toko, supplier, harga dan angka simulasi bersifat ilustratif.

<!-- page -->

## 02 / Organisasi, lokasi, dan katalog

**ORG-01 — Organisasi.** Setiap toko/bisnis memiliki identitas dan workspace sendiri. Supplier merupakan organisasi yang dapat memiliki hubungan terverifikasi dengan satu atau banyak toko. Pengguna dapat memiliki keanggotaan di beberapa organisasi dan memilih workspace aktif.

**ORG-02 — Lokasi.** Struktur hierarkis organisasi → cabang/outlet → lokasi penyimpanan. Cabang dipakai sebagai pengelompokan, sedangkan saldo tersimpan di lokasi penyimpanan yang ditandai sebagai tempat stok. Contoh Gudang Pusat, Gudang Outlet A, Cold Storage, Dapur. Lokasi yang tidak menyimpan stok dapat digunakan sebagai tujuan pemakaian. Ringkasan tingkat cabang/organisasi berasal dari saldo lokasi fisik di bawahnya.

**ORG-03 — Onboarding.** Admin Ruwang mendaftarkan organisasi dan mengundang Owner. Owner membuat lokasi, mengundang petugas, mengatur peran, mengisi katalog, menghubungkan supplier, serta menyetujui stok awal. Organisasi memiliki zona waktu operasional (default Asia/Jakarta, dapat dipilih sesuai lokasi), format rupiah dan bahasa Indonesia.

**CAT-01 — Katalog barang.** Kode/SKU unik dalam organisasi, nama, kategori, foto opsional, satuan dasar, satuan kemasan, konversi, jenis pelacakan, status aktif/arsip. Kategori awal bahan baku kering, bahan segar, frozen, minuman, kemasan, dan kebutuhan operasional. Pendaftaran barang tetap fleksibel terhadap kategori lainnya.

**CAT-02 — Detail lokasi dan supplier.** Setiap barang dapat ditugaskan ke banyak lokasi dengan batas minimum dan target stok opsional yang berbeda. Hubungan barang-supplier berisi SKU supplier, kemasan, isi per kemasan, harga, lead time, status penawaran, serta supplier pilihan. Satu barang dapat dibeli dari banyak supplier.

**CAT-03 — Satuan dan lot.** Saldo dihitung dalam satuan dasar barang dengan presisi hingga tiga desimal untuk berat/volume. Barang hitungan (pcs) memakai bilangan bulat di satuan dasar. Contoh beras memakai kg sebagai dasar, 1 karung = 25 kg, 3 karung = 75 kg. Konversi dicatat pada dokumen transaksi agar perubahan konfigurasi berlaku untuk transaksi selanjutnya. Barang dapat dilacak berdasarkan kuantitas saja atau berdasarkan lot/batch. Produk dengan pengaturan kedaluwarsa wajib mencatat tanggal kedaluwarsa saat penerimaan lot. Rekomendasi pengeluaran lot mengutamakan tanggal kedaluwarsa terdekat (FEFO), dengan pemilihan lot oleh petugas. Lot yang kedaluwarsa atau rusak dikeluarkan dari stok layak pakai dan diproses sebagai pengeluaran khusus atau karantina.

**CAT-04 — Stok awal.** Admin memasukkan stok pembukaan per lokasi, barang, unit dasar dan lot bila berlaku. Kepala Gudang/Owner menyetujui. Sistem mencatat transaksi pembukaan dengan tanggal, jumlah dan alasan. Master barang, lokasi, serta satuan yang mempunyai histori diarsipkan. Lokasi dengan stok, transfer atau dokumen aktif harus diselesaikan sebelum diarsipkan.

**CAT-05 — Kondisi stok.** Stok yang sudah diterima dapat ditandai Layak, Karantina, Rusak atau Kedaluwarsa pada detail barang/lot dan dipecah berdasarkan kuantitas. Admin mengubah kondisi dengan alasan dan bukti bila relevan. Reklasifikasi tercatat di jurnal, jumlah fisik total tetap sama dan jumlah layak dihitung ulang. Barang yang diperiksa ulang dan dinyatakan layak dapat dilepas dari karantina. Lot kedaluwarsa tetap dikeluarkan melalui bukti pengeluaran khusus. Sistem mendeteksi kedaluwarsa sesuai tanggal lokal lokasi, dan memperbarui stok layak serta alarm.

<!-- page -->

## 03 / Pengguna dan otorisasi

| Peran | Tanggung jawab dan cakupan |
| --- | --- |
| Admin Ruwang | Onboarding, status organisasi, undangan Owner, hubungan platform, serta akses bisnis melalui penugasan resmi dalam organisasi terkait. |
| Owner/Manajemen | Seluruh lokasi dalam organisasinya, pengaturan pengguna, persetujuan, dashboard, harga dan laporan. |
| Kepala Gudang | Persetujuan stok awal, stock opname, PO, koreksi dan pengecualian transfer pada lokasi yang ditugaskan. |
| Admin Gudang | Master lokal sesuai izin, input/pemeriksaan transaksi, validasi penerimaan dan pengeluaran, pengajuan PO, pemantauan alarm dan laporan. |
| Staff Gudang | Mencatat penerimaan, picking/pengeluaran, transfer, menghitung fisik, dan menyerahkan hasil untuk validasi. |
| Staff Operasional | Membuat permintaan barang dan mengonfirmasi hasil serah terima untuk bagian/lokasinya. |
| Finance | Membaca PO, harga, laporan penerimaan, mutasi, dan stock opname di organisasi/lokasi yang ditugaskan. |
| Admin Supplier | Mengelola katalog penawaran, hubungan toko, harga, konfirmasi PO dan pengiriman supplier sendiri. |

| Tindakan | Pelaksana | Pengesah |
| --- | --- | --- |
| Membuat stok awal/koreksi | Admin Gudang | Kepala Gudang/Owner |
| Penerimaan, pengeluaran, transfer reguler | Staff/Admin Gudang | Admin Gudang/Owner sesuai lokasi |
| Menutup selisih transfer | Admin Gudang | Kepala Gudang/Owner berwenang atas lokasi terkait |
| Stock opname | Staff menghitung, Admin memeriksa | Kepala Gudang/Owner |
| PO toko dan perubahan biaya/jumlah | Admin Gudang | Kepala Gudang/Owner, sesuai lokasi tujuan |
| Konfirmasi dan pengiriman supplier | Admin Supplier | Admin Supplier berwenang |
| Meninjau laporan | Owner, Kepala, Admin, Finance | Sesuai izin organisasi/lokasi |

**ACC-01 — Akses.** Izin harus berlaku di tingkat organisasi, lokasi, dan aksi. Pada operasi dua lokasi, petugas asal memperoleh akses ke pengiriman dan petugas tujuan memperoleh akses ke penerimaan. Supplier melihat PO yang ditujukan kepadanya dan data penerimaan terkait. Informasi stok internal toko, harga supplier lain, pengguna serta laporan internal tetap dalam lingkup toko. Hubungan toko-supplier memerlukan persetujuan kedua pihak.

**ACC-02 — Organisasi kecil.** Satu pengguna dapat memegang beberapa peran. Owner dapat memberi izin validasi rutin dan persetujuan kepada orang yang sama untuk pilot organisasi kecil. Jika tersedia petugas terpisah, persetujuan stok awal, stock opname, koreksi dan PO dilakukan oleh pengguna lain. Aplikasi mencatat identitas pembuat, validator dan penyetuju pada setiap dokumen.

<!-- page -->

## 04 / Aturan inti persediaan

**STK-01 — Saldo dan riwayat.** Setiap perubahan saldo berasal dari transaksi yang berhasil difinalisasi. Buku mutasi menyimpan organisasi, barang, lokasi, lot jika berlaku, jumlah bertanda, satuan transaksi serta nilai ekuivalen satuan dasar, nomor referensi, jenis transaksi, waktu, pelaku dan alasan. Saldo dapat direkonstruksi dari mutasi. Histori selesai dipertahankan. Kesalahan diperbaiki melalui dokumen koreksi/pembalik yang tertaut dan disetujui.

| Kejadian | Dampak saldo aktual |
| --- | --- |
| Stok awal disetujui | Bertambah sesuai jumlah pembukaan. |
| Penerimaan divalidasi | Bertambah sebesar kuantitas diterima dan layak. |
| Pengeluaran divalidasi | Berkurang sebesar kuantitas serah terima/pembuangan/retur. |
| Transfer dikirim | Asal berkurang, barang masuk catatan dalam transit. |
| Transfer diterima | Tujuan bertambah sebesar kuantitas layak, transit berkurang sesuai hasil penerimaan. |
| Stock opname disetujui | Bertambah atau berkurang sebesar selisih yang disetujui. |
| Draft, permintaan, PO, QC belum selesai | Dampak stok aktual = 0. |

**STK-02 — Definisi jumlah.** Stok aktual adalah saldo barang yang sudah diterima dan dicatat di lokasi. Stok layak pakai adalah bagian yang boleh diterbitkan untuk pemakaian, dan dikecualikan dari stok layak jika karantina atau kedaluwarsa. Jumlah dalam perjalanan dan sisa pesanan ditampilkan terpisah, dengan label yang jelas. Alarm menggunakan stok layak pakai aktual agar barang yang tidak dapat digunakan tidak menutupi kekurangan stok. Stok layak dan saldo aktual sama untuk barang normal yang tidak berkondisi khusus.

**STK-03 — Validasi.** Kuantitas positif sesuai presisi satuan, SKU dan lokasi aktif, konversi valid, lot yang diwajibkan terisi, penerima/pengirim sesuai hak akses. Pengeluaran dan dispatch transfer memeriksa saldo layak saat finalisasi dan menolak saldo negatif. Pengeluaran rusak/kedaluwarsa memakai saldo fisik yang bersangkutan. Gunakan validasi ulang di server ketika produksi. Permintaan dan persetujuan awal tidak memesan kuantitas. Saldo dapat berubah sebelum serah terima.

**STK-04 — Konsistensi.** Dalam implementasi produksi, finalisasi dokumen, mutasi, saldo, dan perubahan status wajib atomik. ID transaksi/finalisasi unik mencegah posting ganda ketika pengguna mengulang klik atau jaringan terputus. Operasi paralel untuk stok yang sama harus menghasilkan saldo benar. Cek alarm dilakukan setelah perubahan saldo berhasil, dan peringatan diinformasikan dengan retry jika pengiriman notifikasi gagal. Pada dummy, satu store data menyinkronkan angka pada semua layar dan aksi.

**STK-05 — Periode.** Catatan transaksi menggunakan waktu finalisasi dan tanggal operasional. Stock opname menetapkan snapshot dan cut-off. Posting mundur pada periode yang sudah ditutup ditolak. Koreksi dilakukan pada periode aktif dengan alasan dan referensi periode asal. Gunakan zona waktu lokasi pada jadwal dan laporan.

<!-- page -->

## 05 / Master flowchart operasional

**FC-01 — Siklus inventori dan pengadaan.** Penerimaan mengisi persediaan, pengeluaran mengurangi persediaan, transfer memindahkan persediaan, dan stock opname menyelaraskan saldo. Alarm memicu tindak lanjut pengadaan. Supplier dan toko terhubung oleh PO dan penerimaan yang dapat dibandingkan.

```mermaid
flowchart TD
  A["Saldo persediaan per lokasi"]
  B["Pengeluaran dan transfer"]
  C{"Stok layak ≤ minimum?"}
  D["Alarm Admin Gudang"]
  E["PO toko disetujui"]
  F["Supplier konfirmasi dan kirim"]
  G["Penerimaan dan QC"]
  H["Retur / selisih diterima"]
  I["Stock opname akhir bulan"]
  J["Setujui selisih dan posting"]
  A --> B
  B --> A
  A --> C
  C -->|Ya| D
  C -->|Tidak| A
  D --> E
  E --> F
  F --> G
  G -->|Layak| A
  G -->|Ditolak| H
  H --> F
  A --> I
  I --> J
  J --> A
```

**Titik kendali bersama**

- Setiap alur menunjukkan lokasi, pelaku, referensi, status dan perubahan saldo yang dihasilkan.
- PO juga dapat dibuat secara terencana sebelum batas minimum tercapai. Toko tetap dapat bertransaksi dengan supplier yang belum memiliki akun portal melalui pesanan eksternal yang dicatat.
- Penerimaan manual, penggunaan, transfer, pengembalian dan penyesuaian stock opname semuanya menggunakan buku mutasi yang sama.
- Status pesanan, status penerimaan, dan status persediaan merupakan informasi terhubung yang memiliki siklus masing-masing. PO dalam perjalanan terlihat di dashboard sebagai komitmen, saldo aktual berasal dari hasil finalisasi.

<!-- page -->

## 06 / Flowchart 1 — Penerimaan barang

**REC-01 — Pencatatan.** Staff memilih lokasi tujuan, supplier, PO/pesanan eksternal bila tersedia serta nomor surat jalan. Penerimaan manual tetap didukung melalui izin Admin dengan supplier, alasan dan referensi yang diisi. Sistem mengambil detail barang dan sisa jumlah yang bisa diterima dari PO terkait.

**REC-02 — Inspeksi.** Staff membandingkan jenis, kuantitas, unit dan kondisi terhadap surat jalan/PO. Per baris mencatat kuantitas dikirim, diterima layak, ditolak, kurang, lot/expiry sesuai konfigurasi, bukti foto atau dokumen opsional serta alasan selisih. Barang yang belum lolos QC atau ditolak dicatat sebagai titipan/karantina penerimaan, tanpa saldo layak. Kelebihan di luar PO dipisahkan sampai ada revisi yang disetujui atau dipulangkan.

```mermaid
flowchart TD
  A["Supplier datang / surat jalan"]
  B["Staff catat dan periksa barang"]
  C{"Ada jumlah layak?"}
  D["Catat hasil diterima dan selisih"]
  E["Catat penolakan / retur"]
  F{"Admin validasi?"}
  G["Posting jumlah layak dan bukti terima"]
  H["Kembalikan ke Staff untuk revisi"]
  A --> B
  B --> C
  C -->|Ya| D
  C -->|Tidak| E
  D --> F
  E --> F
  F -->|Setuju| G
  F -->|Revisi| H
  H --> B
```

**REC-03 — Validasi.** Admin meninjau hasil dan memfinalisasi. Sistem membuat bukti penerimaan (Bukti Barang Masuk), menambah stok hanya sebesar jumlah layak, memperbarui kuantitas diterima PO, membuat kejadian selisih bila relevan, dan menghitung ulang alarm. Penolakan penuh tetap memiliki bukti penolakan dengan jumlah mutasi 0. Retur fisik barang yang sejak awal ditolak menyelesaikan kasus tersebut. Barang yang sebelumnya sudah menambah saldo diproses sebagai pengeluaran retur.

**REC-04 — Status.** Draft → Menunggu validasi → Selesai, Selesai dengan selisih, atau Ditolak seluruhnya. Admin dapat meminta revisi sebelum validasi dan membatalkan draft. Detail selisih menyimpan tindakan penggantian, retur fisik atau penutupan sisa PO dengan persetujuan.

<!-- page -->

## 07 / Flowchart 2 — Pengeluaran barang

**OUT-01 — Permintaan.** Staff Operasional memilih asal, tujuan penggunaan, barang, jumlah dan alasan. Admin Gudang dapat mencatat permintaan langsung untuk pengambilan di gudang. Permintaan menunjukkan jumlah diminta, tersedia, dan yang benar-benar diserahkan. Jenis pengeluaran adalah pemakaian, kerusakan, kedaluwarsa, retur supplier, atau kehilangan dengan dokumen koreksi yang sesuai. Transfer memakai alur tersendiri.

```mermaid
flowchart TD
  A["Permintaan dari operasional / Admin"]
  B["Gudang cek stok dan lot"]
  C{"Jumlah layak cukup?"}
  D["Picking dan serah terima"]
  E["Ajukan sebagian / tolak / tunggu"]
  F{"Admin finalisasi?"}
  G["Posting pengurangan dan bukti keluar"]
  H["Perbaiki / hitung ulang"]
  I["Evaluasi alarm stok"]
  A --> B
  B --> C
  C -->|Cukup| D
  C -->|Kurang| E
  E -->|Jumlah disepakati| B
  D --> F
  F -->|Ya| G
  F -->|Gagal / revisi| H
  H --> B
  G --> I
```

**OUT-02 — Penyiapan.** Staff menyiapkan barang dan lot yang diizinkan. Jika stok kurang, pemohon dapat menyepakati jumlah sebagian, menunggu stok, atau membatalkan sisa permintaan. Pemeriksaan stok dilakukan kembali pada finalisasi. Barang kedaluwarsa tidak dapat dipilih untuk pemakaian. Untuk pengeluaran kerusakan atau kedaluwarsa, pilih saldo/lot yang akan dikeluarkan dan alasan.

**OUT-03 — Finalisasi.** Setelah gudang dan penerima menyepakati jumlah serah terima, Admin mem-posting jumlah yang benar-benar keluar dan menghasilkan Bukti Barang Keluar. Sisa permintaan tercatat untuk pemenuhan berikutnya atau penutupan dengan alasan. Jumlah yang belum diserahkan tidak mengurangi saldo. Sistem menguji kembali ambang stok dan membuat peringatan bila diperlukan. Retur atas stok yang sudah diterima wajib tertaut ke penerimaan bila data tersedia.

**OUT-04 — Status.** Draft → Diajukan → Disiapkan / Menunggu stok → Menunggu validasi → Selesai / Sebagian. Penolakan dan pembatalan memerlukan alasan. Riwayat menampilkan pemohon, penerima, lokasi, tipe, jumlah serta bukti jika ada.

<!-- page -->

## 08 / Flowchart pendukung — Transfer lokasi

**TRF-01 — Permintaan transfer.** Admin memilih lokasi asal, lokasi tujuan, barang, lot dan kuantitas. Kedua lokasi berada di organisasi yang sama, aktif, dan berbeda. Gudang asal mengatur pengambilan. Perpindahan antarcabang dilacak sejak keluar hingga diterima. Perpindahan antarbagian yang menyimpan stok mengikuti aturan serupa.

```mermaid
flowchart TD
  A["Buat transfer antar lokasi"]
  B{"Asal validasi dan stok cukup?"}
  C["Dispatch: asal - qty, transit + qty"]
  D["Tujuan count dan periksa"]
  E{"Penerimaan sesuai?"}
  F["Posting tujuan dan tutup transit"]
  G["Posting jumlah layak dan catat selisih"]
  H["Selesaikan selisih / retur dengan persetujuan"]
  I["Tunda / koreksi permintaan"]
  A --> B
  B -->|Ya| C
  B -->|Tidak| I
  I --> A
  C --> D
  D --> E
  E -->|Ya| F
  E -->|Tidak| G
  G --> H
```

**TRF-02 — Dispatch dan penerimaan.** Finalisasi dispatch mengurangi saldo asal dan menambah saldo dalam transit. Admin tujuan memvalidasi penerimaan dan stok tujuan bertambah sebesar jumlah layak. Sisa transit terdiri atas barang belum sampai atau selisih belum direkonsiliasi. Barang ditolak dapat dikembalikan ke asal melalui pengiriman balik terkait dan diposting ke asal setelah diterima. Selisih hilang atau rusak ditutup dengan transaksi penyelesaian transit yang disetujui Kepala Gudang/Owner, termasuk alasan dan bukti. Finalisasi transfer dijalankan per bagian sehingga pengiriman atau penerimaan parsial dapat ditelusuri.

**TRF-03 — Status.** Draft → Siap dikirim → Dalam perjalanan → Diterima sebagian / Selisih → Selesai. Draft dapat dibatalkan sebelum dispatch. Setelah dispatch perubahan ditangani sebagai penerimaan, pengembalian, atau penyelesaian selisih. Total pengiriman, penerimaan, barang kembali, kehilangan yang disahkan dan sisa transit harus dapat direkonsiliasi.

**TRF-04 — Peringatan.** Sistem mengevaluasi stok asal setelah dispatch dan stok tujuan setelah penerimaan atau pemulihan saldo. Persediaan dalam transit tidak dijumlahkan ke saldo fisik sebuah gudang.

<!-- page -->

## 09 / Flowchart 3 — Stock opname bulanan

**SO-01 — Jadwal.** Sistem menjadwalkan satu sesi rutin per lokasi penyimpanan pada hari terakhir setiap bulan. Default pukul 21.00 waktu lokasi, dapat disesuaikan dengan jam tutup. Pengingat H-3 dan hari pelaksanaan dikirim kepada Admin Gudang. Sesi tambahan di luar jadwal diizinkan untuk kebutuhan audit dan koreksi. Satu lokasi memiliki maksimal satu sesi aktif.

```mermaid
flowchart TD
  A["Pengingat akhir bulan"]
  B["Admin mulai sesi dan snapshot"]
  C["Staff hitung fisik per barang / lot"]
  D["Admin verifikasi dan alasan selisih"]
  E{"Kepala Gudang setuju?"}
  F["Posting selisih, tutup sesi, buka lokasi"]
  G["Hitung ulang / perbaiki data"]
  H["Laporan, arsip dan evaluasi alarm"]
  A --> B
  B --> C
  C --> D
  D --> E
  E -->|Ya| F
  E -->|Revisi| G
  G --> C
  F --> H
```

**SO-02 — Snapshot.** Saat sesi dimulai, sistem menyimpan saldo acuan dan waktu cut-off per barang/lot. Lokasi dikunci untuk posting stok masuk, keluar, transfer, atau koreksi hingga sesi diselesaikan. Dokumen dapat disiapkan dan diproses setelah pembukaan lokasi. Jika operasi harus berjalan segera, Kepala Gudang dapat membatalkan sesi dengan alasan dan membuat sesi ulang dengan snapshot baru. Aktivitas sesi batal tetap tercatat.

**SO-03 — Perhitungan.** Daftar mencakup barang yang ditugaskan ke lokasi termasuk stok nol dan barang tanpa mutasi pada bulan tersebut. Staff memasukkan hasil fisik, dengan saldo acuan disembunyikan pada layar penghitung untuk mencegah bias. Nilai 0 harus dimasukkan secara eksplisit. Barang fisik tambahan dapat dicatat melalui tambahan baris katalog/lot yang diverifikasi Admin. Setiap selisih memiliki alasan atau status investigasi.

**SO-04 — Verifikasi.** Admin melihat saldo sistem, fisik dan selisih. Kepala Gudang menyetujui laporan lengkap atau meminta hitung ulang. Selisih = fisik - saldo snapshot pada satuan dasar. Penyetujuan mem-posting selisih secara atomik, menyelesaikan sesi, membuka lokasi dan membuat laporan final. Selisih 0 disimpan sebagai hasil hitung tanpa mutasi kuantitas. Finance dapat melihat dan mengekspor laporan. Status Dijadwalkan → Berlangsung → Menunggu verifikasi → Menunggu persetujuan → Selesai. Revisi atau Dibatalkan menjadi cabang tercatat. Sesi yang terlambat tetap terlihat sampai tuntas.

<!-- page -->

## 10 / Alarm dan replenishment

**ALT-01 — Konfigurasi.** Admin mengatur ambang per SKU dan lokasi dalam satuan dasar, pilihan target stok yang lebih tinggi dari ambang, supplier pilihan dan penerima notifikasi. Contoh 3 karung beras setara 75 kg. Status normal untuk saldo > ambang, stok minimum untuk 0 < saldo ≤ ambang, dan stok habis untuk saldo = 0. Jika ambang belum diisi, peringatan stok minimum dikelompokkan sebagai belum dikonfigurasi. Stok habis tetap ditampilkan untuk barang aktif di lokasi.

```mermaid
flowchart TD
  A["Mutasi stok / perubahan ambang"]
  B{"Stok layak ≤ minimum atau habis?"}
  C["Buat / perbarui satu alarm aktif"]
  D["Admin menerima laporan dan tinjau PO terbuka"]
  E["Tindak lanjuti dan buat PO bila perlu"]
  F["Penerimaan layak / mutasi berikutnya"]
  G["Tutup alarm aktif jika saldo pulih"]
  A --> B
  B -->|Ya| C
  C --> D
  D --> E
  E --> F
  F --> A
  B -->|Tidak| G
```

**ALT-02 — Pemicu.** Setelah stok awal, penerimaan, pengeluaran, transfer, koreksi, stock opname, perubahan ambang, perubahan status lot atau lot memasuki tanggal kedaluwarsa, sistem mengevaluasi kondisi terkait. Peringatan memiliki kunci unik barang-lokasi. Perubahan dari minimum ke habis menaikkan urgensi. Selama kondisi sama, alarm dan angkanya diperbarui tanpa menciptakan notifikasi baru setiap kali halaman dibuka.

**ALT-03 — Tindakan admin.** Laporan alarm berisi SKU, lokasi, stok aktual/layak, ambang, waktu mulai, supplier, jumlah pesanan terbuka, urgensi dan penanggung jawab. Admin dapat menandai telah ditinjau, membuat PO, atau mencatat tindak lanjut. Status pengadaan terpisah dari kondisi stok. Saran pembelian bila target diisi = target - stok layak - sisa PO terkonfirmasi yang masih dapat diterima (minimum 0, dibulatkan ke kemasan supplier). Admin dapat mengubah jumlah. Jika target kosong, admin menentukan jumlah sendiri. Saran mencegah pembelian ganda dan PO membutuhkan persetujuan.

**ALT-04 — Penyelesaian.** Alarm berstatus Aktif → Ditinjau → Ditindaklanjuti → Selesai ketika saldo layak kembali di atas ambang (atau positif bila hanya alarm habis). Kenaikan urgensi tetap terlihat. Pengguna mendapat notifikasi baru saat kondisi pulih lalu jatuh kembali. Dashboard dan pusat notifikasi sinkron. Kanal wajib awal adalah in-app. WhatsApp/email merupakan integrasi lanjutan.

<!-- page -->

## 11 / Pemesanan toko ke supplier

**PUR-01 — Supplier dan penawaran.** Owner/Admin mengelola supplier langsung dan mengundang supplier untuk terhubung. Supplier portal menerima undangan, menerbitkan daftar penawaran barang/kemasan/harga, dan mengaitkan SKU supplier ke barang toko melalui verifikasi Admin toko. Supplier eksternal tetap dapat dicatat tanpa akun portal. Setiap PO memiliki satu supplier dan satu lokasi pengiriman.

Hubungan memiliki status Diundang, Aktif, Ditolak atau Dinonaktifkan. Penonaktifan menghentikan PO baru pada hubungan tersebut dan PO berjalan tetap dapat diselesaikan oleh pihak terkait.

**PUR-02 — Membuat PO.** Admin membuat dari alarm atau kebutuhan terencana, memilih lokasi, supplier, barang, kemasan, jumlah, harga satuan IDR, estimasi pengiriman, catatan dan referensi alarm jika ada. PO menyimpan snapshot unit/konversi, harga, subtotal, biaya pengiriman jika disepakati, dan total. Harga maupun jadwal dapat direvisi melalui persetujuan. Pembayaran, invoice accounting, pajak otomatis, dan rekonsiliasi bank belum merupakan langkah status PO.

```mermaid
flowchart TD
  A["Admin buat draft PO"]
  B{"Kepala Gudang / Owner setuju?"}
  C["Kirim PO ke supplier"]
  D["Supplier meninjau"]
  E{"Tanggapan supplier"}
  F["PO terkonfirmasi"]
  G["Usulan perubahan ke toko"]
  H["PO ditolak / batal"]
  I["Revisi draft"]
  A --> B
  B -->|Setuju| C
  B -->|Revisi| I
  I --> A
  C --> D
  D --> E
  E -->|Terima| F
  E -->|Ubah| G
  E -->|Tolak| H
  G --> B
```

**PUR-03 — Persetujuan dan tanggapan.** Kepala Gudang/Owner meninjau harga, jumlah, supplier, dan kebutuhan. Setelah disetujui, PO portal terkirim. Untuk supplier eksternal, Admin menandai pengiriman melalui kanal eksternal dan mencatat konfirmasi beserta referensi. Supplier menerima/menolak atau mengusulkan jumlah, harga dan jadwal baru. Usulan perubahan tersimpan sebagai versi PO dan disetujui toko sebelum berlaku. Supplier diminta mengonfirmasi versi final. Tidak ada posting stok pada langkah ini.

**PUR-04 — Status.** Draft → Menunggu persetujuan → Dikirim / Menunggu supplier → Terkonfirmasi. Cabang Revisi, Ditolak, dan Dibatalkan memiliki alasan. PO terkonfirmasi menjadi dasar pengiriman. Pembatalan setelah pengiriman terbatas pada sisa yang belum dikirim atau sudah direkonsiliasi dan memerlukan persetujuan kedua pihak atau catatan konfirmasi supplier eksternal.

<!-- page -->

## 12 / Pengiriman supplier dan penyelesaian PO

**SUP-01 — Portal supplier.** Dashboard menampilkan pesanan baru, pesanan terkonfirmasi, pengiriman aktif, perubahan yang menunggu, selisih penerimaan dan histori transaksi. Supplier bisa melihat detail berkas pesanan, pelanggan, tujuan kirim, kemasan, jadwal, harga yang disetujui serta respons toko.

**SUP-02 — Pengiriman.** Supplier memilih baris dan jumlah pesanan yang sudah disiapkan, membuat surat jalan/pengiriman dengan nomor, tanggal, tujuan dan perkiraan tiba, lalu menandai dikirim. Satu PO mendukung banyak pengiriman. Penerimaan toko dapat mengacu pada pengiriman. Kuantitas lebih dikarantina atau dikembalikan sampai disetujui. Pembatalan sisa PO diperbolehkan setelah pihak terkait menyepakati alasan dan jumlah.

```mermaid
flowchart TD
  A["PO terkonfirmasi"]
  B["Supplier siapkan dan buat surat jalan"]
  C["Supplier tandai barang dikirim"]
  D["Toko jalankan penerimaan dan QC"]
  E{"Semua qty diterima / sisa disepakati?"}
  F["PO selesai / ditutup sebagian"]
  G["Tampilkan selisih dan sisa pesanan"]
  H["Supplier ganti / kirim sisa / sepakat tutup"]
  A --> B
  B --> C
  C --> D
  D --> E
  E -->|Ya| F
  E -->|Belum| G
  G --> H
  H -->|Kirim lagi| B
  H -->|Tutup sisa| E
```

**SUP-03 — Rekonsiliasi.** Per baris PO simpan jumlah disetujui, dikirim kumulatif, diterima layak, ditolak, kekurangan, sisa penggantian/pengiriman dan sisa yang dibatalkan. Sisa kewajiban = disetujui - diterima layak - sisa yang dibatalkan secara resmi. Qty ditolak belum memenuhi kewajiban. Toko dan supplier menyepakati penggantian/retur atau penutupan sisa. Semua pengiriman dan penerimaan tetap tertaut. PO selesai ketika kewajiban 0 dan tidak ada selisih atau retur yang belum diselesaikan. PO dengan sisa yang resmi dibatalkan berstatus Ditutup sebagian.

**SUP-04 — Status pemenuhan.** Terkonfirmasi → Diproses → Dikirim / Dikirim sebagian → Diterima sebagian / Selisih → Selesai / Ditutup sebagian. Status pemenuhan dihitung dari pengiriman serta penerimaan. Status persetujuan dan tanggapan PO tetap tersedia pada histori. Satu transaksi supplier hanya mengubah data yang dibagi dengan toko terkait. Toko memiliki otoritas penerimaan fisik dan mutasi stok.

<!-- page -->

## 13 / Data, dokumen, dan pelaporan

| Entitas | Data inti |
| --- | --- |
| Organisasi, lokasi, pengguna | ID, jenis organisasi, hierarki, zona waktu, status, keanggotaan dan cakupan peran. |
| Barang, satuan, konversi, lot | SKU, kategori, satuan dasar, faktor, pelacakan, foto, lot dan kedaluwarsa. |
| Penugasan barang-lokasi | Barang, lokasi, ambang, target stok dan penanggung jawab. |
| Supplier dan penawaran | Hubungan organisasi, kontak, SKU supplier, kemasan, harga dan lead time. |
| Saldo dan mutasi | Barang, lokasi, lot, qty dasar, kondisi, status transit, tipe, referensi dan waktu. |
| Penerimaan, pengeluaran, transfer | Nomor, lokasi, pihak terkait, baris qty, alasan, bukti, status dan persetujuan. |
| Stock opname | Periode, lokasi, snapshot, daftar hitung, selisih, alasan, verifikator dan persetujuan. |
| Alarm dan notifikasi | Barang/lokasi, ambang, urgensi, status, penerima, tindakan, referensi PO. |
| PO, pengiriman, retur | Nomor, supplier, lokasi, versi, baris, harga, qty, jadwal, status dan relasi penerimaan. |
| Audit log | Organisasi, pelaku, aksi, entitas, nilai sebelum/sesudah bila relevan, waktu dan alasan. |

**DOC-01 — Nomor dan bukti.** Nomor dokumen unik dalam organisasi dan tipe, otomatis ketika dibuat (contoh PO-202612-0001, IN-202612-0001, OUT-202612-0001, TRF-202612-0001, SO-202612-0001). Setiap dokumen memiliki tautan ke sumber dan transaksi turunannya. Bukti penerimaan, pengeluaran, transfer, PO, dan laporan SO dapat ditinjau, dicetak dan diekspor. Lampiran foto/surat jalan bersifat opsional kecuali pengecualian yang membutuhkan bukti sesuai aturan organisasi.

| Laporan | Isi |
| --- | --- |
| Persediaan aktual | Per barang, lokasi, lot, qty dasar/satuan tampil, kondisi, batas dan status. |
| Mutasi dan kartu stok | Saldo awal, penerimaan, pengeluaran, transfer, koreksi, saldo akhir, referensi dan pelaku. |
| Penerimaan & pengeluaran | Periode, lokasi, supplier/tujuan, barang, jumlah, jenis pergerakan dan dokumen bukti. |
| Stock opname | Periode, saldo snapshot, fisik, selisih +/-, alasan, approval dan referensi mutasi. |
| Alarm dan PO | Barang minimum/habis, waktu, lokasi, tindakan, PO, umur peringatan dan status. |
| Supplier dan pengadaan | PO per supplier, jumlah dipesan/dikirim/diterima, retur, sisa, biaya pesanan dan status. |

**RPT-01 — Filter.** Semua laporan memiliki filter relevan untuk rentang tanggal, lokasi, barang, kategori, supplier, tipe dan status. Rekap organisasi menjumlahkan kuantitas hanya dalam satuan barang yang sama atau setara. Dashboard menampilkan jumlah SKU/lokasi/transaksi agar angka berbeda satuan tidak digabung menjadi angka stok fisik yang menyesatkan. Export CSV/XLSX dan versi cetak untuk kebutuhan operasional. Laporan nilai PO hanya mencakup biaya pesanan yang tercatat. Valuasi persediaan dan akuntansi penuh masuk pengembangan lanjutan.

<!-- page -->

## 14 / Navigasi dan kebutuhan layar toko

Navigasi desktop terdiri atas sidebar ringkas yang bisa diperkecil, pemilih organisasi/lokasi dan header kontekstual. Aksi utama dapat dicapai dari dashboard, daftar dan halaman detail. Pengguna ponsel memiliki navigasi ringkas, akses cepat transaksi, serta kartu atau tabel responsif pada daftar barang.

| Kelompok layar | Kebutuhan tampilan dan interaksi |
| --- | --- |
| Login & workspace | Login, pilihan organisasi, masuk sebagai peran, lokasi aktif, halaman undangan. |
| Dashboard | Ringkasan stok kritis, kejadian hari ini, barang masuk/keluar, PO aktif, progres SO, alarm yang dapat ditindaklanjuti, aktivitas terakhir dan tren jumlah transaksi. |
| Persediaan | Tabel/kartu dengan pencarian, lokasi, kategori, status, SKU, foto kecil, qty aktual/layak, ambang, incoming terkonfirmasi. Detail barang menampilkan lokasi, lot/expiry, tindakan kondisi barang, supplier dan kartu stok. |
| Katalog barang | Daftar, tambah/edit/arsip, kategori, foto, satuan dan konversi, tracking dan pengaturan per lokasi. |
| Penerimaan | Daftar/status, detail surat jalan dan PO, periksa jumlah/lot, tandai layak/ditolak, alasan selisih, draft, review dan finalisasi. |
| Pengeluaran | Daftar permintaan, jenis dan tujuan, pemilih item/lot, saldo tersedia, pemenuhan sebagian, serah terima dan bukti. |
| Transfer | Daftar dispatch/inbound, form asal/tujuan, pengiriman, penerimaan kuantitas, selisih dan penyelesaian. |
| Stock opname | Kalender/jadwal, sesi aktif dan progres, layar hitung mobile, ringkasan selisih, persetujuan, laporan final. |
| Alarm | Daftar prioritas minimum/habis, filter lokasi, tindakan admin, PO terkait dan histori. |
| Supplier | Daftar, profil, status hubungan, undang, penawaran SKU/kemasan/harga dan histori. |
| Pesanan pembelian | Daftar/status, buat PO dari alarm atau manual, approval, tanggapan supplier, timeline pengiriman, detail penerimaan dan selisih. |
| Laporan | Tab/jenis laporan, filter, tabel, cetak/export dan detail sumber. |
| Pengaturan | Lokasi, pengguna/peran, kategori/satuan, jadwal SO, pengaturan notifikasi dan organisasi. |

**UX-01 — Pola interaksi.** Daftar memiliki pencarian, filter persisten dalam sesi, sorting, paginasi, empty state dan reset filter. Detail menyajikan status dan timeline yang dapat ditelusuri. Form memberi validasi di dekat field, total otomatis, draft, ringkasan sebelum aksi final, serta umpan balik hasil. Tombol finalisasi menampilkan kesibukan dan mencegah klik ganda. Transaksi dengan konsekuensi saldo meminta konfirmasi kuantitas dan lokasi. Keyboard dan layar sentuh sama-sama didukung.

<!-- page -->

## 15 / Portal supplier, Admin Ruwang dan identitas visual

| Area | Layar minimum dummy |
| --- | --- |
| Supplier | Dashboard pesanan, daftar pesanan, detail PO dan respons, usulan perubahan, detail/pembuatan pengiriman dan surat jalan, selisih/retur, penawaran barang, hubungan toko, profil dan notifikasi. |
| Admin Ruwang | Dashboard onboarding, organisasi toko & supplier, daftar hubungan, detail organisasi dan manajemen undangan/status platform. |

### Arah visual yang ditetapkan

**Karakter.** Modern, edgy, eye-catching, khas, trend-forward dan profesional. Lima gambar dari pengguna berfungsi sebagai acuan modul dan jenis informasi (dashboard, katalog, transaksi, laporan, user management). Ruwang Inventory akan memiliki komposisi dan komponen yang dirancang khusus. Dari referensi Ruwang Promosi, ambil ketegasan tipografi, kontras, komposisi grafis, foto barang dan konsistensi desktop–mobile, disesuaikan dengan penggunaan inventory harian.

| Elemen | Keputusan |
| --- | --- |
| Warna merek | Charcoal gelap #171D22, off-white hangat #F5F4EC dan aksen elektris lime #D6F44B. Aksen pendukung cobalt #3157E8 untuk navigasi/data sekunder. Warna ungu dikeluarkan dari palet rilis awal. |
| Tipografi | Space Grotesk untuk headline/angka utama, Inter untuk teks, form dan tabel. Angka tabular untuk saldo dan harga. |
| Hierarki | Dashboard menekankan kebutuhan tindakan sekarang, stok berisiko, dan alur pengadaan. Komposisi asimetris yang terkendali, garis/batas tegas, angka besar hanya pada informasi penting. |
| Komponen khas | Stock status rail, indikator batas minimum, timeline penerimaan/PO, selector lokasi, panel aksi, kartu SKU, tabel padat, serta form multi-baris yang terasa menyatu dengan produk. |
| Status | Green untuk aman/selesai, amber untuk minimum/perhatian, merah untuk habis/gagal, biru untuk proses. Setiap status dibedakan secara visual dengan warna, teks, dan ikon. |
| Material visual | Foto barang kecil dan faktual, ikon dengan gaya seragam, tekstur/aksen grafis seperlunya di area hero/dashboard. Data transaksi tetap menjadi fokus layar kerja. |
| Responsivitas | Desktop 1440, tablet 768 dan ponsel 390 px sebagai viewport QA awal. Tabel lebar memakai scroll horizontal selektif atau tampilan kartu. Tombol aksi utama mudah dijangkau. |

**UX-02 — Mutu visual.** Tiap layar memiliki hierarki dan tindakan yang jelas. Gunakan ruang kosong secara sengaja, radius dan bayangan terbatas, serta animasi mikro dengan tujuan (feedback, transisi status atau perpindahan panel). Hindari pola template dashboard berulang, ilustrasi hiasan generik, kartu statistik seragam, gradien berlebihan dan dekorasi tanpa fungsi. Pengurangan animasi mengikuti preferensi perangkat. Fokus keyboard, kontras, label form dan area sentuh minimal 44 px menjadi standar visual.

**UX-03 — Kesesuaian kerja.** Pembacaan kolom angka, status, jumlah dan satuan diprioritaskan. Detail transaksi lengkap dapat dibuka tanpa kehilangan konteks lokasi atau filter. Pada mobile, petugas dapat menyelesaikan penghitungan SO, pengeluaran dan penerimaan tanpa harus mengakses desktop.

<!-- page -->

## 16 / Cakupan dummy dan keputusan implementasi

**DUM-01 — Konsep dummy.** Aplikasi web responsif interaktif dengan Next.js + TypeScript, data simulasi lokal persisten di browser, serta mode perpindahan peran untuk presentasi. Gunakan struktur data dan aturan transaksi di dokumen ini. Satu sumber state lokal untuk toko, gudang, supplier, ID dokumen, mutasi, saldo dan notifikasi. Aksi toko dan supplier memakai data PO bersama secara konsisten. Seed dapat dikembalikan dengan fungsi reset data demo yang jelas.

| Tahap | Lingkup yang diputuskan |
| --- | --- |
| Dummy presentasi | Seluruh siklus inti di workspace toko, supplier, dan Admin Ruwang. Layar berfungsi, data berubah, perpindahan peran, aksi gagal dan hasil sukses terlihat. Supplier portal serta PO utuh ditampilkan sejak dummy agar nilai jaringan bisnis jelas saat presentasi. |
| Rilis operasional 1 | Persistensi backend, autentikasi, isolasi tenant, role, lokasi, master, jurnal stok, penerimaan, pengeluaran, transfer, stock opname, alarm in-app, supplier master dan PO tercatat. |
| Rilis operasional 2 | Portal supplier terhubung lintas organisasi, konfirmasi, perubahan PO, pengiriman parsial dan penyelesaian terintegrasi. Model PO dan hubungan supplier disiapkan sejak rilis 1. |
| Lanjutan | Inventory internal supplier, POS/resep, barcode, forecast, otomasi pengadaan lanjutan, peringatan kedaluwarsa proaktif, WhatsApp/email, pembayaran dan integrasi akuntansi. |

**DUM-02 — Data ilustratif.** Dua bisnis/restoran independen dengan nama fiktif, minimal dua outlet dan gudang pusat pada bisnis utama, tiga supplier yang melayani lebih dari satu toko, 20–30 SKU bahan baku/kemasan, tiga kategori kuantitas, saldo aman/minimum/habis, lot normal/kedaluwarsa, histori transaksi, PO berbagai status dan satu jadwal SO. Contoh ilustratif dapat terinspirasi Sushigan/Sushi Yay tanpa mengklaim hubungan bisnis. Skenario default berada pada toko utama dengan data terhubung ke peran supplier yang sesuai.

**DUM-03 — Interaksi wajib.** Buat/ubah barang, pindah lokasi, catat/validasi penerimaan dan pengeluaran, request transfer, dispatch dan terima, lihat alarm muncul, buat PO dari alarm, ganti workspace supplier, konfirmasi dan kirim, kembali ke toko untuk terima, stock opname/review/approve, filter laporan, dan reset demo. Dukungan draft, data kosong, kondisi tidak cukup stok, akses role terbatas, revisi/penolakan dan penerimaan parsial dibuktikan dengan skenario QA. Foto, grafik, dan angka berasal dari fixture atau state yang sesuai.

**DUM-04 — Batas teknis dummy.** Pengguna simulasi dan penyimpanan browser cukup untuk demonstrasi lintas peran pada perangkat yang sama. Lampiran dan notifikasi dapat disimulasikan dengan bukti tampilan yang sesuai. Export sederhana yang konsisten dengan data aktif dan cetak dokumen menjadi target dummy. Sistem produksi membutuhkan API, database, autentikasi, scheduler, pengiriman notifikasi, serta storage nyata.

<!-- page -->

## 17 / Kebutuhan nonfungsional dan kualitas produksi

| ID | Persyaratan |
| --- | --- |
| NFR-01 | Autentikasi aman, session handling, verifikasi keanggotaan dan otorisasi server pada setiap akses. Tenant dan lokasi diisolasi, termasuk API, ekspor, notifikasi dan attachment. |
| NFR-02 | Saldo harus konsisten untuk finalisasi bersamaan, percobaan ulang atau kegagalan parsial. Jurnal, saldo dan status bersifat atomik, idempotensi berlaku pada finalisasi. |
| NFR-03 | Audit peristiwa penting (perubahan role, unit, threshold, dokumen, approval, koreksi, stock lock), pencarian referensi dan ekspor untuk penelusuran. |
| NFR-04 | Scheduler bulanan dan evaluasi expiry/alarm berjalan pada timezone lokasi, tugas dapat retry tanpa membuat hasil duplikat. Peringatan stok transaksi tersedia segera setelah commit pada alur sukses. |
| NFR-05 | Aksesibilitas, keyboard, fokus yang terlihat, contrast check, layar 390/768/1440 px, pesan error yang menjelaskan cara memperbaiki data, dan loading/empty state. |
| NFR-06 | Target awal produksi halaman daftar p95 ≤ 2 detik dan finalisasi transaksi p95 ≤ 3 detik pada koneksi normal dan beban pilot yang ditentukan saat perencanaan teknis. Gunakan pagination dan indeks, uji beban sebelum release. |
| NFR-07 | Backup database dan attachment terjadwal, pemulihan diuji, logging dan pemantauan error/job, HTTPS, konfigurasi secret di server, lingkungan staging dan produksi terpisah. |
| NFR-08 | UI Bahasa Indonesia, format tanggal/waktu dan mata uang Indonesia, satuan jelas, angka desimal lokal, ekspor dengan kolom konsisten dan zona waktu laporan. |
| NFR-09 | Dokumen bisnis dan audit dipertahankan sesuai kebutuhan organisasi dan kebijakan retensi yang disetujui. Master yang dirujuk histori dapat diarsipkan. |
| NFR-10 | Aplikasi awal online-first. Draft dapat berada di sesi lokal pada dummy. Sinkronisasi offline multi-perangkat merupakan kebutuhan khusus yang perlu desain tambahan bila masuk pengembangan selanjutnya. |

### Arsitektur produk untuk rilis operasional

- Web responsif, API terpusat, basis data relasional dengan transaksi (PostgreSQL sebagai pilihan awal), penyimpanan lampiran privat, scheduler dan sistem notifikasi. API melakukan validasi otorisasi dan mutasi stok. Rincian framework backend, kontrak API dan skema fisik dituntaskan pada desain teknis setelah dummy.
- Ledger mutasi merupakan sumber histori yang dapat diaudit. Saldo aktual/layak adalah hasil mutasi dan evaluasi kondisi. Proyeksi incoming, transfer in-transit serta alert menjadi representasi terpisah.
- Hubungan organisasi dan supplier, PO, pengiriman dan penerimaan menjadi objek bersama yang diakses berdasarkan pihak berwenang. Mutasi gudang tetap dimiliki organisasi toko.
- Data dummy perlu memiliki ID dan relasi yang stabil agar rancangan UI dan skenario penerimaan dapat dipetakan ke API produksi dengan perubahan perilaku minimal.

<!-- page -->

## 18 / Kriteria penerimaan — skenario operasional

Skenario berikut adalah uji wajib dummy. Angka setiap skenario memakai fixture yang diketahui. Aksi yang berhasil dan gagal harus teramati pada status, saldo, riwayat dan UI terkait.

| ID | Skenario dan hasil yang diwajibkan |
| --- | --- |
| QA-01 | Stok 125 kg beras, ambang 75 kg, pengeluaran valid 50 kg → saldo 75 kg, satu alarm minimum, mutasi -50 kg. Permintaan sebelum validasi tidak mengubah saldo. |
| QA-02 | Dari alarm QA-01 buat PO 7 karung × 25 kg. Setelah approval dan supplier mengonfirmasi/kirim, saldo tetap 75 kg. PO dan pengiriman terlihat pada workspace pihak terkait. |
| QA-03 | Terima 7 karung dari QA-02 dengan 6 layak, 1 rusak/dikembalikan. Saldo 225 kg, mutasi +150 kg, alarm pulih, penerimaan selisih, sisa PO 25 kg. |
| QA-04 | Supplier mengganti 1 karung dan toko menerima → saldo 250 kg, PO selesai setelah retur/selisih sebelumnya diselesaikan. Alternatif persetujuan menutup sisa dengan alasan menghasilkan status Ditutup sebagian. |
| QA-05 | Mulai SO pada saldo 250 kg, hitung fisik 247 kg, selisih -3 kg. Sebelum approval saldo tetap 250 kg dan posting lain ditolak saat lock. Setelah approval saldo 247 kg, mutasi -3 kg dan laporan disetujui. |
| QA-06 | Transfer 20 kg dari lokasi A ke B. Dispatch asal -20 kg, transit +20 kg. Terima 18 kg → B +18 kg, sisa 2 kg ditangani dengan retur/penerimaan kemudian atau penyelesaian kehilangan yang disahkan. |
| QA-07 | Pengeluaran 6 kg saat stok layak 4 kg ditolak atau dipenuhi sebagian setelah kesepakatan. Saldo tidak negatif. |
| QA-08 | Penerimaan seluruhnya rusak, jumlah layak 0 kg. Bukti penolakan tersimpan dan saldo tidak bertambah. Penerimaan manual dengan supplier eksternal dan bukti valid dapat diposting. |
| QA-09 | Alarm barang-lokasi saat stok minimum tetap satu meskipun transaksi berikutnya membawa stok dari 3 menjadi 2 dan 1 karung. Stok 0 menaikkan urgensi. Pemulihan menutup alarm. Kekurangan berikutnya membuka alarm baru. |
| QA-10 | Staff Gudang tidak memiliki tombol approval Kepala Gudang kecuali memegang peran tersebut. User tenant A tidak melihat data internal tenant B. Supplier melihat PO dirinya sendiri dan respons penerimaan terkait. |
| QA-11 | Barang konversi karung/kg konsisten antara PO, kartu stok dan laporan. Lot kedaluwarsa tidak dapat dipilih untuk pemakaian. Lot yang kedaluwarsa memicu evaluasi stok layak. |
| QA-12 | Permintaan revisi PO, penolakan supplier, SO hitung ulang, permintaan pengeluaran sebagian, pembatalan draft, dan percobaan klik finalisasi ganda memberikan status/hasil yang konsisten. |

**QA-13 — UI.** Semua layar DUM-03 dapat didemonstrasikan melalui navigasi dan aksi normal pada desktop, tablet, serta ponsel. Cek data kosong, pencarian tanpa hasil, form salah, loading, keyboard, scroll, status, toast, bukti transaksi, laporan dan reset fixture. Angka dalam chart dan kartu harus berubah mengikuti transaksi.

<!-- page -->

## 19 / Ketertelusuran keputusan dan penutupan

| Sumber kebutuhan | Spesifikasi terkait |
| --- | --- |
| Kepala IT — flowchart penerimaan barang | REC-01–04, FC-01, STK-01–04. |
| Kepala IT — pengeluaran barang | OUT-01–04, TRF-01–04, STK-01–04. |
| Kepala IT — stock opname akhir bulan | SO-01–04, ACC-01–02 dan laporan SO. |
| Kepala IT — alarm batas bawah 3 karung | ALT-01–04, QA-01, QA-09, CAT-03. |
| Kepala IT — supplier menerima pesanan | PUR-01–04, SUP-01–04, ACC-01. |
| Kepala IT — toko dan supplier menggunakan aplikasi | ORG-01–03, PUR-01, portal supplier dan Admin Ruwang. |
| Pengguna — seluruh keputusan ambigu didelegasikan | Keputusan produk, presisi, approval, exception handling, scope dummy dan QA. |
| Pengguna — UI kreatif, edgy, eye-catching | UX-01–03, gambar referensi fungsi, responsivitas DUM/QA. |

### Penyelarasan flowchart sumber

- Gambar penerimaan menjadi dasar inspeksi surat jalan, pemeriksaan kualitas dan penyimpanan. Percabangan yang kurang jelas dipastikan sebagai lolos → diterima, gagal → ditolak/retur. Penerimaan sebagian ditambahkan.
- Dua gambar lain sama-sama stock opname. Diagram harian diadaptasi ke jadwal akhir bulan. Perhitungan mencakup seluruh barang yang ditugaskan ke lokasi. Approval dilakukan sebelum adjustment. Seluruh kegiatan terkait Finance memperoleh akses laporan.
- Flowchart pengeluaran dilengkapi dengan pola permintaan, pengambilan, serah terima dan posting. Transfer dan retur dibedakan berdasarkan tujuan fisik.
- Peringatan, PO dan supplier portal menjadi satu rangkaian dengan penerimaan. Gambar aplikasi terakhir digunakan untuk struktur fungsi, dan arahan identitas Ruwang Inventory diterapkan pada desain berikutnya.

**Referensi visual lokal untuk tahap desain.** Ruwang Promosi (repo D:/ruwang-promosi). Screenshot QA desktop dan mobile bernama ready-katalog-1440.png dan ready-katalog-390.png di folder work/ruwang-promosi-qa pada thread proyek promosi 2026-12-04. Keduanya diperiksa sebagai referensi arah visual.

### Referensi praktik operasional

1. [Oracle — Receipt Routing](https://docs.oracle.com/en/cloud/saas/supply-chain-and-manufacturing/25c/famli/receipt-routing.html), inspeksi dan routing penerimaan.
2. [LibreTexts — Inventory Control and Procurement](https://workforce.libretexts.org/Bookshelves/Food_Production_Service_and_Culinary_Arts/Introduction_to_Food_Production_and_Service_%28Egan%29/03%3A_Managing_Procurement_and_Food_Production/3.01%3A_Managing_Inventory_Control_and_Procurement), pengeluaran dalam operasional F&B.
3. [Oracle — Physical Inventory Snapshots](https://docs.oracle.com/en/cloud/saas/supply-chain-and-manufacturing/25c/famml/physical-inventory-snapshots.html), saldo acuan dan koordinasi perhitungan fisik.
4. [Odoo — Replenishment](https://www.odoo.com/documentation/17.0/applications/inventory_and_mrp/inventory/warehouses_storage/replenishment.html), ambang pemesanan dan saran replenishment.
5. [Oracle — Supplier Acknowledgment of Purchasing Documents](https://docs.oracle.com/en/cloud/saas/procurement/25d/oaprc/supplier-acknowledgment-of-purchasing-documents.html), supplier menerima, menolak atau mengusulkan perubahan PO.

**Penutupan.** Versi 1.0 merupakan baseline keputusan produk untuk penerjemahan ke user journey, wireframe, desain visual dan dummy interaktif. Implementasi dianggap mengikuti baseline ketika siklus toko-gudang-supplier dapat didemonstrasikan utuh dan lulus skenario penerimaan yang terkait. Perubahan kebutuhan selanjutnya dicatat sebagai revisi versi.
