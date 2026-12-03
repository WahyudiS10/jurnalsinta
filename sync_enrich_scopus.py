#!/usr/bin/env python3
"""
Enrich jurnal_scopus.json with data from:
1. SCImagoJournalRankIndicators (all.parquet/csv) -> SJR, h-index, citations, quartile
2. dhimmel/scopus TSVs -> open_access, active status, publisher, ASJC
3. Scopus xlsx (ext_list_Oct_2026) -> Open Access Status, languages, ASJC codes

Outputs: jurnal_scopus.json with enriched fields:
- sja_quartile (Q1-Q4 from SCImago latest year)
- sja_sjr (SJR score)
- sja_h_index (h-index from SCImago)
- sja_citations (citations from SCImago)
- sja_asjc_codes (ASJC codes from Scopus xlsx)
- sja_languages (ISO language codes)
- sja_open_access (Open Access Status from xlsx)
- sja_active (Active/Inactive)
- sja_publisher (Publisher from xlsx)
"""

import json
import pandas as pd
import requests
from io import BytesIO
import gzip
from pathlib import Path
import sys

# Configuration
REPO_DIR = Path(__file__).parent
SCOPUS_FILE = REPO_DIR / "jurnal_scopus.json"
SINTA_FILE = REPO_DIR / "jurnal.json"

# Data source URLs
SCIMAGO_URL = "https://raw.githubusercontent.com/Michael-E-Rose/SCImagoJournalRankIndicators/master/all.parquet"
SCOPUS_TITLES_URL = "https://raw.githubusercontent.com/dhimmel/scopus/main/data/titles.tsv"
SCOPUS_ATTRS_URL = "https://raw.githubusercontent.com/dhimmel/scopus/main/data/title-attributes.tsv"
SCOPUS_METRICS_URL = "https://raw.githubusercontent.com/dhimmel/scopus/main/data/metrics.tsv.gz"
SCOPUS_ISSN_URL = "https://raw.githubusercontent.com/dhimmel/scopus/main/data/issn.tsv"
XLSX_URL = "https://downloads.ctfassets.net/o78em1y1w4i4/7xtaTxNiNcWRTeZkV86eNy/a88a2798510dc7f7888e80dc03ec0779/ext_list_Oct_2026.xlsx"


def download_with_progress(url, desc):
    """Download with progress indicator."""
    print(f"  Downloading {desc}...")
    resp = requests.get(url, stream=True, timeout=120)
    resp.raise_for_status()
    total = int(resp.headers.get('content-length', 0))
    if total > 0:
        print(f"    Size: {total/1e6:.1f} MB")
    return resp.content


def load_scimago():
    """Load SCImago data - get latest year per journal (by ISSN)."""
    print("Loading SCImago data...")
    content = download_with_progress(SCIMAGO_URL, "SCImago parquet")
    df = pd.read_parquet(BytesIO(content))
    print(f"  Rows: {len(df):,}")
    
    # Get latest year per ISSN (multiple rows per journal per year)
    # ISSN column is 'Issn' (string with ; separator)
    df['Issn'] = df['Issn'].astype(str)
    
    # Explode ISSNs (semicolon separated)
    df['issn_single'] = df['Issn'].str.split(';')
    df = df.explode('issn_single')
    df['issn_single'] = df['issn_single'].str.strip()
    df = df[df['issn_single'] != '']
    df = df[df['issn_single'] != 'nan']
    
    # Keep latest year per ISSN
    df = df.sort_values('year', ascending=False).drop_duplicates(subset='issn_single', keep='first')
    
    # Build lookup dict by ISSN
    scimago_lookup = {}
    for _, row in df.iterrows():
        issn = row['issn_single']
        if issn not in scimago_lookup:
            scimago_lookup[issn] = {
                'quartile': row.get('SJR_quartile') or row.get('quartile'),
                'sjr': row.get('SJR'),
                'h_index': row.get('h_index'),
                'avg_citations': row.get('avg_citations'),
                'year': row.get('year'),
                'sourceid': row.get('Sourceid')
            }
    
    print(f"  Unique ISSNs: {len(scimago_lookup):,}")
    return scimago_lookup


