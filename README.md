# Jurnal SINTA & Scopus Free APC

Direktori jurnal terakreditasi **SINTA 1-6** dan jurnal **Scopus Q1-Q4** di Indonesia yang **tidak memungut biaya publikasi (APC)** — untuk dosen, mahasiswa, dan peneliti.

**🌐 Deploy: [jurnal.kelasdata.my.id](https://jurnal.kelasdata.my.id)**

---

## Struktur File

```
jurnal_sinta/
├── index.html            # Halaman utama (SPA)
├── styles.css            # Styling modern (light/dark theme)
├── app.js                # Logika pencarian, filter, tab SINTA/Scopus
├── favicon.svg           # Ikon favicon
├── CNAME                 # Konfigurasi custom domain
├── jurnal.json           # Database SINTA Free APC (400+ jurnal)
├── jurnal_scopus.json    # Database Scopus (150+ jurnal)
├── sync-scopus.sh        # Skrip sync data dari cekjurnal.id
└── README.md
```

## Fitur

- 🔍 **Cari jurnal** berdasarkan nama, bidang ilmu, ISSN, penerbit, atau kata kunci apa pun
- 📑 **Tab Jurnal SINTA** — filter peringkat SINTA 1-6, bidang, bahasa, frekuensi, fast track
- 🌐 **Tab Jurnal Scopus** — filter kuartil Q1-Q4, APC (USD), fast track
- 📊 **Statistik** distribusi jurnal per peringkat/kuartil
- 🌙 **Dark / Light mode**
- 📱 **Responsive** untuk mobile
- 🔗 **Tombol link** langsung ke website resmi jurnal

## Data

Semua data dari [CekJurnal.id](https://cekjurnal.id) — platform integritas publikasi ilmiah Perpustakaan Politeknik Negeri Semarang.

| Dataset | Jumlah | Sumber |
|---------|--------|--------|
| Jurnal SINTA Free APC | 403 | `cekjurnal.id/jurnal-gratis` |
| Jurnal Scopus (termasuk Free APC) | 152 | `cekjurnal.id/jurnal` |

### Field per jurnal

| Field | Contoh |
|-------|--------|
| `id` | 12433 |
| `nama` | ADDIN |
| `penerbit` | LPPM IAIN Kudus |
| `sinta` | 1 |
| `e_issn` | 2476-9479 |
| `apc` | "0" (Rp 0 / Gratis) |
| `bahasa` | "English" |
| `frekuensi` | "2x setahun" |
| `scope` | ["Ilmu Pendidikan Islam", "Hukum Islam", ...] |
| `scope_en` | ["Islamic Education", "Islamic Law", ...] |
| `link` | https://journal.uinsuku.ac.id/... |
| `scopus_rank` | "Q1" |
| `h5_index` | 25 |
| `citations` | 3066 |

## Menjalankan Lokal

```bash
# Opsi 1: buka langsung
open index.html

# Opsi 2: server lokal
npx serve .
# atau
python3 -m http.server 8000
```

## Sinkronisasi Data

```bash
# Refresh data Scopus (default)
./sync-scopus.sh

# Refresh semua dataset
./sync-scopus.sh --all

# Refresh + auto git commit
./sync-scopus.sh --all --commit
git push origin main
```

## Deploy

Website menggunakan GitHub Pages dengan domain custom `jurnal.kelasdata.my.id`. Setel di:

**GitHub → Settings → Pages → Custom domain → `jurnal.kelasdata.my.id`**

File `CNAME` sudah termasuk di repository.

## Lisensi

Data jurnal di bawah hak **CekJurnal.id**. Website ini hanya menampilkan data sebagai referensi — verifikasi selalu dilakukan di website resmi jurnal.
