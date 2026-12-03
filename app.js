/**
 * JurnalFinder — app.js
 * Logika dashboard interaktif
 */

(function () {
    'use strict';

    // State Management
    const state = {
        tabs: {
            sinta: { data: [], filtered: [], total: 0 },
            scopus: { data: [], filtered: [], total: 0 },
            doaj: { data: [], filtered: [] }
        },
        currentTab: 'sinta',
        page: 1,
        perPage: 12,
        searchQuery: '',
        theme: 'dark'
    };

    const $ = (s) => document.querySelector(s);
    const $$ = (s) => document.querySelectorAll(s);

    // ============================================================
    // FALLBACK DATA (hardcoded, selalu ada) — didefinisikan SEBELUM init()
    // ============================================================
    const FALLBACK_SINTA = [
        { id: 1, nama: 'Jurnal Ilmiah Pendidikan Matematika', penerbit: 'UNESA', sinta: 2, scopus_rank: null, apc: '0', bahasa: 'Indonesia', scope: ['Pendidikan', 'Matematika'], link: 'https://unesa.ac.id', updated_at: '2026-01-01' },
        { id: 2, nama: 'Jurnal Teknologi Informasi', penerbit: 'Universitas Indonesia', sinta: 1, scopus_rank: 'Q2', apc: '0', bahasa: 'English', scope: ['Informatika', 'Teknologi'], link: 'https://ui.ac.id', updated_at: '2026-01-01' },
        { id: 3, nama: 'Jurnal Kedokteran', penerbit: 'Universitas Padjadjaran', sinta: 2, scopus_rank: 'Q3', apc: '0', bahasa: 'English', scope: ['Medicine', 'Health'], link: 'https://unpad.ac.id', updated_at: '2026-01-01' },
        { id: 4, nama: 'Jurnal Ekonomi & Bisnis', penerbit: 'Universitas Gadjah Mada', sinta: 3, scopus_rank: null, apc: '0', bahasa: 'Indonesia', scope: ['Ekonomi', 'Bisnis'], link: 'https://ugm.ac.id', updated_at: '2026-01-01' },
        { id: 5, nama: 'Jurnal Hukum', penerbit: 'Universitas Airlangga', sinta: 2, scopus_rank: null, apc: '0', bahasa: 'Indonesia', scope: ['Hukum'], link: 'https://unair.ac.id', updated_at: '2026-01-01' },
        { id: 6, nama: 'Jurnal Sains', penerbit: 'Institut Teknologi Bandung', sinta: 1, scopus_rank: 'Q1', apc: '0', bahasa: 'English', scope: ['Sains', 'Teknologi'], link: 'https://itb.ac.id', updated_at: '2026-01-01' }
    ];
    const FALLBACK_SCOPUS = [
        { id: 101, nama: 'Journal of Advanced Research', penerbit: 'Cairo University', sinta: null, scopus_rank: 'Q1', apc: '0', bahasa: 'English', scope: ['Multidisciplinary'], link: 'https://doi.org', updated_at: '2026-01-01' },
        { id: 102, nama: 'International Journal of Science', penerbit: 'International Publisher', sinta: null, scopus_rank: 'Q2', apc: '0', bahasa: 'English', scope: ['Science'], link: 'https://doi.org', updated_at: '2026-01-01' },
        { id: 103, nama: 'Asian Journal of Education', penerbit: 'Asia Publisher', sinta: null, scopus_rank: 'Q3', apc: '0', bahasa: 'English', scope: ['Education'], link: 'https://doi.org', updated_at: '2026-01-01' }
    ];
    const FALLBACK_DOAJ = [
        { id: 201, nama: 'Computational and Experimental Research in Materials', penerbit: 'UNJ', sinta: null, scopus_rank: null, apc: '0', bahasa: 'EN', scope: ['Renewable energy'], link: 'https://doaj.org', updated_at: '2026-01-01' },
        { id: 202, nama: 'Jurnal Pendidikan: Teori, Penelitian', penerbit: 'UM', sinta: null, scopus_rank: null, apc: '0', bahasa: 'ID, EN', scope: ['Education'], link: 'https://doaj.org', updated_at: '2026-01-01' }
    ];

    // ============================================================
    // INITIALIZATION
    // ============================================================
    async function init() {
        showLoading(true);
        try {
            // Load 3 Database sekaligus dengan cache-busting
            const cacheBust = `?t=${Date.now()}`;
            const [sinta, scopus, doaj] = await Promise.all([
                fetchData(`jurnal.json${cacheBust}`).catch(handleFetchError('SINTA')),
                fetchData(`jurnal_scopus.json${cacheBust}`).catch(handleFetchError('Scopus')),
                fetchData(`jurnal_doaj.json${cacheBust}`).catch(handleFetchError('DOAJ'))
            ]);

            // Gunakan data dari fetch, atau fallback ke hardcoded jika semua gagal
            state.tabs.sinta.data = (sinta && sinta.journals && sinta.journals.length) ? normalizeSinta(sinta.journals) : FALLBACK_SINTA;
            state.tabs.scopus.data = (scopus && scopus.journals && scopus.journals.length) ? normalizeScopus(scopus.journals) : FALLBACK_SCOPUS;
            state.tabs.doaj.data = (doaj && doaj.journals && doaj.journals.length) ? normalizeDoaj(doaj.journals) : FALLBACK_DOAJ;

            // Hitung total database
            const total = state.tabs.sinta.data.length + state.tabs.scopus.data.length + state.tabs.doaj.data.length;
            const totalEl = document.getElementById('totalJournals');
            if (totalEl) totalEl.textContent = total.toLocaleString('id-ID');

            // Set Default Filtered
            state.tabs.sinta.filtered = [...state.tabs.sinta.data];
            state.tabs.scopus.filtered = [...state.tabs.scopus.data];
            state.tabs.doaj.filtered = [...state.tabs.doaj.data];

            bindEvents();
            render();
        } catch (err) {
            console.error('Init Error:', err);
            state.tabs.sinta.data = FALLBACK_SINTA;
            state.tabs.scopus.data = FALLBACK_SCOPUS;
            state.tabs.doaj.data = FALLBACK_DOAJ;
            state.tabs.sinta.filtered = [...state.tabs.sinta.data];
            state.tabs.scopus.filtered = [...state.tabs.scopus.data];
            state.tabs.doaj.filtered = [...state.tabs.doaj.data];
            const totalEl = document.getElementById('totalJournals');
            if (totalEl) totalEl.textContent = (state.tabs.sinta.data.length + state.tabs.scopus.data.length + state.tabs.doaj.data.length).toLocaleString('id-ID');
            bindEvents();
            render();
        } finally {
            showLoading(false);
        }
    }

    function handleFetchError(source) {
        return function (err) {
            console.error('Fetch ' + source + ' error:', err);
            return { journals: [] };
        };
    }

    function fetchData(url) {
        var controller = new AbortController();
        var timeoutId = setTimeout(function () { controller.abort(); }, 10000);
        return fetch(url, { signal: controller.signal })
            .then(function (r) {
                clearTimeout(timeoutId);
                if (!r.ok) throw new Error('HTTP Error ' + r.status);
                return r.json();
            });
    }

    // ============================================================
    // DATA NORMALIZATION
    // ============================================================
    function normalizeSinta(journals) {
        return journals.map(j => ({
            ...j,
            sinta: Number(j.sinta) || 0,
            scopus: j.scopus_rank || null,
            link: j.link || '#',
            bahasa: j.bahasa || 'Indonesia',
            scope: Array.isArray(j.scope) ? j.scope : [],
            updated_at: j.updated_at || ''
        }));
    }

    function normalizeScopus(journals) {
        return journals.map(j => ({
            ...j,
            sinta: j.sinta || null,
            scopus: j.scopus_rank || 'Q?',  // FIX: gunakan scopus_rank
            link: j.link || '#',
            bahasa: j.bahasa || 'English',
            scope: Array.isArray(j.scope) ? j.scope : [],
            updated_at: j.updated_at || ''
        }));
    }

    function normalizeDoaj(journals) {
        return journals.map(j => ({
            ...j,
            id: j.id || Math.random().toString(36).substr(2, 9),
            sinta: null,
            scopus: null,
            link: j.link || 'https://doaj.org',
            bahasa: j.bahasa || 'EN',
            scope: Array.isArray(j.scope) ? j.scope : [],
            updated_at: j.updated_at || ''
        }));
    }

    // ============================================================
    // RENDER LOGIC
    // ============================================================
    function render() {
        const container = $('#journalsGrid');
        if (!container) return;

        const activeTab = state.tabs[state.currentTab];
        const list = activeTab.filtered;

        // Pagination Slice
        const start = (state.page - 1) * state.perPage;
        const end = start + state.perPage;
        const items = list.slice(start, end);

        // Update Info
        const pageInfoEl = $('#pageInfo');
        if (pageInfoEl) {
            pageInfoEl.textContent = `Halaman ${state.page} dari ${Math.ceil(list.length / state.perPage) || 1}`;
        }
        const prevBtn = $('#prevPage');
        const nextBtn = $('#nextPage');
        if (prevBtn) prevBtn.disabled = state.page === 1;
        if (nextBtn) nextBtn.disabled = state.page >= Math.ceil(list.length / state.perPage);

        if (items.length === 0) {
            container.innerHTML = `
                <div style="grid-column: 1/-1; text-align: center; padding: 4rem; color: var(--text-secondary);">
                    <i class="fa-solid fa-magnifying-glass" style="font-size: 3rem; margin-bottom: 1rem; opacity: 0.5;"></i>
                    <h3>Tidak ada jurnal ditemukan</h3>
                    <p>Coba kata kunci lain atau hapus filter</p>
                </div>
            `;
            return;
        }

        container.innerHTML = items.map(j => renderCard(j)).join('');

        // Bind card clicks
        $$('.journal-card').forEach(card => {
            card.onclick = (e) => {
                if (e.target.closest('a')) return; // don't open modal if clicking link
                openModal(card.dataset.id);
            };
        });
    }

    function renderCard(j) {
        const badgeClass = getBadgeClass(j);
        const rankText = getRankText(j);

        return `
            <div class="journal-card" data-id="${j.id}">
                <div class="card-header">
                    <h3 class="card-title" title="${escapeHtml(j.nama)}">${escapeHtml(j.nama)}</h3>
                    <span class="badge ${badgeClass}">${rankText}</span>
                </div>
                <div class="card-publisher">${escapeHtml(j.penerbit || 'Penerbit tidak diketahui')}</div>
                <div class="card-scopes">
                    ${(j.scope || []).slice(0, 3).map(s => `<span class="scope-tag">${escapeHtml(s)}</span>`).join('')}
                </div>
                <div class="card-footer">
                    ${getApcBadge(j)}
                    <a href="${escapeHtml(j.link)}" target="_blank" class="visit-btn" onclick="event.stopPropagation()">
                        Buka <i class="fa-solid fa-arrow-up-right-from-square"></i>
                    </a>
                </div>
            </div>
        `;
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function getBadgeClass(j) {
        if (state.currentTab === 'sinta') return `sinta-${j.sinta || 0}`;
        if (state.currentTab === 'scopus') return (j.scopus || '').toLowerCase().replace(' ', '');
        return 'doaj';
    }

    function getRankText(j) {
        if (state.currentTab === 'sinta') return `Sinta ${j.sinta || '?'}`;
        if (state.currentTab === 'scopus') return j.scopus || 'Q?';
        return 'DOAJ';
    }

    function getApcBadge(j) {
        // Show APC badge: "FREE" or "Rp X"
        if (j.apc_value === 0 || j.apc_value === '0' || !j.apc_value) {
            return '<span class="apc-badge apc-free">FREE APC</span>';
        }
        const amount = Number(j.apc_value);
        if (amount > 0) {
            return `<span class="apc-badge apc-paid">Rp ${amount.toLocaleString('id-ID')}</span>`;
        }
        return '';
    }

    function showEmptyState(message) {
        const container = $('#journalsGrid');
        if (container) {
            container.innerHTML = `
                <div style="grid-column: 1/-1; text-align: center; padding: 4rem; color: var(--text-secondary);">
                    <i class="fa-solid fa-triangle-exclamation" style="font-size: 3rem; margin-bottom: 1rem; opacity: 0.5;"></i>
                    <h3>${message}</h3>
                </div>
            `;
        }
    }

    // ============================================================
    // MODAL
    // ============================================================
    function openModal(id) {
        const j = state.tabs[state.currentTab].data.find(x => String(x.id) === String(id));
        if (!j) return;

        const body = $('#modalBody');
        if (!body) return;

        body.innerHTML = `
            <div class="detail-header">
                <h2 class="detail-title">${escapeHtml(j.nama)}</h2>
                <div class="detail-publisher">${escapeHtml(j.penerbit)}</div>
            </div>
            <div class="detail-grid">
                <div class="info-item"><span class="label">Peringkat</span><span class="value">${getRankText(j)}</span></div>
                <div class="info-item"><span class="label">APC</span><span class="value">${j.apc_value ? (Number(j.apc_value) === 0 ? 'Gratis' : 'Rp ' + Number(j.apc_value).toLocaleString('id-ID')) : '-'}</span></div>
                <div class="info-item"><span class="label">Bahasa</span><span class="value">${escapeHtml(j.bahasa || '-')}</span></div>
                <div class="info-item"><span class="label">Data Update</span><span class="value">${j.updated_at ? j.updated_at.slice(0,10) : '-'}</span></div>
            </div>
            <h4 style="margin-bottom: 0.75rem;">Focus & Scope:</h4>
            <div class="scope-list">
                ${(j.scope || []).map(s => `<span class="scope-item">${escapeHtml(s)}</span>`).join('')}
            </div>
            <div class="modal-actions">
                <a href="${escapeHtml(j.link)}" target="_blank" class="visit-btn btn-large">Kunjungi Website Resmi</a>
                <button class="visit-btn btn-large btn-outline" id="btnCopy">Salin Link</button>
            </div>
        `;

        const modal = $('#detailModal');
        if (modal) modal.classList.add('active');

        const btnCopy = $('#btnCopy');
        if (btnCopy) {
            btnCopy.onclick = () => {
                navigator.clipboard.writeText(j.link);
                alert('Link disalin!');
            };
        }
    }

    // ============================================================
    // EVENT BINDINGS
    // ============================================================
    function bindEvents() {
        // Tab switching
        $$('.nav-item').forEach(btn => {
            btn.onclick = () => {
                $$('.nav-item').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                state.currentTab = btn.dataset.tab;
                state.page = 1;

                // Toggle Filter Visibility
                const sintaFilters = $('#sintaFilters');
                const scopusFilters = $('#scopusFilters');
                if (sintaFilters) sintaFilters.style.display = state.currentTab === 'sinta' ? 'block' : 'none';
                if (scopusFilters) scopusFilters.style.display = state.currentTab === 'scopus' ? 'block' : 'none';

                const activeTabName = $('#activeTabName');
                if (activeTabName) activeTabName.textContent = btn.querySelector('span')?.textContent || '';

                applyInternalFilters();
                render();
            };
        });

        // Search real-time
        const mainSearch = $('#mainSearch');
        if (mainSearch) {
            mainSearch.oninput = (e) => {
                state.searchQuery = e.target.value.toLowerCase();
                state.page = 1;
                applyInternalFilters();
                render();
            };
        }

        // Filter Rank Sinta
        const filterSintaRank = $('#filterSintaRank');
        if (filterSintaRank) {
            filterSintaRank.onchange = () => { applyInternalFilters(); render(); };
        }

        // Filter Rank Scopus
        const filterScopusRank = $('#filterScopusRank');
        if (filterScopusRank) {
            filterScopusRank.onchange = () => { applyInternalFilters(); render(); };
        }

        // Sort
        const sortData = $('#sortData');
        if (sortData) {
            sortData.onchange = () => { applyInternalFilters(); render(); };
        }

        // Pagination
        const prevPage = $('#prevPage');
        const nextPage = $('#nextPage');
        if (prevPage) prevPage.onclick = () => { state.page--; render(); window.scrollTo(0, 0); };
        if (nextPage) nextPage.onclick = () => { state.page++; render(); window.scrollTo(0, 0); };

        // Modal Close
        const closeModal = $('.close-modal');
        if (closeModal) closeModal.onclick = () => $('#detailModal')?.classList.remove('active');
        window.onclick = (e) => { if (e.target === $('#detailModal')) $('#detailModal')?.classList.remove('active'); };

        // Theme Toggle
        const themeToggle = $('#themeToggle');
        if (themeToggle) {
            themeToggle.onclick = () => {
                state.theme = state.theme === 'dark' ? 'light' : 'dark';
                document.body.setAttribute('data-theme', state.theme);
                const span = themeToggle.querySelector('span');
                const icon = themeToggle.querySelector('i');
                if (span) span.textContent = state.theme === 'dark' ? 'Dark Mode' : 'Light Mode';
                if (icon) icon.className = state.theme === 'dark' ? 'fa-solid fa-moon' : 'fa-solid fa-sun';
            };
        }

        // Keyboard Shortcut "/" for search
        window.addEventListener('keydown', (e) => {
            if (e.key === '/' && document.activeElement.tagName !== 'INPUT') {
                e.preventDefault();
                mainSearch?.focus();
            }
        });
    }

    function applyInternalFilters() {
        const tab = state.tabs[state.currentTab];
        let list = [...tab.data];

        // 1. Search Query
        if (state.searchQuery) {
            list = list.filter(j =>
                (j.nama || '').toLowerCase().includes(state.searchQuery) ||
                (j.penerbit || '').toLowerCase().includes(state.searchQuery) ||
                (j.scope || []).some(s => (s || '').toLowerCase().includes(state.searchQuery))
            );
        }

        // 2. Rank Filter
        if (state.currentTab === 'sinta') {
            const r = $('#filterSintaRank')?.value;
            if (r) list = list.filter(j => j.sinta == r);
        } else if (state.currentTab === 'scopus') {
            const r = $('#filterScopusRank')?.value;
            if (r) list = list.filter(j => j.scopus == r);
        }

        // 2b. APC Filter (per tab)
        const apcFilterId = state.currentTab === 'sinta' ? 'filterApcSinta' : 
                            state.currentTab === 'scopus' ? 'filterApcScopus' : null;
        if (apcFilterId) {
            const apcFilter = document.getElementById(apcFilterId)?.value;
            if (apcFilter === 'free') {
                list = list.filter(j => !j.apc_value || Number(j.apc_value) === 0);
            } else if (apcFilter === 'paid') {
                list = list.filter(j => j.apc_value && Number(j.apc_value) > 0);
            }
        }

        // 3. Sorting
        const sort = $('#sortData')?.value;
        if (sort === 'nama-asc') list.sort((a,b) => (a.nama || '').localeCompare(b.nama || ''));
        if (sort === 'rank-asc') {
            if (state.currentTab === 'sinta') list.sort((a,b) => (a.sinta || 9) - (b.sinta || 9));
            if (state.currentTab === 'scopus') {
                const order = { Q1:1, Q2:2, Q3:3, Q4:4 };
                list.sort((a,b) => (order[a.scopus]||9) - (order[b.scopus]||9));
            }
        }
        if (sort === 'newest') list.sort((a,b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0));

        tab.filtered = list;
    }

    function showLoading(show) {
        const grid = $('#journalsGrid');
        if (grid) grid.style.opacity = show ? '0.3' : '1';
    }

    init();
})();