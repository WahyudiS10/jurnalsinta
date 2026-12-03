/**
 * Cloudflare Worker - CORS Proxy + Visitor Logger untuk JurnalFinder
 * Deploy ke: https://dash.cloudflare.com → Workers & Pages → Create Worker
 * Custom domain: api.jurnal.kelasdata.my.id
 * 
 * Routes:
 *   /cekjurnal/*  → proxy ke cekjurnal.id
 *   /doaj/*       → proxy ke doaj.org API
 *   /log-visit    → POST: log visitor (server-side IP geolocation via CF headers)
 *   /health       → health check
 */

// ============================================================
// CONFIG
// ============================================================
const CONFIG = {
  // GitHub repo untuk menyimpan log
  repoOwner: 'WahyudiS10',
  repoName: 'jurnalsinta',
  logFilePath: 'visitor_logs.json',
  maxLogEntries: 5000, // rotasi: simpan max 5000 entry
  logRetentionDays: 90 // hapus entry > 90 hari
};

// ============================================================
// MAIN
// ============================================================
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const search = url.search;

    // CORS headers
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400'
    };

    // Handle preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    // Route: /log-visit (POST) → simpan visitor log ke GitHub
    if (path === '/log-visit' && request.method === 'POST') {
      return handleLogVisit(request, env);
    }

    // Route: /github-log (fallback POST)
    if (path === '/github-log' && request.method === 'POST') {
      return handleLogVisit(request, env);
    }

    // Route: /cekjurnal/* → proxy ke cekjurnal.id
    if (path.startsWith('/cekjurnal/')) {
      const targetPath = path.replace('/cekjurnal', '');
      const targetUrl = `https://cekjurnal.id${targetPath}${search}`;

      try {
        const response = await fetch(targetUrl, {
          method: request.method,
          headers: {
            'User-Agent': 'JurnalFinder/1.0 (+https://jurnal.kelasdata.my.id)',
            'Accept': 'application/json'
          }
        });

        const data = await response.text();

        return new Response(data, {
          status: response.status,
          headers: {
            ...corsHeaders,
            'Content-Type': response.headers.get('Content-Type') || 'application/json',
            'Cache-Control': 'public, max-age=300'
          }
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: 'Upstream error', detail: err.message }), {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    }

    // Route: /doaj/* → proxy ke doaj.org (v4)
    if (path.startsWith('/doaj/')) {
      const targetPath = path.replace('/doaj', '');
      const targetUrl = `https://doaj.org/api${targetPath}${search}`;

      try {
        const response = await fetch(targetUrl, {
          method: request.method,
          headers: {
            'User-Agent': 'JurnalFinder/1.0 (+https://jurnal.kelasdata.my.id)',
            'Accept': 'application/json'
          }
        });

        const data = await response.text();

        return new Response(data, {
          status: response.status,
          headers: {
            ...corsHeaders,
            'Content-Type': response.headers.get('Content-Type') || 'application/json',
            'Cache-Control': 'public, max-age=3600'
          }
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: 'Upstream error', detail: err.message }), {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    }

    // Health check
    if (path === '/health') {
      return new Response(JSON.stringify({ 
        status: 'ok', 
        service: 'jurnalfinder-proxy',
        routes: ['/cekjurnal/*', '/doaj/*', '/log-visit', '/health']
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // 404
    return new Response(JSON.stringify({ error: 'Not found', path }), {
      status: 404,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
};

// ============================================================
// LOG VISITOR — simpan ke GitHub JSON
// ============================================================
async function handleLogVisit(request, env) {
  try {
    const payload = await request.json();

    // Ambil CF headers untuk geolocation (server-side, no browser popup)
    const cfCountry = request.headers.get('CF-IPCountry') || 'unknown';
    const cfCity = request.headers.get('CF-IPCity') || 'unknown';
    const cfRegion = request.headers.get('CF-IPRegion') || 'unknown';
    const cfTimezone = request.headers.get('CF-IPTimezone') || 'unknown';
    const cfConnectingIp = request.headers.get('CF-Connecting-IP') || 'unknown';

    const logEntry = {
      id: payload.session_id || 'unknown',
      ip: cfConnectingIp, // redacted jika perlu
      geo: {
        country: cfCountry,
        region: cfRegion,
        city: cfCity,
        timezone: cfTimezone
      },
      page: payload.page || {},
      timestamp: payload.page?.timestamp || new Date().toISOString(),
      user_agent: payload.page?.userAgent || 'unknown'
    };

    // Load existing log dari GitHub
    const existing = await fetchLogFromGitHub(env);
    
    // Tambah entry baru ke depan
    const logs = [logEntry, ...(existing.logs || [])];
    
    // Truncate jika melebihi max
    const truncated = logs.slice(0, CONFIG.maxLogEntries);
    
    // Hapus entry lama (> 90 hari)
    const cutoff = Date.now() - (CONFIG.logRetentionDays * 24 * 60 * 60 * 1000);
    const filtered = truncated.filter(l => new Date(l.timestamp).getTime() >= cutoff);

    // Push ke GitHub
    await pushLogToGitHub(env, {
      meta: {
        last_updated: new Date().toISOString(),
        total_entries: filtered.length,
        retention_days: CONFIG.logRetentionDays
      },
      logs: filtered
    });

    return new Response(JSON.stringify({ status: 'ok', logged: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    console.error('Log visit error:', err);
    return new Response(JSON.stringify({ status: 'error', message: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

async function fetchLogFromGitHub(env) {
  try {
    const token = env.GITHUB_TOKEN;
    const url = `https://api.github.com/repos/${CONFIG.repoOwner}/${CONFIG.repoName}/contents/${CONFIG.logFilePath}`;
    
    const r = await fetch(url, {
      headers: { 
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/vnd.github.v3+json'
      }
    });

    if (r.ok) {
      const d = await r.json();
      if (d.content) {
        const decoded = atob(d.content);
        return JSON.parse(decoded);
      }
    }
  } catch (e) {}
  
  // Return empty structure
  return { logs: [] };
}

async function pushLogToGitHub(env, content) {
  const token = env.GITHUB_TOKEN;
  const apiUrl = `https://api.github.com/repos/${CONFIG.repoOwner}/${CONFIG.repoName}/contents/${CONFIG.logFilePath}`;
  
  // Get SHA if file exists
  let sha = null;
  try {
    const getR = await fetch(apiUrl, {
      headers: { 
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/vnd.github.v3+json'
      }
    });
    if (getR.ok) {
      const getD = await getR.json();
      sha = getD.sha;
    }
  } catch (e) {}

  const body = {
    message: `chore: update visitor logs (${content.logs.length} entries)`,
    content: btoa(JSON.stringify(content, null, 2)),
    branch: 'main'
  };
  if (sha) body.sha = sha;

  const r = await fetch(apiUrl, {
    method: 'PUT',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error('GitHub push failed: ' + (err.message || 'unknown'));
  }
}