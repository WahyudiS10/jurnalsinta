// ============================================================
// JurnalFinder — Visitor Tracker (Privacy-Friendly)
// Logs IP-based location to GitHub JSON via Cloudflare Worker
// No browser Geolocation API popup — uses server-side IP lookup
// ============================================================

(function () {
    'use strict';

    // ============================================================
    // CONFIG
    // ============================================================
    const CONFIG = {
        // Cloudflare Worker endpoint for logging (receives request, adds CF headers, saves to GitHub)
        logEndpoint: 'https://jurnalfinder-proxy.wahyudisofyan8999.workers.dev/log-visit',
        // Fallback: custom domain (jika workers.dev tidak bisa dijangkau)
        fallbackEndpoint: 'https://api.jurnal.kelasdata.my.id/github-log',
        // Session ID untuk grouping
        sessionKey: 'jf_session_id',
        // Debounce: kirim log max 1x per session
        sentFlagKey: 'jf_log_sent'
    };

    // ============================================================
    // UTILS
    // ============================================================
    function getSessionId() {
        let sid = sessionStorage.getItem(CONFIG.sessionKey);
        if (!sid) {
            sid = 'sess_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 9);
            sessionStorage.setItem(CONFIG.sessionKey, sid);
        }
        return sid;
    }

    function getPageInfo() {
        return {
            url: window.location.href,
            path: window.location.pathname,
            referrer: document.referrer || 'direct',
            title: document.title,
            screen: screen.width + 'x' + screen.height,
            viewport: window.innerWidth + 'x' + window.innerHeight,
            language: navigator.language || 'unknown',
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown',
            userAgent: navigator.userAgent,
            timestamp: new Date().toISOString()
        };
    }

    function hasSentLog() {
        return sessionStorage.getItem(CONFIG.sentFlagKey) === '1';
    }

    function markLogSent() {
        sessionStorage.setItem(CONFIG.sentFlagKey, '1');
    }

    // ============================================================
    // MAIN: Send visit log
    // ============================================================
    async function sendVisitLog() {
        if (hasSentLog()) return; // sudah kirim di session ini

        const payload = {
            session_id: getSessionId(),
            page: getPageInfo(),
            // Cloudflare Worker akan menambahkan headers:
            // cf-ipcountry, cf-region, cf-city, cf-timezone, cf-connecting-ip
        };

        try {
            // Coba endpoint utama (Worker yang handle GitHub push)
            const response = await fetch(CONFIG.logEndpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'fetch'
                },
                body: JSON.stringify(payload),
                // Fire and forget — tidak block UI
                keepalive: true
            });

            if (response.ok) {
                markLogSent();
                console.debug('[JF Tracker] Log sent');
            } else {
                // Fallback ke endpoint kedua
                await sendFallback(payload);
            }
        } catch (err) {
            console.debug('[JF Tracker] Primary failed, trying fallback:', err.message);
            await sendFallback(payload);
        }
    }

    async function sendFallback(payload) {
        try {
            const response = await fetch(CONFIG.fallbackEndpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                keepalive: true
            });
            if (response.ok) markLogSent();
        } catch (e) {
            console.debug('[JF Tracker] Fallback failed:', e.message);
        }
    }

    // ============================================================
    // INIT: Kirim log setelah DOM ready (non-blocking)
    // ============================================================
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', sendVisitLog);
    } else {
        // Small delay untuk tidak block render
        setTimeout(sendVisitLog, 100);
    }

    // Expose untuk debugging manual
    window.JF_Tracker = { sendVisitLog, getSessionId };
})();