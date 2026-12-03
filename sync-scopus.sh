#!/usr/bin/env bash
# ============================================================
# sync-scopus.sh
# Menimpa file jurnal_scopus.json dari API cekjurnal.id
# Jalankan sebelum push ke GitHub Pages
#
# Contoh pemakaian:
#   ./sync-scopus.sh                 # refresh jurnal_scopus.json
#   ./sync-scopus.sh --all           # refresh semua JSON data
#   ./sync-scopus.sh --commit        # auto git commit setelah sync
# ============================================================

set -euo pipefail

# Deteksi direktori skrip
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SINTA_FILE="$SCRIPT_DIR/jurnal.json"
SCOPUS_FILE="$SCRIPT_DIR/jurnal_scopus.json"

# API source
API_BASE="https://cekjurnal.id/api/jurnal.php"
PER_PAGE=100

do_sinta=0
do_scopus=0
do_commit=0

while [ $# -gt 0 ]; do
  case "$1" in
    --all)    do_sinta=1; do_scopus=1; shift ;;
    --commit) do_commit=1; shift ;;
    -h|--help)
      echo "Usage: ./sync-scopus.sh [--all] [--commit]"
      echo "  --all     refresh SINTA + Scopus JSON"
      echo "  --commit  git commit after sync"
      exit 0
      ;;
    *) echo "Unknown option: $1"; exit 1 ;;
  esac
done

[ "$do_sinta" -eq 1 ] || [ "$do_scopus" -eq 1 ] || do_scopus=1

# ============================================================
# fetch all pages
# ============================================================
fetch_all() {
  local url="$1"
  local out="$2"
  local page=1
  local total=0
  : > "$out"  # truncate

  while :; do
    local resp
    resp=$(curl -sf "$url&action=list&page=$page&per_page=$PER_PAGE")
    total=$(echo "$resp" | node -e 'let d="";process.stdin.on("data",c=>d+=c);process.stdin.on("end",()=>{const j=JSON.parse(d);console.log(j.total||0)})')
    echo "$resp" | node -e '
      let d="";
      process.stdin.on("data",c=>d+=c);
      process.stdin.on("end",()=>{
        const j = JSON.parse(d);
        (j.data||[]).forEach(r => {
          const o = {
            id: r.id,
            nama: r.nama,
            slug: String(r.nama||"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,""),
            penerbit: r.penerbit || null,
            sinta: r.sinta || null,
            sinta_id: r.sinta_id || null,
            e_issn: r.e_issn || null,
            p_issn: r.p_issn || null,
            apc: r.apc !== undefined && r.apc !== null ? String(r.apc) : "n/a",
            apc_idr: r.apc_idr !== undefined && r.apc_idr !== null ? r.apc_idr : null,
            bahasa: (b) => b ? String(b).split(";").map(x=>x.trim()).filter(Boolean).map(x=>x==="id"?"Indonesia":x==="en"?"English":x).join(", ") : null,
            frekuensi: null,
            frekuensi_bulan: r.frekuensi && r.frekuensi !== "n/a" ? String(r.frekuensi).split(";").map(x=>x.trim()).filter(Boolean) : [],
            scope: r.scope ? r.scope.split(";").map(x=>x.trim()).filter(Boolean) : [],
            scope_en: r.scope_en ? r.scope_en.split(";").map(x=>x.trim()).filter(Boolean) : [],
            link: r.link || null,
            fast_track: r.fast_track ? 1 : 0,
            catatan: r.catatan || null,
            scopus_rank: r.scopus_rank || null,
            h5_index: r.h5_index || 0,
            citations: r.citations || 0,
            citations_5yr: r.citations_5yr || 0,
            updated_at: r.updated_at ? String(r.updated_at).slice(0,10) : null,
            akreditasi_mulai: r.akreditasi_mulai ? String(r.akreditasi_mulai) : null,
            akreditasi_sampai: r.akreditasi_sampai ? String(r.akreditasi_sampai) : null,
          };
          o.bahasa = o.bahasa(r.bahasa);
          if (o.frekuensi) {
            const f = String(r.frekuensi).trim();
            o.frekuensi = f.toLowerCase() === "continuous" ? "Continuous Publication" : f.split(";").filter(x=>x.trim()).length + "x setahun";
          }
          process.stdout.write(JSON.stringify(o)+"\n");
        });
      })' >> "$out"

    local fetched
    fetched=$(grep -c . "$out" || echo 0)
    if [ "$fetched" -ge "$total" ] || [ "$total" -eq 0 ]; then
      break
    fi
    page=$((page + 1))
  done
}

# ============================================================
# Build SINTA JSON
# ============================================================
build_sinta() {
  echo "Refreshing $SINTA_FILE ..."
  local raw="/tmp/sync_sinta_raw.jsonl"
  fetch_all "$API_BASE?apc=gratis" "$raw"

  node -e '
    const fs = require("fs");
    const raw = fs.readFileSync(process.argv[1], "utf8");
    const rows = raw.split("\n").filter(Boolean).map(l => JSON.parse(l));
    rows.sort((a,b) => ((a.sinta||99)-(b.sinta||99)) || a.nama.localeCompare(b.nama));
    const out = {
      meta: {
        nama_site: "Jurnal SINTA Free APC",
        sumber_data: "cekjurnal.id/jurnal-gratis",
        total_jurnal: rows.length,
        apc: "Rp 0 (Gratis)",
        diperbarui: new Date().toISOString().slice(0, 10)
      },
      journals: rows
    };
    fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 2));
    console.log("  -> " + rows.length + " jurnal SINTA Free APC");
  ' "$raw" "$SINTA_FILE"
}

# ============================================================
# Build Scopus JSON
# ============================================================
build_scopus() {
  echo "Refreshing $SCOPUS_FILE ..."
  local raw="/tmp/sync_scopus_raw.jsonl"
  fetch_all "$API_BASE?include_scopus=1&scopus_lengkap=1" "$raw"

  node -e '
    const fs = require("fs");
    const raw = fs.readFileSync(process.argv[1], "utf8");
    const rows = raw.split("\n").filter(Boolean).map(l => JSON.parse(l));
    const rankOrder = {Q1:1, Q2:2, Q3:3, Q4:4};
    rows.sort((a,b) => ((rankOrder[a.scopus_rank]||99)-(rankOrder[b.scopus_rank]||99)) || a.nama.localeCompare(b.nama));
    const out = {
      meta: {
        nama_site: "Jurnal Scopus",
        sumber_data: "cekjurnal.id/jurnal",
        total_jurnal: rows.length,
        diperbarui: new Date().toISOString().slice(0, 10)
      },
      journals: rows
    };
    fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 2));
    console.log("  -> " + rows.length + " jurnal Scopus (" + rows.filter(r => r.apc === "0" || r.apc_idr === 0).length + " free APC)");
  ' "$raw" "$SCOPUS_FILE"
}

# ============================================================
# Main
# ============================================================
if [ "$do_sinta" -eq 1 ]; then
  build_sinta
fi
if [ "$do_scopus" -eq 1 ]; then
  build_scopus
fi

if [ "$do_commit" -eq 1 ]; then
  echo "Committing changes..."
  git add "$SINTA_FILE" "$SCOPUS_FILE"
  git commit -m "sync: refresh jurnal data from cekjurnal.id ($(date +%F))"
  echo "Done. Run 'git push origin main' to publish."
fi