def load_dhimmel_titles():
    """Load dhimmel scopus titles + attributes + metrics."""
    print("Loading dhimmel/scopus titles.tsv...")
    titles = pd.read_csv(SCOPUS_TITLES_URL, sep='\t', dtype=str)
    print(f"  Titles: {len(titles):,}")
    
    print("Loading dhimmel/scopus title-attributes.tsv...")
    attrs = pd.read_csv(SCOPUS_ATTRS_URL, sep='\t', dtype=str)
    print(f"  Attributes: {len(attrs):,}")
    
    # Merge titles + attributes
    merged = titles.merge(attrs, on='scopus_id', how='left')
    
    # Load metrics (latest year per scopus_id)
    print("Loading dhimmel/scopus metrics.tsv.gz...")
    metrics_content = download_with_progress(SCOPUS_METRICS_URL, "metrics.tsv.gz")
    metrics = pd.read_csv(BytesIO(metrics_content), sep='\t', compression='gzip', dtype=str)
    print(f"  Metrics rows: {len(metrics):,}")
    
    # Get latest year per scopus_id for CiteScore, SJR, SNIP
    metrics['year'] = pd.to_numeric(metrics['year'], errors='coerce')
    latest_metrics = metrics.sort_values('year', ascending=False).drop_duplicates(subset=['scopus_id', 'metric'], keep='first')
    metric_pivot = latest_metrics.pivot_table(index='scopus_id', columns='metric', values='value', aggfunc='first').reset_index()
    metric_pivot.columns.name = None
    
    # Merge metrics
    merged = merged.merge(metric_pivot, on='scopus_id', how='left')
    
    # Load ISSN mapping
    print("Loading dhimmel/scopus issn.tsv...")
    issn = pd.read_csv(SCOPUS_ISSN_URL, sep='\t', dtype=str)
    print(f"  ISSN mappings: {len(issn):,}")
    
    # Explode ISSNs (semicolon separated in issn_l)
    issn['issn_l'] = issn['issn_l'].astype(str)
    issn_exploded = issn.assign(issn_single=issn['issn_l'].str.split(';')).explode('issn_single')
    issn_exploded['issn_single'] = issn_exploded['issn_single'].str.strip()
    issn_exploded = issn_exploded[issn_exploded['issn_single'] != '']
    issn_exploded = issn_exploded[issn_exploded['issn_single'] != 'nan']
    
    # Build lookup by ISSN
    issn_lookup = {}
    for _, row in issn_exploded.iterrows():
        issn_val = row['issn_single']
        if issn_val not in issn_lookup:
            issn_lookup[issn_val] = row['scopus_id']
    
    print(f"  Unique ISSNs in issn.tsv: {len(issn_lookup):,}")
    
    # Build final lookup by ISSN
    scopus_lookup = {}
    for _, row in merged.iterrows():
        scopus_id = row['scopus_id']
        # Get ISSNs from issn_lookup
        issns = [k for k, v in issn_lookup.items() if v == scopus_id]
        for issn_val in issns:
            if issn_val not in scopus_lookup:
                scopus_lookup[issn_val] = {
                    'scopus_id': scopus_id,
                    'title': row['title_name'],
                    'active': row.get('active'),
                    'open_access': row.get('open_access'),
                    'publisher': row.get('main_publisher'),
                    'source_type': row.get('source_type'),
                    'citescore': row.get('CiteScore'),
                    'sjr_dhimmel': row.get('SJR'),
                    'snip': row.get('SNIP'),
                }
    
    print(f"  Scopus lookup by ISSN: {len(scopus_lookup):,}")
    return scopus_lookup


