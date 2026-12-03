/**
 * Cloudflare Worker - CORS Proxy untuk cekjurnal.id & DOAJ
 * Deploy ke: https://dash.cloudflare.com → Workers & Pages → Create Worker
 * Custom domain bisa di-set: api.jurnal.kelasdata.my.id
 */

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
            'Cache-Control': 'public, max-age=300' // cache 5 menit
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
            'Cache-Control': 'public, max-age=3600' // cache 1 jam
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
      return new Response(JSON.stringify({ status: 'ok', service: 'jurnalfinder-proxy' }), {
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