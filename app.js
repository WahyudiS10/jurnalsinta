/**
 * app.js — Jurnal SINTA & Scopus Free APC
 * Search, filter, tab, pagination, modal
 */

(function () {
  'use strict';

  // ============================================================
  // GLOBAL STATE
  // ============================================================
  const state = {
    sinta: {
      journals: [],
      filtered: [],
      page: 1,
      perPage: 12,
      view: 'grid',
      activeFilters: {},
      search: '',
      sort: 'sinta-asc',
      total: 0
    },
    scopus: {
      journals: [],
      filtered: [],
      page: 1,
      perPage: 12,
      view: 'grid',
      activeFilters: {},
      search: '',
      sort: 'rank-asc',
      total: 0
    },
    currentTab: 'sinta',
    debounceTimer: null
  };

  const PER_PAGE = 12;

  // ============================================================
  // UTILITIES
  // ============================================================
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function sanitizeUrl(url) {
    if (!url) return '#';
    const s = String(url).trim();
    return /^https?:\/\//i.test(s) ? escapeHtml(s) : '#';
  }

  function slugify(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  function jurnalDetailUrl(j, type) {
    if (!j || !j.id) return '#';
    const slug = slugify(j.nama);
    return '/' + type + '/' + j.id + (slug ? '-' + slug : '');
  }

  function formatNumber(n) {
    return Number(n || 0).toLocaleString('id-ID');
  }

  function animateCount(el, target) {
    const duration = 800;
    const start = 0;
    const startTime = performance.now();
    function step(now) {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = formatNumber(Math.round(start + (target - start) * eased));
      if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function showToast(message, type = 'info') {
    const container = $('#toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const icons = { success: 'fa-circle-check', error: 'fa-circle-xmark', info: 'fa-circle-info' };
    toast.innerHTML = `<i class="fa-solid toast-icon ${icons[type]}"></i><span class="toast-message">${escapeHtml(message)}</span><button class="toast-close" aria-label="Tutup"><i class="fa-solid fa-xmark"></i></button>`;
    container.appendChild(toast);
    toast.querySelector('.toast-close').onclick = () => toast.remove();
    setTimeout(() => toast.remove(), 5000);
  }

  // ============================================================
  // DATA LOADING
  // ============================================================
  async function loadData() {
    try {
      const [sintaResp, scopusResp] = await Promise.all([
        fetch('jurnal.json'),
        fetch('jurnal_scopus.json')
      ]);
      
      const sintaData = await sintaResp.json();
      const scopusData = await scopusResp.json();

      if (sintaData && sintaData.journals) {
        state.sinta.journals = sintaData.journals;
        state.sinta.filtered = [...state.sinta.journals];
        state.sinta.total = state.sinta.journals.length;
      }
      
      if (scopusData && scopusData.journals) {
        state.scopus.journals = scopusData.journals;
        state.scopus.filtered = [...state.scopus.journals];
        state.scopus.total = state.scopus.journals.length;
      }
      
      initUI();
    } catch (err) {
      console.error('Error loading data:', err);
      showToast('Gagal memuat data jurnal. Silakan refresh halaman.', 'error');
    }
  }

  // ============================================================
  // FILTER LOGIC
  // ============================================================
  function applyFilters(tab) {
    const st = state[tab];
    let list = [...st.journals];
    const f = st.activeFilters;

    // Search
    if (st.search) {
      const q = st.search.toLowerCase();
      list = list.filter(j =>
        (j.nama || '').toLowerCase().includes(q) ||
        (j.penerbit || '').toLowerCase().includes(q) ||
        (j.scope || []).some(s => s.toLowerCase().includes(q)) ||
        (j.scope_en || []).some(s => s.toLowerCase().includes(q)) ||
        (j.e_issn || '').toLowerCase().includes(q) ||
        (j.p_issn || '').toLowerCase().includes(q)
      );
    }

    if (tab === 'sinta') {
      // SINTA filter
      if (f.sinta && f.sinta.length) {
        list = list.filter(j => f.sinta.includes(String(j.sinta)));
      }
      // Scope filter
      if (f.scope && f.scope.length) {
        list = list.filter(j => (j.scope || []).some(s => f.scope.includes(s)) || (j.scope_en || []).some(s => f.scope.includes(s)));
      }
      // Bahasa
      if (f.bahasa && f.bahasa.length) {
        list = list.filter(j => f.bahasa.includes(j.bahasa));
      }
      // Frekuensi
      if (f.frekuensi && f.frekuensi.length) {
        list = list.filter(j => f.frekuensi.includes(j.frekuensi));
      }
      // Fast track
      if (f.fastTrack === '1') {
        list = list.filter(j => j.fast_track === 1);
      }
    } else {
      // Scopus filter
      if (f.rank && f.rank.length) {
        list = list.filter(j => f.rank.includes(j.scopus_rank));
      }
      // APC filter
      if (f.apc && f.apc.length) {
        list = list.filter(j => {
          if (f.apc.includes('gratis')) {
            return j.apc === '0' || j.apc_idr === 0;
          }
          if (f.apc.includes('n/a')) {
            return j.apc === 'n/a' || !j.apc;
          }
          // range check
          const apcVal = j.apc_idr || parseInt(String(j.apc).replace(/[^0-9]/g, '')) || 0;
          return f.apc.some(range => {
            if (range === '1-200') return apcVal >= 1 && apcVal <= 200;
            if (range === '200-500') return apcVal > 200 && apcVal <= 500;
            if (range === '500-1000') return apcVal > 500 && apcVal <= 1000;
            if (range === '1000-2000') return apcVal > 1000 && apcVal <= 2000;
            if (range === '2000+') return apcVal > 2000;
            return false;
          });
        });
      }
      // Fast track
      if (f.fastTrack === '1') {
        list = list.filter(j => j.fast_track === 1);
      }
    }

    // Sort
    list.sort((a, b) => {
      const s = st.sort;
      if (tab === 'sinta') {
        if (s === 'sinta-asc') return (a.sinta || 99) - (b.sinta || 99);
        if (s === 'sinta-desc') return (b.sinta || 99) - (a.sinta || 99);
        if (s === 'h5-desc') return (b.h5_index || 0) - (a.h5_index || 0);
        if (s === 'citations-desc') return (b.citations || 0) - (a.citations || 0);
        if (s === 'updated-desc') return new Date(b.updated_at || 0) - new Date(a.updated_at || 0);
        return a.nama.localeCompare(b.nama);
      } else {
        const rankOrder = { Q1: 1, Q2: 2, Q3: 3, Q4: 4 };
        if (s === 'rank-asc') return (rankOrder[a.scopus_rank] || 99) - (rankOrder[b.scopus_rank] || 99);
        if (s === 'rank-desc') return (rankOrder[b.scopus_rank] || 99) - (rankOrder[a.scopus_rank] || 99);
        if (s === 'apc-asc') {
          const av = a.apc_idr || parseInt(String(a.apc).replace(/[^0-9]/g, '')) || 0;
          const bv = b.apc_idr || parseInt(String(b.apc).replace(/[^0-9]/g, '')) || 0;
          return av - bv;
        }
        if (s === 'apc-desc') {
          const av = a.apc_idr || parseInt(String(a.apc).replace(/[^0-9]/g, '')) || 0;
          const bv = b.apc_idr || parseInt(String(b.apc).replace(/[^0-9]/g, '')) || 0;
          return bv - av;
        }
        return a.nama.localeCompare(b.nama);
      }
    });

    st.filtered = list;
    st.total = list.length;
    st.page = 1;
    renderResults(tab);
    updateActiveFiltersUI(tab);
  }

  function debouncedApply(tab) {
    clearTimeout(state.debounceTimer);
    state.debounceTimer = setTimeout(() => applyFilters(tab), 300);
  }

  // ============================================================
  // RENDER RESULTS
  // ============================================================
  function renderResults(tab) {
    const st = state[tab];
    const container = $('#journalsContainer' + capitalize(tab));
    const pagination = $('#pagination' + capitalize(tab));
    const pageNumbers = $('#pageNumbers' + capitalize(tab));
    const prevBtn = $('#prevPage' + capitalize(tab));
    const nextBtn = $('#nextPage' + capitalize(tab));
    const emptyState = $('#emptyState' + capitalize(tab));
    const loadingState = $('#loadingState' + capitalize(tab));
    const countEl = $('#resultsCount' + capitalize(tab));

    const totalPages = Math.max(1, Math.ceil(st.total / st.perPage));
    const start = (st.page - 1) * st.perPage;
    const pageItems = st.filtered.slice(start, start + st.perPage);

    // Update count
    if (countEl) {
      countEl.textContent = st.total === st.journals.length
        ? `Menampilkan ${pageItems.length} dari ${formatNumber(st.total)} jurnal`
        : `Menampilkan ${pageItems.length} dari ${formatNumber(st.total)} jurnal yang cocok`;
    }

    // Empty state
    if (st.filtered.length === 0) {
      container.innerHTML = '';
      container.hidden = true;
      emptyState.hidden = false;
      pagination.hidden = true;
      loadingState.hidden = true;
      return;
    }

    emptyState.hidden = true;
    loadingState.hidden = true;
    container.hidden = false;
    pagination.hidden = false;

    // View class
    container.classList.toggle('list-view', st.view === 'list');

    // Render cards
    container.innerHTML = pageItems.map(j => renderJournalCard(j, tab)).join('');

    // Pagination
    pageNumbers.innerHTML = '';
    const maxPages = 5;
    let startPage = Math.max(1, st.page - Math.floor(maxPages / 2));
    let endPage = Math.min(totalPages, startPage + maxPages - 1);
    if (endPage - startPage + 1 < maxPages) {
      startPage = Math.max(1, endPage - maxPages + 1);
    }
    for (let p = startPage; p <= endPage; p++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'page-number' + (p === st.page ? ' active' : '');
      btn.textContent = p;
      btn.onclick = () => goToPage(tab, p);
      pageNumbers.appendChild(btn);
    }

    prevBtn.disabled = st.page === 1;
    nextBtn.disabled = st.page === totalPages;
    prevBtn.onclick = () => goToPage(tab, st.page - 1);
    nextBtn.onclick = () => goToPage(tab, st.page + 1);
  }

  function goToPage(tab, page) {
    const st = state[tab];
    const totalPages = Math.max(1, Math.ceil(st.total / st.perPage));
    if (page < 1 || page > totalPages) return;
    st.page = page;
    renderResults(tab);
    containerScroll(tab);
  }

  function containerScroll(tab) {
    const container = $('#journalsContainer' + capitalize(tab));
    if (container) container.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function capitalize(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  // ============================================================
  // JOURNAL CARD RENDER
  // ============================================================
  function renderJournalCard(j, tab) {
    const scope = (j.scope || []).slice(0, 6);
    const hasMore = (j.scope || []).length > 6;
    const badgeClass = tab === 'sinta'
      ? 'sinta-' + (j.sinta || 0)
      : (j.scopus_rank ? 'scopus-' + j.scopus_rank.toLowerCase() : 'scopus-na');

    const apcText = tab === 'sinta'
      ? (j.apc === '0' || j.apc_idr === 0 ? 'Gratis' : (j.apc === 'n/a' ? 'Tidak Diketahui' : 'Rp ' + formatNumber(j.apc_idr || j.apc)))
      : (j.apc === '0' || j.apc_idr === 0 ? '$0 (Gratis)' : (j.apc === 'n/a' ? 'Tidak Diketahui' : '$' + formatNumber(j.apc_idr || j.apc)));

    const apcClass = (j.apc === '0' || j.apc_idr === 0) ? 'free' : (j.apc === 'n/a' ? 'unknown' : 'paid');

    const fastTrackBadge = j.fast_track === 1 ? `<span class="badge-sinta badge-fast"><i class="fa-solid fa-bolt"></i> Fast Track</span>` : '';
    const scopusBadge = j.scopus_rank ? `<span class="badge-sinta badge-scopus">${escapeHtml(j.scopus_rank)}</span>` : '';

    return `
      <article class="journal-card" data-id="${j.id}" role="listitem">
        <header class="journal-card-header">
          <div class="journal-header-row">
            <h3 class="journal-title"><a href="${sanitizeUrl(j.link)}" target="_blank" rel="noopener noreferrer">${escapeHtml(j.nama)}</a></h3>
            <div class="journal-badges">
              <span class="badge-sinta ${badgeClass}">${tab === 'sinta' ? 'Sinta ' + (j.sinta || '?') : escapeHtml(j.scopus_rank || 'No Quartile')}</span>
              ${scopusBadge}
              ${fastTrackBadge}
            </div>
          </div>
          ${(j.e_issn || j.p_issn) ? `<div class="issn-info">${j.e_issn ? 'e-ISSN: ' + escapeHtml(j.e_issn) : ''}${j.e_issn && j.p_issn ? ' · ' : ''}${j.p_issn ? 'p-ISSN: ' + escapeHtml(j.p_issn) : ''}</div>` : ''}
        </header>
        <div class="journal-details">
          <div class="detail-item">
            <span class="detail-label">Penerbit</span>
            <span class="detail-value">${escapeHtml(j.penerbit || 'Tidak Diketahui')}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">Biaya Publikasi (APC)</span>
            <span class="detail-value apc-value ${apcClass}">${escapeHtml(apcText)}</span>
          </div>
          ${tab === 'sinta' ? `
          <div class="detail-item">
            <span class="detail-label">Bahasa</span>
            <span class="detail-value">${escapeHtml(j.bahasa || 'Tidak Diketahui')}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">Frekuensi</span>
            <span class="detail-value">${escapeHtml(j.frekuensi || 'Tidak Diketahui')}</span>
          </div>
          ` : ''}
          ${(j.h5_index || j.citations) ? `
          <div class="detail-item">
            <span class="detail-label">Metrik (SINTA/GS)</span>
            <span class="detail-value">
              ${j.h5_index ? `H5: ${formatNumber(j.h5_index)}` : ''}${j.h5_index && j.citations ? ' · ' : ''}${j.citations ? `Sitasi: ${formatNumber(j.citations)}` : ''}
            </span>
          </div>
          ` : ''}
        </div>
        ${(j.scope && j.scope.length) ? `
        <div class="journal-scope">
          <div class="scope-label">Focus &amp; Scope</div>
          <div class="scope-tags" id="scope-${j.id}">
            ${scope.map(s => `<span class="scope-tag" data-scope="${escapeHtml(s)}">${escapeHtml(s)}</span>`).join('')}
            ${hasMore ? `<span class="scope-tag scope-more" data-more="${j.id}">+${(j.scope || []).length - 6} lainnya</span>` : ''}
          </div>
        </div>` : ''}
        <footer class="journal-actions">
          <a href="${sanitizeUrl(j.link)}" target="_blank" rel="noopener noreferrer" class="btn-visit">
            <i class="fa-solid fa-arrow-up-right-from-square"></i> Kunjungi Website
          </a>
          <button type="button" class="btn-report" data-id="${j.id}" data-tab="${tab}" aria-label="Lihat detail ${escapeHtml(j.nama)}">
            <i class="fa-solid fa-circle-info"></i> Detail
          </button>
        </footer>
      </article>
    `;
  }

  // ============================================================
  // MODAL
  // ============================================================
  function openModal(j, tab) {
    const modal = $('#journalModal');
    const content = $('#modalContent');
    const title = $('#modalTitle') || createModalTitle();

    const apcText = tab === 'sinta'
      ? (j.apc === '0' || j.apc_idr === 0 ? 'Gratis (Rp 0)' : (j.apc === 'n/a' ? 'Tidak Diketahui' : 'Rp ' + formatNumber(j.apc_idr || j.apc)))
      : (j.apc === '0' || j.apc_idr === 0 ? '$0 (Gratis)' : (j.apc === 'n/a' ? 'Tidak Diketahui' : '$' + formatNumber(j.apc_idr || j.apc)));

    const allScope = [...(j.scope || []), ...(j.scope_en || [])].filter(Boolean);

    content.innerHTML = `
      <div class="modal-header">
        <div class="modal-title-row">
          <h3 id="modalTitle">${escapeHtml(j.nama)}</h3>
          <div class="modal-badges">
            <span class="badge-sinta ${tab === 'sinta' ? 'sinta-' + (j.sinta || 0) : 'scopus-' + (j.scopus_rank || 'na').toLowerCase()}">
              ${tab === 'sinta' ? 'Sinta ' + (j.sinta || '?') : (j.scopus_rank || 'No Quartile')}
            </span>
            ${j.scopus_rank ? `<span class="badge-sinta badge-scopus">${escapeHtml(j.scopus_rank)}</span>` : ''}
            ${j.fast_track === 1 ? `<span class="badge-sinta badge-fast"><i class="fa-solid fa-bolt"></i> Fast Track</span>` : ''}
          </div>
        </div>
      </div>
      <div class="modal-body">
        <div class="modal-field"><span class="modal-field-label">Penerbit</span><span class="modal-field-value">${escapeHtml(j.penerbit || 'Tidak Diketahui')}</span></div>
        <div class="modal-field"><span class="modal-field-label">Biaya Publikasi (APC)</span><span class="modal-field-value apc-value ${(j.apc === '0' || j.apc_idr === 0) ? 'free' : 'paid'}">${escapeHtml(apcText)}</span></div>
        ${j.e_issn ? `<div class="modal-field"><span class="modal-field-label">e-ISSN</span><span class="modal-field-value">${escapeHtml(j.e_issn)}</span></div>` : ''}
        ${j.p_issn ? `<div class="modal-field"><span class="modal-field-label">p-ISSN</span><span class="modal-field-value">${escapeHtml(j.p_issn)}</span></div>` : ''}
        ${tab === 'sinta' && j.bahasa ? `<div class="modal-field"><span class="modal-field-label">Bahasa</span><span class="modal-field-value">${escapeHtml(j.bahasa)}</span></div>` : ''}
        ${tab === 'sinta' && j.frekuensi ? `<div class="modal-field"><span class="modal-field-label">Frekuensi Terbit</span><span class="modal-field-value">${escapeHtml(j.frekuensi)}${j.frekuensi_bulan?.length ? ' (' + j.frekuensi_bulan.join(', ') + ')' : ''}</span></div>` : ''}
        ${j.h5_index ? `<div class="modal-field"><span class="modal-field-label">H5-Index (SINTA)</span><span class="modal-field-value">${formatNumber(j.h5_index)}</span></div>` : ''}
        ${j.citations ? `<div class="modal-field"><span class="modal-field-label">Total Sitasi (SINTA/GS)</span><span class="modal-field-value">${formatNumber(j.citations)}</span></div>` : ''}
        ${j.citations_5yr ? `<div class="modal-field"><span class="modal-field-label">Sitasi 5 Tahun</span><span class="modal-field-value">${formatNumber(j.citations_5yr)}</span></div>` : ''}
        ${j.akreditasi_sampai ? `<div class="modal-field"><span class="modal-field-label">Akreditasi Berlaku Sampai</span><span class="modal-field-value">${escapeHtml(j.akreditasi_sampai)}</span></div>` : ''}
        ${j.updated_at ? `<div class="modal-field"><span class="modal-field-label">Data Diperbarui</span><span class="modal-field-value">${escapeHtml(j.updated_at)}</span></div>` : ''}
        ${allScope.length ? `
        <div class="modal-field modal-scope">
          <span class="modal-field-label">Focus &amp; Scope</span>
          <div class="modal-scope-tags">
            ${allScope.map(s => `<span class="modal-scope-tag">${escapeHtml(s)}</span>`).join('')}
          </div>
        </div>` : ''}
      </div>
      <div class="modal-actions">
        <a href="${sanitizeUrl(j.link)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">
          <i class="fa-solid fa-arrow-up-right-from-square"></i> Kunjungi Website Jurnal
        </a>
        <button type="button" class="btn btn-outline" id="modalCopyLink">
          <i class="fa-solid fa-copy"></i> Salin Link
        </button>
      </div>
    `;

    modal.hidden = false;
    document.body.style.overflow = 'hidden';

    $('#modalCopyLink').onclick = () => {
      navigator.clipboard.writeText(j.link || window.location.href);
      showToast('Link disalin ke clipboard', 'success');
    };

    // Focus trap
    const focusable = modal.querySelectorAll('button, a, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    const firstFocusable = focusable[0];
    const lastFocusable = focusable[focusable.length - 1];
    firstFocusable?.focus();

    modal._trapFocus = (e) => {
      if (e.key === 'Tab') {
        if (e.shiftKey && document.activeElement === firstFocusable) { e.preventDefault(); lastFocusable?.focus(); }
        else if (!e.shiftKey && document.activeElement === lastFocusable) { e.preventDefault(); firstFocusable?.focus(); }
      }
      if (e.key === 'Escape') closeModal();
    };
    document.addEventListener('keydown', modal._trapFocus);
  }

  function createModalTitle() {
    const h3 = document.createElement('h3');
    h3.id = 'modalTitle';
    return h3;
  }

  function closeModal() {
    const modal = $('#journalModal');
    modal.hidden = true;
    document.body.style.overflow = '';
    if (modal._trapFocus) document.removeEventListener('keydown', modal._trapFocus);
  }

  // ============================================================
  // ACTIVE FILTERS UI
  // ============================================================
  function updateActiveFiltersUI(tab) {
    const st = state[tab];
    const container = $('#activeFilters' + capitalize(tab));
    const chips = $('#activeFilterChips' + capitalize(tab));
    const badge = $('#mobileFilterBadge' + capitalize(tab));

    const filters = st.activeFilters;
    let count = 0;
    let html = '';

    const addChips = (label, values, prefix) => {
      if (!values || !values.length) return;
      values.forEach(v => {
        count++;
        html += `<span class="active-filter-chip" data-filter="${prefix}" data-value="${escapeHtml(v)}">${escapeHtml(label)}: ${escapeHtml(v)} <button type="button" aria-label="Hapus ${label} ${v}"><i class="fa-solid fa-xmark"></i></button></span>`;
      });
    };

    if (tab === 'sinta') {
      addChips('SINTA', filters.sinta, 'sinta');
      addChips('Bidang', filters.scope, 'scope');
      addChips('Bahasa', filters.bahasa, 'bahasa');
      addChips('Frekuensi', filters.frekuensi, 'frekuensi');
      if (filters.fastTrack === '1') { count++; html += `<span class="active-filter-chip" data-filter="fastTrack" data-value="1">Fast Track: Ya <button type="button"><i class="fa-solid fa-xmark"></i></button></span>`; }
    } else {
      addChips('Kuartil', filters.rank, 'rank');
      addChips('APC', filters.apc, 'apc');
      if (filters.fastTrack === '1') { count++; html += `<span class="active-filter-chip" data-filter="fastTrack" data-value="1">Fast Track: Ya <button type="button"><i class="fa-solid fa-xmark"></i></button></span>`; }
    }

    chips.innerHTML = html;
    container.hidden = count === 0;
    if (badge) {
      badge.textContent = count;
      badge.hidden = count === 0;
    }

    // Chip remove handlers
    $$('.active-filter-chip', chips).forEach(chip => {
      chip.querySelector('button').onclick = () => {
        const filter = chip.dataset.filter;
        const value = chip.dataset.value;
        removeFilter(tab, filter, value);
      };
    });
  }

  function removeFilter(tab, filter, value) {
    const st = state[tab];
    const f = st.activeFilters;
    if (f[filter]) {
      f[filter] = f[filter].filter(v => v !== value);
      if (!f[filter].length) delete f[filter];
    }
    // Update checkboxes
    updateCheckboxesFromFilters(tab);
    applyFilters(tab);
  }

  function clearAllFilters(tab) {
    state[tab].activeFilters = {};
    state[tab].search = '';
    state[tab].sort = tab === 'sinta' ? 'sinta-asc' : 'rank-asc';
    updateCheckboxesFromFilters(tab);
    updateSortSelect(tab);
    $('#searchInput').value = '';
    applyFilters(tab);
  }

  function updateCheckboxesFromFilters(tab) {
    const st = state[tab];
    const f = st.activeFilters;
    const prefix = tab === 'sinta' ? 'Sinta' : 'Scopus';

    // SINTA checkboxes
    if (tab === 'sinta') {
      $$('#filterSinta .chip input').forEach(cb => {
        const val = cb.value;
        cb.checked = !val || (f.sinta && f.sinta.includes(val));
        cb.closest('.chip').classList.toggle('checked', cb.checked);
      });
      $$('#filterScopeSinta .chip input').forEach(cb => {
        cb.checked = f.scope && f.scope.includes(cb.value);
        cb.closest('.chip').classList.toggle('checked', cb.checked);
      });
      $$('#filterBahasaSinta .chip input').forEach(cb => {
        const val = cb.value;
        cb.checked = !val || (f.bahasa && f.bahasa.includes(val));
        cb.closest('.chip').classList.toggle('checked', cb.checked);
      });
      $$('#filterFrekuensiSinta .chip input').forEach(cb => {
        const val = cb.value;
        cb.checked = !val || (f.frekuensi && f.frekuensi.includes(val));
        cb.closest('.chip').classList.toggle('checked', cb.checked);
      });
      $$('#filterFastTrackSinta .chip input').forEach(cb => {
        cb.checked = cb.value === '' ? !f.fastTrack : f.fastTrack === '1';
        cb.closest('.chip').classList.toggle('checked', cb.checked);
      });
    } else {
      $$('#filterScopusRank .chip input').forEach(cb => {
        const val = cb.value;
        cb.checked = !val || (f.rank && f.rank.includes(val));
        cb.closest('.chip').classList.toggle('checked', cb.checked);
      });
      $$('#filterAPCScopus .chip input').forEach(cb => {
        const val = cb.value;
        cb.checked = !val || (f.apc && f.apc.includes(val));
        cb.closest('.chip').classList.toggle('checked', cb.checked);
      });
      $$('#filterFastTrackScopus .chip input').forEach(cb => {
        cb.checked = cb.value === '' ? !f.fastTrack : f.fastTrack === '1';
        cb.closest('.chip').classList.toggle('checked', cb.checked);
      });
    }
  }

  function updateSortSelect(tab) {
    const sel = $('#sortBy' + capitalize(tab));
    if (sel) sel.value = state[tab].sort;
  }

  // ============================================================
  // SCOPE CHIPS POPULATION
  // ============================================================
  function populateScopeChips(tab) {
    const st = state[tab];
    const container = $('#filterScope' + capitalize(tab));
    const allScopes = new Set();
    st.journals.forEach(j => {
      (j.scope || []).forEach(s => allScopes.add(s));
      (j.scope_en || []).forEach(s => allScopes.add(s));
    });
    const sorted = [...allScopes].sort((a, b) => a.localeCompare(b, 'id'));
    container.innerHTML = sorted.map(s => `
      <label class="chip" data-value="${escapeHtml(s)}">
        <input type="checkbox" value="${escapeHtml(s)}">
        <span class="chip-text">${escapeHtml(s)}</span>
      </label>
    `).join('');

    // Bind checkboxes
    $$('input[type="checkbox"]', container).forEach(cb => {
      cb.onchange = () => {
        const chip = cb.closest('.chip');
        chip.classList.toggle('checked', cb.checked);
        const val = cb.value;
        const f = state[tab].activeFilters;
        if (!f.scope) f.scope = [];
        if (cb.checked) f.scope.push(val);
        else f.scope = f.scope.filter(v => v !== val);
        if (!f.scope.length) delete f.scope;
        debouncedApply(tab);
      };
    });
  }

  // ============================================================
  // SEARCH SUGGESTIONS
  // ============================================================
  function initSearchSuggestions() {
    const input = $('#searchInput');
    const suggestions = $('#searchSuggestions');
    let highlightedIndex = -1;
    let suggestionData = [];

    function buildSuggestions() {
      const q = input.value.toLowerCase().trim();
      if (!q) { suggestions.hidden = true; return; }

      // Combine from both datasets
      const allJournals = [...state.sinta.journals, ...state.scopus.journals];
      const seen = new Set();
      suggestionData = [];

      for (const j of allJournals) {
        // Name match
        if (j.nama.toLowerCase().includes(q) && !seen.has('name-' + j.id)) {
          suggestionData.push({ type: 'journal', text: j.nama, meta: `${j.penerbit} · ${tab === 'sinta' ? 'SINTA ' + j.sinta : (j.scopus_rank || 'Scopus')}`, id: j.id });
          seen.add('name-' + j.id);
        }
        // Scope match
        (j.scope || []).forEach(s => {
          if (s.toLowerCase().includes(q) && !seen.has('scope-' + s)) {
            suggestionData.push({ type: 'scope', text: s, meta: 'Bidang ilmu', id: s });
            seen.add('scope-' + s);
          }
        });
        (j.scope_en || []).forEach(s => {
          if (s.toLowerCase().includes(q) && !seen.has('scope_en-' + s)) {
            suggestionData.push({ type: 'scope', text: s, meta: 'Subject', id: s });
            seen.add('scope_en-' + s);
          }
        });
        if (suggestionData.length >= 8) break;
      }

      if (suggestionData.length) {
        suggestions.innerHTML = suggestionData.map((s, i) => `
          <div class="suggestion-item" data-index="${i}" role="option">
            <i class="fa-solid ${s.type === 'journal' ? 'fa-book' : 'fa-tag'}"></i>
            <div class="suggestion-text">
              <span class="suggestion-main">${escapeHtml(s.text)}</span>
              <span class="suggestion-meta">${escapeHtml(s.meta)}</span>
            </div>
          </div>
        `).join('');
        suggestions.hidden = false;
        highlightedIndex = -1;
        // Click handlers
        $$('.suggestion-item', suggestions).forEach(item => {
          item.onclick = () => selectSuggestion(parseInt(item.dataset.index));
          item.onmouseenter = () => { highlightedIndex = parseInt(item.dataset.index); updateHighlight(); };
        });
      } else {
        suggestions.hidden = true;
      }
    }

    function updateHighlight() {
      $$('.suggestion-item', suggestions).forEach((item, i) => {
        item.classList.toggle('highlighted', i === highlightedIndex);
      });
    }

    function selectSuggestion(index) {
      const s = suggestionData[index];
      if (!s) return;
      input.value = s.text;
      suggestions.hidden = true;
      // Apply search to current tab
      state[state.currentTab].search = s.text;
      applyFilters(state.currentTab);
    }

    input.addEventListener('input', () => {
      clearTimeout(state.debounceTimer);
      state.debounceTimer = setTimeout(buildSuggestions, 150);
      $('#searchClear').hidden = !input.value;
    });

    input.addEventListener('focus', () => {
      if (input.value.trim()) buildSuggestions();
    });

    input.addEventListener('keydown', (e) => {
      if (suggestions.hidden) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        highlightedIndex = Math.min(highlightedIndex + 1, suggestionData.length - 1);
        updateHighlight();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        highlightedIndex = Math.max(highlightedIndex - 1, -1);
        updateHighlight();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (highlightedIndex >= 0) selectSuggestion(highlightedIndex);
        else { state[state.currentTab].search = input.value; applyFilters(state.currentTab); }
      } else if (e.key === 'Escape') {
        suggestions.hidden = true;
      }
    });

    $('#searchClear').onclick = () => {
      input.value = '';
      input.focus();
      $('#searchClear').hidden = true;
      state[state.currentTab].search = '';
      applyFilters(state.currentTab);
    };

    // Close on outside click
    document.addEventListener('click', (e) => {
      if (!input.contains(e.target) && !suggestions.contains(e.target)) {
        suggestions.hidden = true;
      }
    });
  }

  // ============================================================
  // TABS
  // ============================================================
  function switchTab(tab) {
    state.currentTab = tab;

    // Update tab buttons
    $$('#mainTabs .tab-btn').forEach(btn => {
      const isActive = btn.dataset.tab === tab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive);
    });

    // Update panels
    $$('.tab-panel').forEach(panel => {
      const isActive = panel.id === 'panel' + capitalize(tab);
      panel.hidden = !isActive;
      if (isActive) panel.classList.add('active'); else panel.classList.remove('active');
    });

    // Update visual tabs
    $$('.visual-tab').forEach(btn => {
      const isActive = btn.dataset.visualTab === tab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive);
    });
    $$('.visual-card').forEach(card => {
      card.hidden = card.id !== 'visual-' + tab;
    });

    // Render if first time
    if (state[tab].filtered.length === 0 && state[tab].journals.length > 0) {
      applyFilters(tab);
    } else {
      renderResults(tab);
    }
  }

  // ============================================================
  // EVENT BINDINGS
  // ============================================================
  function bindEvents() {
    // Tab switching
    $$('#mainTabs .tab-btn').forEach(btn => {
      btn.onclick = () => switchTab(btn.dataset.tab);
    });

    // Visual tabs
    $$('.visual-tab').forEach(btn => {
      btn.onclick = () => switchTab(btn.dataset.visualTab);
    });

    // Search input
    const searchInput = $('#searchInput');
    searchInput.addEventListener('input', () => {
      $('#searchClear').hidden = !searchInput.value;
    });
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        state[state.currentTab].search = searchInput.value.trim();
        applyFilters(state.currentTab);
      }
    });

    // View toggle
    $$('.view-btn').forEach(btn => {
      btn.onclick = () => {
        const tab = btn.dataset.tab;
        const view = btn.dataset.view;
        state[tab].view = view;
        $$('.view-btn[data-tab="' + tab + '"]').forEach(b => {
          b.classList.toggle('active', b.dataset.view === view);
          b.setAttribute('aria-pressed', b.dataset.view === view);
        });
        renderResults(tab);
      };
    });

    // SINTA filter checkboxes
    bindCheckboxGroup('filterSinta', 'sinta', 'sinta');
    bindCheckboxGroup('filterScopeSinta', 'sinta', 'scope');
    bindCheckboxGroup('filterBahasaSinta', 'sinta', 'bahasa');
    bindCheckboxGroup('filterFrekuensiSinta', 'sinta', 'frekuensi');
    bindCheckboxGroup('filterFastTrackSinta', 'sinta', 'fastTrack', true);
    bindCheckboxGroup('filterScopusRank', 'scopus', 'rank');
    bindCheckboxGroup('filterAPCScopus', 'scopus', 'apc');
    bindCheckboxGroup('filterFastTrackScopus', 'scopus', 'fastTrack', true);

    // Sort selects
    $('#sortBySinta').onchange = () => { state.sinta.sort = $('#sortBySinta').value; applyFilters('sinta'); };
    $('#sortByScopus').onchange = () => { state.scopus.sort = $('#sortByScopus').value; applyFilters('scopus'); };

    // Reset buttons
    $('#resetFiltersSinta').onclick = () => clearAllFilters('sinta');
    $('#resetFiltersScopus').onclick = () => clearAllFilters('scopus');
    $('#clearAllFiltersSinta').onclick = () => clearAllFilters('sinta');
    $('#clearAllFiltersScopus').onclick = () => clearAllFilters('scopus');
    $('#resetAllBtnSinta').onclick = () => clearAllFilters('sinta');
    $('#resetAllBtnScopus').onclick = () => clearAllFilters('scopus');

    // Scope search
    const scopeSearch = $('#filterScopeSearchSinta');
    scopeSearch.addEventListener('input', () => {
      const q = scopeSearch.value.toLowerCase();
      $$('.chip', '#filterScopeSinta').forEach(chip => {
        const text = chip.textContent.toLowerCase();
        chip.style.display = text.includes(q) ? '' : 'none';
      });
    });

    // Modal close
    $('#modalClose').onclick = closeModal;
    $('#journalModal').onclick = (e) => { if (e.target === $('#journalModal')) closeModal(); };

    // Sidebar mobile
    bindSidebarToggle('Sinta');
    bindSidebarToggle('Scopus');

    // Journal card detail button (event delegation)
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-report');
      if (btn) {
        const id = parseInt(btn.dataset.id);
        const tab = btn.dataset.tab;
        const j = state[tab].journals.find(x => x.id === id);
        if (j) openModal(j, tab);
      }
      // Scope tag click -> search
      const scopeTag = e.target.closest('.scope-tag[data-scope]');
      if (scopeTag) {
        const scope = scopeTag.dataset.scope;
        state[state.currentTab].search = scope;
        $('#searchInput').value = scope;
        applyFilters(state.currentTab);
      }
      // Scope more
      const scopeMore = e.target.closest('.scope-more');
      if (scopeMore) {
        const id = scopeMore.dataset.more;
        const j = [...state.sinta.journals, ...state.scopus.journals].find(x => x.id == id);
        if (j) openModal(j, state.currentTab);
      }
    });

    // Theme toggle
    $('#themeToggle').onclick = toggleTheme;
    $('#themeToggleMobile').onclick = toggleTheme;

    // Mobile menu
    $('#mobileMenuBtn').onclick = () => {
      const menu = $('#mobileMenu');
      const expanded = menu.hidden;
      menu.hidden = !expanded;
      $('#mobileMenuBtn').setAttribute('aria-expanded', expanded);
    };

    // Close mobile menu on link click
    $$('.mobile-menu-link').forEach(a => a.onclick = () => {
      $('#mobileMenu').hidden = true;
      $('#mobileMenuBtn').setAttribute('aria-expanded', 'false');
    });
  }

  function bindCheckboxGroup(containerId, tab, filterKey, isRadio = false) {
    const container = $('#' + containerId);
    if (!container) return;
    $$('input[type="checkbox"]', container).forEach(cb => {
      cb.onchange = () => {
        const chip = cb.closest('.chip');
        chip.classList.toggle('checked', cb.checked);
        const val = cb.value;
        const f = state[tab].activeFilters;
        if (!f[filterKey]) f[filterKey] = [];
        if (isRadio || !val) {
          // "Semua" or radio behavior
          $$('input[type="checkbox"]', container).forEach(other => {
            if (other !== cb) {
              other.checked = false;
              other.closest('.chip').classList.remove('checked');
            }
          });
          if (!val) {
            delete f[filterKey];
          } else {
            f[filterKey] = [val];
          }
        } else {
          if (cb.checked) f[filterKey].push(val);
          else f[filterKey] = f[filterKey].filter(v => v !== val);
          if (!f[filterKey].length) delete f[filterKey];
          // Uncheck "Semua" if any specific checked
          const allCb = container.querySelector('input[value=""]');
          if (allCb) {
            allCb.checked = f[filterKey].length === 0;
            allCb.closest('.chip').classList.toggle('checked', allCb.checked);
          }
        }
        debouncedApply(tab);
      };
    });
  }

  function bindSidebarToggle(suffix) {
    const btn = $('#mobileFilterBtn' + suffix);
    const sidebar = $('#sidebar' + suffix);
    const closeBtn = $('#sidebarClose' + suffix);
    if (!btn || !sidebar) return;
    btn.onclick = () => {
      const expanded = sidebar.hidden;
      sidebar.hidden = !expanded;
      btn.setAttribute('aria-expanded', expanded);
    };
    if (closeBtn) closeBtn.onclick = () => {
      sidebar.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
    };
  }

  // ============================================================
  // THEME
  // ============================================================
  function toggleTheme() {
    const html = document.documentElement;
    const current = html.getAttribute('data-theme') || 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', next);
    localStorage.setItem('jd-theme', next);
  }

  // ============================================================
  // STATS CHARTS
  // ============================================================
  function renderStatsCharts() {
    // SINTA Lang chart
    const langData = {};
    state.sinta.journals.forEach(j => { langData[j.bahasa] = (langData[j.bahasa] || 0) + 1; });
    renderChartBars('#langChartSinta', langData);

    // SINTA Freq chart
    const freqData = {};
    state.sinta.journals.forEach(j => { freqData[j.frekuensi] = (freqData[j.frekuensi] || 0) + 1; });
    renderChartBars('#freqChartSinta', freqData);

    // Scopus Quartile
    const quartileData = { Q1: 0, Q2: 0, Q3: 0, Q4: 0, 'No Quartile': 0 };
    state.scopus.journals.forEach(j => { quartileData[j.scopus_rank || 'No Quartile'] = (quartileData[j.scopus_rank || 'No Quartile'] || 0) + 1; });
    renderChartBars('#quartileChartScopus', quartileData);

    // Scopus APC
    const apcData = { 'Gratis ($0)': 0, '$1-200': 0, '$200-500': 0, '$500-1000': 0, '$1000-2000': 0, '> $2000': 0, 'Tidak Diketahui': 0 };
    state.scopus.journals.forEach(j => {
      if (j.apc === '0' || j.apc_idr === 0) apcData['Gratis ($0)']++;
      else if (j.apc === 'n/a') apcData['Tidak Diketahui']++;
      else {
        const v = j.apc_idr || parseInt(String(j.apc).replace(/[^0-9]/g, '')) || 0;
        if (v <= 200) apcData['$1-200']++;
        else if (v <= 500) apcData['$200-500']++;
        else if (v <= 1000) apcData['$500-1000']++;
        else if (v <= 2000) apcData['$1000-2000']++;
        else apcData['> $2000']++;
      }
    });
    renderChartBars('#apcChartScopus', apcData);
  }

  function renderChartBars(selector, data) {
    const container = $(selector);
    if (!container) return;
    const max = Math.max(...Object.values(data), 1);
    container.innerHTML = Object.entries(data).map(([label, value]) => `
      <div class="chart-bar">
        <span class="chart-bar-label">${escapeHtml(label)}</span>
        <div class="chart-bar-track">
          <div class="chart-bar-fill" style="width: ${(value / max) * 100}%">${value}</div>
        </div>
      </div>
    `).join('');
    // Animate
    requestAnimationFrame(() => {
      $$('.chart-bar-fill', container).forEach(bar => {
        bar.style.width = '0%';
        setTimeout(() => { bar.style.width = bar.dataset.width || bar.style.width; }, 50);
      });
    });
  }

  function renderStatCards() {
    // SINTA stat cards
    const sintaCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
    state.sinta.journals.forEach(j => { if (j.sinta) sintaCounts[j.sinta]++; });
    Object.entries(sintaCounts).forEach(([k, v]) => {
      const el = $('#statSinta' + k);
      if (el) animateCount(el, v);
    });
    // Scopus stat cards
    const scopusCounts = { Q1: 0, Q2: 0, Q3: 0, Q4: 0 };
    let freeCount = 0;
    state.scopus.journals.forEach(j => {
      if (j.scopus_rank) scopusCounts[j.scopus_rank]++;
      if (j.apc === '0' || j.apc_idr === 0) freeCount++;
    });
    Object.entries(scopusCounts).forEach(([k, v]) => {
      const el = $('#statScopus' + k);
      if (el) animateCount(el, v);
    });
    const elFree = $('#statScopusFree');
    if (elFree) animateCount(elFree, freeCount);
    $('#scopusCount').textContent = formatNumber(state.scopus.total);
    animateCount($('#scopusCount'), state.scopus.total);
  }

  // ============================================================
  // INIT
  // ============================================================
  function initUI() {
    populateScopeChips('sinta');
    bindEvents();
    initSearchSuggestions();
    applyFilters('sinta');
    applyFilters('scopus');
    renderStatCards();
    renderStatsCharts();

    // Animate hero stats
    $$('.hero-stats .stat-value[data-count]').forEach(el => {
      animateCount(el, parseInt(el.dataset.count));
    });

    // Initial tab count badges
    $('#tabSintaCount').textContent = formatNumber(state.sinta.total);
    $('#tabScopusCount').textContent = formatNumber(state.scopus.total);
  }

  // ============================================================
  // START
  // ============================================================
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadData);
  } else {
    loadData();
  }
})();