def load_xlsx():
    """Load Scopus xlsx - Active journals with OA status, languages, ASJC."""
    print("Loading Scopus xlsx (ext_list_Oct_2026)...")
    content = download_with_progress(XLSX_URL, "Scopus xlsx")
    
    df = pd.read_excel(BytesIO(content), sheet_name='Scopus Sources Oct. 2026', engine='openpyxl')
    print(f"  Rows: {len(df):,}")
    
    # Filter Active only
    df_active = df[df['Active or Inactive'] == 'Active'].copy()
    print(f"  Active journals: {len(df_active):,}")
    
    # Build lookup by ISSN and EISSN
    xlsx_lookup = {}
    for _, row in df_active.iterrows():
        issn = str(row.get('ISSN', '')).strip()
        eissn = str(row.get('EISSN', '')).strip()
        src_id = row.get('Sourcerecord ID')
        
        entry = {
            'sourcerecord_id': src_id,
            'title': row.get('Source Title'),
            'publisher': row.get('Publisher'),
            'oa_status': row.get('Open Access Status'),
            'languages': row.get('Article Language in Source (Three-Letter ISO Language Codes)'),
            'asjc_codes': row.get('All Science Journal Classification Codes (ASJC)'),
            'source_type': row.get('Source Type'),
            'coverage': row.get('Coverage'),
            'active': 'Active',
        }
        
        if issn and issn != 'nan' and issn != '':
            if issn not in xlsx_lookup:
                xlsx_lookup[issn] = entry
        if eissn and eissn != 'nan' and eissn != '':
            if eissn not in xlsx_lookup:
                xlsx_lookup[eissn] = entry
    
    print(f"  XLSX lookup by ISSN/EISSN: {len(xlsx_lookup):,}")
    return xlsx_lookup


def load_current_scopus():
    """Load existing jurnal_scopus.json."""
    print("Loading current jurnal_scopus.json...")
    with open(SCOPUS_FILE, 'r') as f:
        data = json.load(f)
    journals = data.get('journals', [])
    print(f"  Current journals: {len(journals):,}")
    return data, journals


def normalize_issn(issn):
    """Normalize ISSN to XXXX-XXXX format."""
    if not issn or issn == 'nan':
        return None
    issn = str(issn).strip().replace(' ', '').replace('-', '')
    if len(issn) == 8:
        return issn[:4] + '-' + issn[4:]
    return issn


