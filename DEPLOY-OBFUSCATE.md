# Journal SINTA & Scopus - Deployment Notes

## Build Obfuscated JS (Opsional)

Untuk mengobfuscate `app.js` agar tidak terbaca di view source:

```bash
npm install -g javascript-obfuscator
node build-obfuscated.js
```

Hasil: `app.obfuscated.js` (commit ke repo).

`index.html` otomatis load `app.obfuscated.js` jika ada, fallback ke `app.js`.

## Deploy Cloudflare Worker

1. Buka https://dash.cloudflare.com → Workers & Pages
2. Create Worker → name: `jurnalfinder-proxy`
3. Paste isi `worker.js`
4. Settings → Triggers → Custom domains → add `api.jurnal.kelasdata.my.id`
5. Secrets → add `GITHUB_TOKEN` (PAT dengan scope `contents:write`)

## Visitor Logs

- File: `visitor_logs.json` di repo
- Diakses via: Cloudflare Worker endpoint `/log-visit`
- Retention: 90 hari, max 5000 entry
- Lihat di admin panel → tab "Visitor Logs"
- Export: JSON download

## Catatan Keamanan

- `app.js` plain text masih ada di repo (fallback). Jika ingin remove, hapus setelah obfuscated tersedia
- `visitor_logs.json` berisi metadata: IP (redacted), country, city, timezone, URL, user agent
- Tidak ada data pribadi (nama, email, dll)
