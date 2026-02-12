/* ═══════════════════════════════════════════════════════════
   Job Scraper — Frontend App Logic
   ═══════════════════════════════════════════════════════════ */

(() => {
    "use strict";

    // ── DOM refs ─────────────────────────────────────────────
    const heroSection = document.getElementById("heroSection");
    const resultsArea = document.getElementById("resultsArea");
    const searchForm = document.getElementById("searchForm");
    const searchInput = document.getElementById("searchInput");
    const searchBtn = document.getElementById("searchBtn");
    const filterInput = document.getElementById("filterInput");
    const newSearchBtn = document.getElementById("newSearchBtn");
    const retryBtn = document.getElementById("retryBtn");
    const jobGrid = document.getElementById("jobGrid");
    const emptyState = document.getElementById("emptyState");
    const errorState = document.getElementById("errorState");
    const errorText = document.getElementById("errorText");
    const resultsTitle = document.getElementById("resultsTitle");
    const statTotal = document.querySelector("#statTotal .stat__value");
    const statSites = document.querySelector("#statSites .stat__value");
    const statCached = document.querySelector("#statCached .stat__value");

    // ── State ────────────────────────────────────────────────
    let allJobs = [];
    let filterKeyword = "";
    let currentQuery = "";
    let isLoading = false;

    // ── Colour palette for source badges (rotate through) ───
    const BADGE_COLORS = [
        { bg: "rgba(129,140,248,0.15)", fg: "#818cf8" },
        { bg: "rgba(52,211,153,0.15)", fg: "#34d399" },
        { bg: "rgba(251,191,36,0.15)", fg: "#fbbf24" },
        { bg: "rgba(251,113,133,0.15)", fg: "#fb7185" },
        { bg: "rgba(56,189,248,0.15)", fg: "#38bdf8" },
        { bg: "rgba(167,139,250,0.15)", fg: "#a78bfa" },
        { bg: "rgba(249,115,22,0.15)", fg: "#f97316" },
        { bg: "rgba(20,184,166,0.15)", fg: "#14b8a6" },
    ];
    const colorCache = new Map();
    let colorIdx = 0;

    function getBadgeColor(source) {
        const key = source.toLowerCase();
        if (!colorCache.has(key)) {
            colorCache.set(key, BADGE_COLORS[colorIdx % BADGE_COLORS.length]);
            colorIdx++;
        }
        return colorCache.get(key);
    }

    // ── Skeleton loader ──────────────────────────────────────
    function renderSkeletons(count = 8) {
        jobGrid.innerHTML = "";
        for (let i = 0; i < count; i++) {
            const el = document.createElement("div");
            el.className = "skeleton-card";
            el.style.animationDelay = `${i * 0.08}s`;
            el.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:flex-start">
          <div class="skeleton-line skeleton-line--title"></div>
          <div class="skeleton-line skeleton-line--badge"></div>
        </div>
        <div class="skeleton-line skeleton-line--meta"></div>
        <div class="skeleton-line skeleton-line--snippet"></div>
        <div class="skeleton-line skeleton-line--snippet2"></div>
      `;
            jobGrid.appendChild(el);
        }
        emptyState.classList.add("hidden");
        errorState.classList.add("hidden");
    }

    // ── Render job cards ─────────────────────────────────────
    function renderJobs(jobs) {
        jobGrid.innerHTML = "";

        if (!jobs.length) {
            emptyState.classList.remove("hidden");
            return;
        }
        emptyState.classList.add("hidden");

        jobs.forEach((job, i) => {
            const a = document.createElement("a");
            a.className = "job-card";
            a.href = job.url || "#";
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            a.style.animationDelay = `${i * 0.04}s`;

            const badge = getBadgeColor(job.source);

            a.innerHTML = `
        <div class="job-card__header">
          <h3 class="job-card__title">${escHTML(job.title)}</h3>
          <span class="job-card__source" style="background:${badge.bg};color:${badge.fg}">
            ${escHTML(job.source)}
          </span>
        </div>
        <div class="job-card__meta">
          ${job.company ? `<span class="job-card__meta-item"><span class="job-card__meta-icon">🏢</span>${escHTML(job.company)}</span>` : ""}
          ${job.location ? `<span class="job-card__meta-item"><span class="job-card__meta-icon">📍</span>${escHTML(job.location)}</span>` : ""}
        </div>
        ${job.snippet ? `<p class="job-card__snippet">${escHTML(job.snippet)}</p>` : ""}
        <div class="job-card__cta">
          Visit page <span class="job-card__cta-arrow">→</span>
        </div>
      `;

            jobGrid.appendChild(a);
        });
    }

    function escHTML(str) {
        if (!str) return "";
        const div = document.createElement("div");
        div.textContent = str;
        return div.innerHTML;
    }

    // ── Filter logic ─────────────────────────────────────────
    function applyFilters() {
        let filtered = allJobs;

        if (filterKeyword) {
            const kw = filterKeyword.toLowerCase();
            filtered = filtered.filter(
                (j) =>
                    j.title.toLowerCase().includes(kw) ||
                    (j.company || "").toLowerCase().includes(kw) ||
                    (j.snippet || "").toLowerCase().includes(kw) ||
                    (j.source || "").toLowerCase().includes(kw)
            );
        }

        renderJobs(filtered);
        updateStats(filtered);
    }

    function updateStats(jobs) {
        statTotal.textContent = jobs.length;
        const sites = new Set(jobs.map((j) => j.source));
        statSites.textContent = sites.size;
    }

    // ── Fetch jobs from API ──────────────────────────────────
    async function searchJobs(query) {
        if (isLoading || !query) return;
        isLoading = true;
        currentQuery = query;

        // Switch to results view
        heroSection.classList.add("hidden");
        resultsArea.classList.remove("hidden");
        resultsTitle.textContent = `Results for "${query}"`;

        searchBtn.classList.add("btn--loading");
        searchBtn.disabled = true;
        errorState.classList.add("hidden");
        renderSkeletons(8);

        try {
            const resp = await fetch(`/api/jobs?query=${encodeURIComponent(query)}`);
            if (!resp.ok) {
                const errData = await resp.json().catch(() => ({}));
                throw new Error(errData.error || `Server returned ${resp.status}`);
            }

            const data = await resp.json();
            if (!data.success) throw new Error(data.error || "Unknown error");

            allJobs = data.jobs || [];
            statCached.textContent = data.cached ? "Cached" : "Fresh";
            filterKeyword = "";
            filterInput.value = "";

            applyFilters();
        } catch (err) {
            console.error("Fetch error:", err);
            jobGrid.innerHTML = "";
            errorText.textContent = err.message || "Could not fetch results.";
            errorState.classList.remove("hidden");
        } finally {
            isLoading = false;
            searchBtn.classList.remove("btn--loading");
            searchBtn.disabled = false;
        }
    }

    // ── Show hero / hide results ─────────────────────────────
    function showHero() {
        resultsArea.classList.add("hidden");
        heroSection.classList.remove("hidden");
        allJobs = [];
        searchInput.value = "";
        searchInput.focus();
    }

    // ── Event listeners ──────────────────────────────────────

    searchForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const query = searchInput.value.trim();
        if (query) searchJobs(query);
    });

    document.querySelectorAll(".hero__tag").forEach((tag) => {
        tag.addEventListener("click", () => {
            const query = tag.dataset.query;
            searchInput.value = query;
            searchJobs(query);
        });
    });

    newSearchBtn.addEventListener("click", showHero);

    retryBtn.addEventListener("click", () => {
        if (currentQuery) searchJobs(currentQuery);
    });

    let debounceTimer;
    filterInput.addEventListener("input", (e) => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            filterKeyword = e.target.value.trim();
            applyFilters();
        }, 250);
    });

    // ── Boot ─────────────────────────────────────────────────
    searchInput.focus();
})();