def enrich_journals(journals, scimago, dhimmel, xlsx):
    """Enrich each journal with data from 3 sources."""
    enriched = []
    match_stats = {'scimago': 0, 'dhimmel': 0, 'xlsx': 0, 'any': 0}
    
    for j in journals:
        enriched_j = j.copy()
        
        # Try matching by EISSN first, then PISSN
        eissn = normalize_issn(j.get('e_issn'))
        pissn = normalize_issn(j.get('p_issn'))
        
        matched = False
        
        # SCImago match
        scimago_data = None
        for issn in [eissn, pissn]:
            if issn and issn in scimago:
                scimago_data = scimago[issn]
                match_stats['scimago'] += 1
                matched = True
                break
        
        if scimago_data:
            enriched_j['sja_quartile'] = scimago_data.get('quartile')
            enriched_j['sja_sjr'] = scimago_data.get('sjr')
            enriched_j['sja_h_index'] = scimago_data.get('h_index')
            enriched_j['sja_citations'] = scimago_data.get('avg_citations')
            enriched_j['sja_year'] = scimago_data.get('year')
        
        # dhimmel/scopus match
        dhimmel_data = None
        for issn in [eissn, pissn]:
            if issn and issn in dhimmel:
                dhimmel_data = dhimmel[issn]
                match_stats['dhimmel'] += 1
                matched = True
                break
        
        if dhimmel_data:
            enriched_j['sja_scopus_id'] = dhimmel_data.get('scopus_id')
            enriched_j['sja_active'] = dhimmel_data.get('active')
            enriched_j['sja_open_access_dhimmel'] = dhimmel_data.get('open_access')
            enriched_j['sja_publisher_dhimmel'] = dhimmel_data.get('publisher')
            enriched_j['sja_source_type'] = dhimmel_data.get('source_type')
            enriched_j['sja_citescore'] = dhimmel_data.get('citescore')
            enriched_j['sja_sjr_dhimmel'] = dhimmel_data.get('sjr_dhimmel')
            enriched_j['sja_snip'] = dhimmel_data.get('snip')
        
        # xlsx match
        xlsx_data = None
        for issn in [eissn, pissn]:
            if issn and issn in xlsx:
                xlsx_data = xlsx[issn]
                match_stats['xlsx'] += 1
                matched = True
                break
        
        if xlsx_data:
            enriched_j['sja_sourcerecord_id'] = xlsx_data.get('sourcerecord_id')
            enriched_j['sja_publisher'] = xlsx_data.get('publisher')
            enriched_j['sja_oa_status'] = xlsx_data.get('oa_status')
            enriched_j['sja_languages'] = xlsx_data.get('languages')
            enriched_j['sja_asjc_codes'] = xlsx_data.get('asjc_codes')
            enriched_j['sja_source_type_xlsx'] = xlsx_data.get('source_type')
            enriched_j['sja_coverage'] = xlsx_data.get('coverage')
            enriched_j['sja_active_xlsx'] = xlsx_data.get('active')
        
        if matched:
            match_stats['any'] += 1
        
        # Also ensure scopus field is properly set (from scimago quartile if available)
        if scimago_data and scimago_data.get('quartile'):
            enriched_j['scopus'] = scimago_data['quartile']
        
        enriched.append(enriched_j)
    
    print(f"\nMatch Statistics:")
    print(f"  SCImago matched: {match_stats['scimago']:,}")
    print(f"  dhimmel matched: {match_stats['dhimmel']:,}")
    print(f"  XLSX matched:    {match_stats['xlsx']:,}")
    print(f"  Any match:       {match_stats['any']:,} / {len(journals):,}")
    
    return enriched


def main():
    print("=" * 60)
    print("ENRICHING JURNAL_SCOPUS.JSON WITH 3 EXTERNAL SOURCES")
    print("=" * 60)
    
    # Load all sources
    scimago = load_scimago()
    dhimmel = load_dhimmel_titles()
    xlsx = load_xlsx()
    
    # Load current data
    scopus_data, journals = load_current_scopus()
    
    # Enrich
    print("\nEnriching journals...")
    enriched = enrich_journals(journals, scimago, dhimmel, xlsx)
    
    # Sort by quartile (Q1 first)
    quartile_order = {'Q1': 1, 'Q2': 2, 'Q3': 3, 'Q4': 4}
    enriched.sort(key=lambda j: (
        quartile_order.get(j.get('sja_quartile') or j.get('scopus') or 'Q?', 9),
        j.get('nama', '')
    ))
    
    # Build output
    output = {
        'meta': {
            'last_sync': pd.Timestamp.now().isoformat(),
            'total': len(enriched),
            'source': 'CekJurnal + SCImago + dhimmel/scopus + Scopus Oct 2026',
            'enrichment': {
                'scimago_issns': len(scimago),
                'dhimmel_issns': len(dhimmel),
                'xlsx_issns': len(xlsx)
            }
        },
        'journals': enriched
    }
    
    # Write
    print(f"\nWriting {len(enriched):,} journals to {SCOPUS_FILE}...")
    with open(SCOPUS_FILE, 'w') as f:
        json.dump(output, f, ensure_ascii=False, indent=2)
    
    print("Done!")
    print(f"\nUpdated jurnal_scopus.json with enriched fields:")
    print("  - sja_quartile (SCImago Q1-Q4)")
    print("  - sja_sjr, sja_h_index, sja_citations")
    print("  - sja_open_access (OA status from Scopus)")
    print("  - sja_languages (ISO language codes)")
    print("  - sja_asjc_codes (subject classification)")
    print("  - sja_publisher, sja_active, sja_coverage")
    print("  - sja_citescore, sja_snip (from dhimmel metrics)")


if __name__ == '__main__':
    main()