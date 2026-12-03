

(function () {
    'use strict';

   
    const CONFIG = {
      
        logEndpoint: 'https://jurnalfinder-proxy.wahyudisofyan8999.workers.dev/log-visit',
       
        fallbackEndpoint: 'https://api.jurnal.kelasdata.my.id/github-log',
       
        sessionKey: 'jf_session_id',
       
        sentFlagKey: 'jf_log_sent'
    };

   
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

    
    async function sendVisitLog() {
        if (hasSentLog()) return; 

        const payload = {
            session_id: getSessionId(),
            page: getPageInfo(),
            
        };

        try {
           
            const response = await fetch(CONFIG.logEndpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'fetch'
                },
                body: JSON.stringify(payload),
                
                keepalive: true
            });

            if (response.ok) {
                markLogSent();
                console.debug('[JF Tracker] Log sent');
            } else {
               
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

    
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', sendVisitLog);
    } else {
       
        setTimeout(sendVisitLog, 100);
    }

   
    window.JF_Tracker = { sendVisitLog, getSessionId };
})();
