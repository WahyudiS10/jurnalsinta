# Deploy Cloudflare Worker - Proxy untuk cekjurnal.id & DOAJ

## Langkah 1: Buat Worker

1. Buka [dash.cloudflare.com/workers](https://dash.cloudflare.com/workers)
2. Klik **"Create Worker"**
3. Beri nama: `jurnalfinder-proxy`
4. Hapus kode default, lalu **paste** seluruh isi `worker.js` dari repo ini
5. Klik **"Deploy"**

## Langkah 2: Set Custom Domain (Opsional tapi Disarankan)

Agar admin panel bisa auto-detect Worker:

1. Setelah Worker ter-deploy, klik nama Worker Anda
2. Buka tab **"Settings"** → **"Triggers"**
3. Cari **"Routes"** atau **"Custom domains"**
4. Tambahkan: `api.jurnal.kelasdata.my.id`
   - Pastikan domain `jurnal.kelasdata.my.id` sudah diarahkan ke Cloudflare
   - Jika belum, tambah `api` sebagai subdomain A record ke `104.18.32.74` (Cloudflare)

> **Jika tidak mau pakai custom domain**, bisa pakai URL Worker default:
> `https://jurnalfinder-proxy.<YOUR_SUBDOMAIN>.workers.dev`
> 
> Lalu update `PROXY_URL` di `sync-jurnal-x7k2.html` line sekitar 150.

## Langkah 3: Test

```bash
# Health check
curl -I https://api.jurnal.kelasdata.my.id/health

# Test proxy cekjurnal
curl https://api.jurnal.kelasdata.my.id/cekjurnal/api/jurnal.php?action=list&apc=gratis&per_page=5&page=1

# Test proxy DOAJ
curl https://api.jurnal.kelasdata.my.id/doaj/v4/search/journals/indonesia?pageSize=5
```

Semua harus return JSON dengan header `Access-Control-Allow-Origin: *`.

## Langkah 4: Update URL di Admin Panel

Jika menggunakan URL Worker default (bukan custom domain), ubah di `sync-jurnal-x7k2.html`:

```js
const PROXY_URL = 'https://jurnalfinder-proxy.WORKER_SUBDOMAIN.workers.dev';
```

## Keamanan

- Password admin: `adminjurnal123` (hardcoded, bisa di-grep & ubah)
- GitHub token hanya untuk push JSON ke repo
- Rate limit: Worker tidak punya limit ketat, tapi cekjurnal.id bisa rate limit kalau terlalu agresif
- Cache: cekjurnal 5 menit, DOAJ 1 jam
