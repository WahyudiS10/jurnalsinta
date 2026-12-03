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
    // INITIALIZATION
    // ============================================================
    async function init() {
        showLoading(true);
        try {
            // Load 3 Database sekaligus
            const [sinta, scopus, doaj] = await Promise.all([
                fetchData('jurnal.json'),
                fetchData('jurnal_scopus.json'),
                fetchData('jurnal_doaj.json').catch(() => ({ journals: [] })) // Jika doaj.json belum ada
            ]);

            state.tabs.sinta.data = sinta.journals || [];
            state.tabs.scopus.data = scopus.journals || [];
            state.tabs.doaj.data = doaj.journals || [];

            // Hitung total database
            const total = state.tabs.sinta.data.length + state.tabs.scopus.data.length + state.tabs.doaj.data.length;
            $('#totalJournals').textContent = total.toLocaleString('id-ID');
            $('#tabSintaCount').textContent = state.tabs.sinta.data.length;
            $('#tabScopusCount').textContent = state.tabs.scopus.data.length;
            
            // Set Default Filtered
            state.tabs.sinta.filtered = [...state.tabs.sinta.data];
            state.tabs.scopus.filtered = [...state.tabs.scopus.data];
            state.tabs.doaj.filtered = [...state.tabs.doaj.data];

            bindEvents();
            render();
        } catch (err) {
            console.error('Init Error:', err);
        } finally {
            showLoading(false);
        }
    }

    async function fetchData(url) {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`HTTP Error ${r.status}`);
        return r.json();
    }

    // ============================================================
    // RENDER LOGIC
    // ============================================================
    function render() {
        const container = $('#journalsGrid');
        const activeTab = state.tabs[state.currentTab];
        const list = activeTab.filtered;

        // Pagination Slice
        const start = (state.page - 1) * state.perPage;
        const end = start + state.perPage;
        const items = list.slice(start, end);

        // Update Info
        $('#pageInfo').textContent = `Halaman ${state.page} dari ${Math.ceil(list.length / state.perPage) || 1}`;
        $('#prevPage').disabled = state.page === 1;
        $('#nextPage').disabled = state.page >= Math.ceil(list.length / state.perPage);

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
            card.onclick = () => openModal(card.dataset.id);
        });
    }

    function renderCard(j) {
        const badgeClass = getBadgeClass(j);
        const rankText = getRankText(j);
        
        return `
            <div class="journal-card" data-id="${j.id}">
                <div class="card-header">
                    <h3 class="card-title" title="${j.nama}">${j.nama}</h3>
                    <span class="badge ${badgeClass}">${rankText}</span>
                </div>
                <div class="card-publisher">${j.penerbit || 'Penerbit tidak diketahui'}</div>
                <div class="card-scopes">
                    ${(j.scope || []).slice(0, 3).map(s => `<span class="scope-tag">${s}</span>`).join('')}
                </div>
                <div class="card-footer">
                    <div class="free-badge">
                        <i class="fa-solid fa-circle-check"></i> FREE APC
                    </div>
                    <a href="${j.link}" target="_blank" class="visit-btn" onclick="event.stopPropagation()">
                        Buka <i class="fa-solid fa-arrow-up-right-from-square"></i>
                    </a>
                </div>
            </div>
        `;
    }

    function getBadgeClass(j) {
        if (state.currentTab === 'sinta') return `sinta-${j.sinta || 0}`;
        if (state.currentTab === 'scopus') return (j.scopus || '').toLowerCase();
        return 'doaj';
    }

    function getRankText(j) {
        if (state.currentTab === 'sinta') return `Sinta ${j.sinta}`;
        if (state.currentTab === 'scopus') return j.scopus || 'Q?';
        return 'DOAJ';
    }

    // ============================================================
    // MODAL
    // ============================================================
    function openModal(id) {
        const j = state.tabs[state.currentTab].data.find(x => x.id == id);
        if (!j) return;

        const body = $('#modalBody');
        body.innerHTML = `
            <div class="detail-header">
                <h2 class="detail-title">${j.nama}</h2>
                <div class="detail-publisher">${j.penerbit}</div>
            </div>
            <div class="detail-grid">
                <div class="info-item"><span class="label">Peringkat</span><span class="value">${getRankText(j)}</span></div>
                <div class="info-item"><span class="label">APC</span><span class="value">Rp 0 (Free)</span></div>
                <div class="info-item"><span class="label">Bahasa</span><span class="value">${j.bahasa || '-'}</span></div>
                <div class="info-item"><span class="label">Data Update</span><span class="value">${j.updated_at ? j.updated_at.slice(0,10) : '-'}</span></div>
            </div>
            <h4 style="margin-bottom: 0.75rem;">Focus & Scope:</h4>
            <div class="scope-list">
                ${(j.scope || []).map(s => `<span class="scope-item">${s}</span>`).join('')}
            </div>
            <div class="modal-actions">
                <a href="${j.link}" target="_blank" class="visit-btn btn-large">Kunjungi Website Resmi</a>
                <button class="visit-btn btn-large btn-outline" id="btnCopy">Salin Link</button>
            </div>
        `;

        $('#detailModal').classList.add('active');
        $('#btnCopy').onclick = () => {
            navigator.clipboard.writeText(j.link);
            alert('Link disalin!');
        };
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
                $('#sintaFilters').style.display = state.currentTab === 'sinta' ? 'block' : 'none';
                $('#scopusFilters').style.display = state.currentTab === 'scopus' ? 'block' : 'none';
                $('#activeTabName').textContent = btn.querySelector('span').textContent;

                applyInternalFilters();
                render();
            };
        });

        // Search real-time
        $('#mainSearch').oninput = (e) => {
            state.searchQuery = e.target.value.toLowerCase();
            state.page = 1;
            applyInternalFilters();
            render();
        };

        // Filter Rank Sinta
        $('#filterSintaRank').onchange = (e) => {
            applyInternalFilters();
            render();
        };
        
        // Filter Rank Scopus
        $('#filterScopusRank').onchange = (e) => {
            applyInternalFilters();
            render();
        };

        // Sort
        $('#sortData').onchange = () => {
            applyInternalFilters();
            render();
        };

        // Pagination
        $('#prevPage').onclick = () => { state.page--; render(); window.scrollTo(0, 0); };
        $('#nextPage').onclick = () => { state.page++; render(); window.scrollTo(0, 0); };

        // Modal Close
        $('.close-modal').onclick = () => $('#detailModal').classList.remove('active');
        window.onclick = (e) => { if (e.target === $('#detailModal')) $('#detailModal').classList.remove('active'); };

        // Theme Toggle
        $('#themeToggle').onclick = () => {
            state.theme = state.theme === 'dark' ? 'light' : 'dark';
            document.body.setAttribute('data-theme', state.theme);
            $('#themeToggle span').textContent = state.theme === 'dark' ? 'Dark Mode' : 'Light Mode';
            $('#themeToggle i').className = state.theme === 'dark' ? 'fa-solid fa-moon' : 'fa-solid fa-sun';
        };

        // Keyboard Shortcut "/" for search
        window.addEventListener('keydown', (e) => {
            if (e.key === '/' && document.activeElement.tagName !== 'INPUT') {
                e.preventDefault();
                $('#mainSearch').focus();
            }
        });
    }

    function applyInternalFilters() {
        const tab = state.tabs[state.currentTab];
        let list = [...tab.data];

        // 1. Search Query
        if (state.searchQuery) {
            list = list.filter(j => 
                j.nama.toLowerCase().includes(state.searchQuery) ||
                (j.penerbit || '').toLowerCase().includes(state.searchQuery) ||
                (j.scope || []).some(s => s.toLowerCase().includes(state.searchQuery))
            );
        }

        // 2. Rank Filter
        if (state.currentTab === 'sinta') {
            const r = $('#filterSintaRank').value;
            if (r) list = list.filter(j => j.sinta == r);
        } else if (state.currentTab === 'scopus') {
            const r = $('#filterScopusRank').value;
            if (r) list = list.filter(j => j.scopus == r);
        }

        // 3. Sorting
        const sort = $('#sortData').value;
        if (sort === 'nama-asc') list.sort((a,b) => a.nama.localeCompare(b.nama));
        if (sort === 'rank-asc') {
            if (state.currentTab === 'sinta') list.sort((a,b) => a.sinta - b.sinta);
            if (state.currentTab === 'scopus') {
                const order = { Q1:1, Q2:2, Q3:3, Q4:4 };
                list.sort((a,b) => (order[a.scopus]||9) - (order[b.scopus]||9));
            }
        }
        if (sort === 'newest') list.sort((a,b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0));

        tab.filtered = list;
    }

    function showLoading(show) {
        $('#journalsGrid').style.opacity = show ? '0.3' : '1';
    }

    init();
})();
