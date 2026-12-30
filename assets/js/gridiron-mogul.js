// /assets/js/gridiron-mogul.js
// Interactive showcase gallery & launch waitlist controller for Gridiron Mogul

(function (global) {
    'use strict';

    const WAITLIST_STORAGE_KEY = 'terminal_gridiron_mogul_waitlist';

    const SHOWCASE_SLIDES = [
        {
            id: 'dashboard',
            tabLabel: 'Dashboard',
            eyebrow: 'FRONT-OFFICE COMMAND // EXECUTIVE DASHBOARD',
            title: 'Executive Franchise Dashboard',
            description: 'Monitor weekly win probability, 6-Book Master Ledger cash flow, salary cap headroom, and playoff seed projections from a single real-time command desk.',
            src: 'assets/gridiron-mogul/capsule-main.webp',
            alt: 'Gridiron Mogul Executive Franchise Dashboard Preview',
            metrics: ['32 Teams Live', 'Real-Time Cap Sheet', 'Weekly Schedule Sim']
        },
        {
            id: 'owners-suite',
            tabLabel: "Owner's Suite",
            eyebrow: "BOARDROOM POLITICS // OWNER'S SUITE",
            title: "Owner's Suite & Press Corps",
            description: 'Command Fan Pulse, Media Heat, Owner Approval, and Locker Room Chemistry through high-stakes press conferences, coordinator hires, and ownership mandates.',
            src: 'assets/gridiron-mogul/hero-skybox.webp',
            alt: "Gridiron Mogul Owner's Suite and Luxury Skybox Preview",
            metrics: ['4 Political Meters', 'Dynamic Press Corps', 'Coach Hot Seat']
        },
        {
            id: 'stadium-hq',
            tabLabel: 'Stadium & Practice HQ',
            eyebrow: 'VENUE EMPIRE // STADIUM & PRACTICE HQ',
            title: 'Stadium District & Practice HQ',
            description: 'Scale a 4-tier practice facility ladder, tune luxury suite pricing and concessions, manage stadium debt financing, and submit bids to host the Gridiron Bowl.',
            src: 'assets/gridiron-mogul/capsule-header.webp',
            alt: 'Gridiron Mogul Stadium and Practice HQ Preview',
            metrics: ['4-Tier Practice Ladder', 'Suite & Gate Yield', 'Gridiron Bowl Host Bid']
        },
        {
            id: 'draft-war-room',
            tabLabel: 'Draft & Free Agency',
            eyebrow: 'PERSONNEL DEPARTMENT // DRAFT WAR ROOM',
            title: '320-Prospect Scouting & 6-Stage War Room',
            description: 'Scout 320 prospects across all 11 position groups inside a 6-stage Draft War Room, structure incentive-laden deals, and engineer blockbuster trades.',
            src: 'assets/gridiron-mogul/war-room.webp',
            alt: 'Gridiron Mogul Draft War Room and Free Agency Preview',
            metrics: ['320 Prospects', '11 Position Groups', '6-Stage War Room']
        }
    ];

    const STEAM_STORE_URL = 'https://store.steampowered.com/app/5873880/Gridiron_Mogul/?utm_source=terminalsoftware&utm_medium=website&utm_campaign=gridiron_page';
    const STEAM_Q1_NEWS_URL = 'https://store.steampowered.com/news/app/5873880/view/392539724814748518';

    // =========================================================================
    // FOUR QUARTERS DEVELOPMENT SERIES — EASY WEEKLY UPDATE DATA
    // To publish Quarters 2–4: change `locked: false`, set `status` to
    // 'LIVE NOW • <DATE>', update `summary` and `sections`, and publish!
    // =========================================================================
    const GRIDIRON_DEV_DIARIES = [
        {
            id: 'q1',
            tabLabel: 'Q1: OPENING DRIVE',
            quarterLabel: 'QUARTER 01 // OPENING DRIVE',
            status: 'LIVE NOW • DEC 28, 2026',
            live: true,
            locked: false,
            title: "Who I Am, Why I Built Gridiron Mogul, Our $9.99 Promise & What's Coming in 2027",
            summary: 'Welcome to the kickoff of our weekly road-to-launch developer diary series leading directly into launch day on January 22, 2027.',
            sections: [
                {
                    eyebrow: '01 // PRICING INTEGRITY',
                    title: 'The $9.99 Anti-Cash-Grab Promise',
                    accent: 'emerald',
                    body: 'Flat $9.99 standalone for the complete 50-season game—zero microtransactions, zero pay-to-win packs, zero stamina timers, and free core updates throughout 2027.'
                },
                {
                    eyebrow: '02 // BUILD TRANSPARENCY',
                    title: 'Straight Talk on AI Tools',
                    accent: 'gold',
                    body: 'Built solo by Charles using AI tools to accelerate engineering and comic-noir artwork—with 100% deterministic local simulation math during gameplay and no generative AI running live in-game.'
                },
                {
                    eyebrow: '03 // EXECUTIVE SCOPE',
                    title: "Stepping Into the Owner's Chair",
                    accent: 'emerald',
                    body: 'Command a full 50-season dynasty arc spanning boardroom politics, practice HQ & stadium real estate upgrades, 6-Book Master Ledger accounting, salary cap dead-money math, and living-world media.'
                },
                {
                    eyebrow: '04 // LIVE PLAYTEST & 2027',
                    title: '2027 Roadmap & Live Steam Playtest',
                    accent: 'gold',
                    body: 'Post-launch 2027 roadmap updates are included free alongside optional Terminal AI / Bring Your Own API Key support—and you can jump into the Free Steam Playtest live right now.'
                }
            ],
            ctaPrimaryLabel: 'READ FULL POST ON STEAM ↗',
            ctaPrimaryUrl: STEAM_Q1_NEWS_URL,
            ctaSecondaryLabel: '★ WISHLIST & JOIN PLAYTEST',
            ctaSecondaryUrl: STEAM_STORE_URL
        },
        {
            id: 'q2',
            tabLabel: 'Q2: SECOND QUARTER',
            quarterLabel: 'QUARTER 02 // SECOND QUARTER',
            status: 'UPCOMING',
            live: false,
            locked: true,
            title: 'The 6-Stage Offseason, Hard Salary Cap Math & Trade AI',
            summary: 'A deep dive under the hood of dead-money acceleration, franchise tags, free-agency bidding wars, 320-prospect fog-of-war scouting, and AI trade valuation.',
            etaLabel: 'Scheduled Next • Road to Kickoff'
        },
        {
            id: 'q3',
            tabLabel: 'Q3: THIRD QUARTER',
            quarterLabel: 'QUARTER 03 // THIRD QUARTER',
            status: 'UPCOMING',
            live: false,
            locked: true,
            title: 'Sunday Matchday — Live GameCast, Luxury Box vs. Sideline Control & Broadcast Desk',
            summary: 'Inside our 1:1 Scoring Film Room, quarter-by-quarter win probability momentum, play-calling delegation modes, and the postgame Broadcast Desk.',
            etaLabel: 'Upcoming Deep Dive • January 2027'
        },
        {
            id: 'q4',
            tabLabel: 'Q4: FOURTH QUARTER',
            quarterLabel: 'QUARTER 04 // FOURTH QUARTER',
            status: 'UPCOMING',
            live: false,
            locked: true,
            title: '50-Season Dynasty Legacy, Our 2027 Roadmap & A Closer Look at Terminal AI',
            summary: 'Hall of Fame longevity tracking across 50 seasons, stadium district expansion, cross-platform cloud sync, and optional Bring-Your-Own-Key Terminal AI integration.',
            etaLabel: 'Pre-Launch Finale • January 2027'
        }
    ];

    function validateWaitlistEmail(rawEmail) {
        const email = String(rawEmail || '').trim().toLowerCase();
        if (!email) {
            return { valid: false, email: '', error: 'Please enter your email address to join the launch waitlist.' };
        }
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
        if (!emailRegex.test(email) || email.length > 254) {
            return { valid: false, email: email, error: 'Please enter a valid email address (for example, owner@franchise.com).' };
        }
        return { valid: true, email: email, error: '' };
    }

    function normalizePlatform(rawPlatform) {
        const clean = String(rawPlatform || 'PC / Mac (Steam)').trim();
        const allowed = [
            'PC / Mac (Steam)',
            'PC / Mac (itch.io)',
            'Web / PWA',
            'Android',
            'Apple / iOS'
        ];
        return allowed.indexOf(clean) !== -1 ? clean : 'PC / Mac (Steam)';
    }

    function buildWaitlistPayload(email, platform) {
        return {
            product: 'gridiron-mogul',
            email: String(email || '').trim().toLowerCase(),
            platform: normalizePlatform(platform),
            source: 'gridiron-mogul.html',
            submittedAt: new Date().toISOString()
        };
    }

    function getNextSlideIndex(currentIndex, delta, total) {
        const count = Math.max(1, Number(total) || SHOWCASE_SLIDES.length);
        const curr = Number.isFinite(Number(currentIndex)) ? Math.floor(Number(currentIndex)) : 0;
        const step = Number.isFinite(Number(delta)) ? Math.floor(Number(delta)) : 0;
        return ((curr + step) % count + count) % count;
    }

    async function submitWaitlistSignup(rawEmail, rawPlatform, storageOverride) {
        const check = validateWaitlistEmail(rawEmail);
        if (!check.valid) {
            return { ok: false, error: check.error, payload: null };
        }

        const payload = buildWaitlistPayload(check.email, rawPlatform);

        // TODO: Connect live Supabase table (`gridiron_mogul_waitlist`) or Formspree endpoint here:
        // Example Supabase insert:
        //   if (global.db && typeof global.db.from === 'function') {
        //       await global.db.from('gridiron_mogul_waitlist').insert([payload]);
        //   }
        // Example Formspree POST:
        //   await fetch('https://formspree.io/f/YOUR_FORM_ID', {
        //       method: 'POST',
        //       headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        //       body: JSON.stringify(payload)
        //   });

        const store = storageOverride || (typeof global.localStorage !== 'undefined' ? global.localStorage : null);
        if (store && typeof store.setItem === 'function') {
            try {
                store.setItem(WAITLIST_STORAGE_KEY, JSON.stringify(payload));
            } catch (e) {
                // ignore storage quota / private mode errors
            }
        }

        return { ok: true, error: '', payload: payload };
    }

    function readSavedWaitlist(storageOverride) {
        const store = storageOverride || (typeof global.localStorage !== 'undefined' ? global.localStorage : null);
        if (!store || typeof store.getItem !== 'function') return null;
        try {
            const raw = store.getItem(WAITLIST_STORAGE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (parsed && parsed.email) return parsed;
        } catch (e) {
            return null;
        }
        return null;
    }

    function initGridironMogulPage() {
        if (typeof document === 'undefined') return;

        // 1. Interactive Screenshot Gallery & Tabs
        let activeIdx = 0;
        const tabButtons = Array.from(document.querySelectorAll('[data-gm-slide-tab]'));
        const imgEl = document.getElementById('gm-gallery-image');
        const eyebrowEl = document.getElementById('gm-gallery-eyebrow');
        const titleEl = document.getElementById('gm-gallery-title');
        const descEl = document.getElementById('gm-gallery-desc');
        const metricsEl = document.getElementById('gm-gallery-metrics');
        const counterEl = document.getElementById('gm-gallery-counter');
        const prevBtn = document.getElementById('gm-gallery-prev');
        const nextBtn = document.getElementById('gm-gallery-next');

        function renderSlide(idx) {
            activeIdx = getNextSlideIndex(idx, 0, SHOWCASE_SLIDES.length);
            const slide = SHOWCASE_SLIDES[activeIdx];
            if (!slide) return;

            if (imgEl) {
                imgEl.style.opacity = '0.25';
                imgEl.src = slide.src;
                imgEl.alt = slide.alt;
                if (typeof global.requestAnimationFrame === 'function') {
                    global.requestAnimationFrame(function () {
                        imgEl.style.opacity = '1';
                    });
                } else {
                    imgEl.style.opacity = '1';
                }
            }
            if (eyebrowEl) eyebrowEl.textContent = slide.eyebrow;
            if (titleEl) titleEl.textContent = slide.title;
            if (descEl) descEl.textContent = slide.description;
            if (counterEl) {
                counterEl.textContent = '0' + (activeIdx + 1) + ' / 0' + SHOWCASE_SLIDES.length;
            }
            if (metricsEl) {
                metricsEl.innerHTML = slide.metrics.map(function (m, i) {
                    const sep = i > 0 ? '<span class="text-slate-600" aria-hidden="true">·</span>' : '';
                    return sep + '<span class="text-emerald-300/90">' + m + '</span>';
                }).join(' ');
            }

            tabButtons.forEach(function (btn) {
                const btnIdx = Number(btn.getAttribute('data-gm-slide-tab'));
                const isActive = btnIdx === activeIdx;
                btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
                if (isActive) {
                    btn.className = 'px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 shadow-[0_0_16px_rgba(16,185,129,0.2)]';
                } else {
                    btn.className = 'px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer bg-[#070B0E] text-slate-400 hover:text-white border border-white/10 hover:border-white/25';
                }
            });
        }

        tabButtons.forEach(function (btn) {
            btn.addEventListener('click', function () {
                renderSlide(Number(btn.getAttribute('data-gm-slide-tab')));
            });
        });

        if (prevBtn) {
            prevBtn.addEventListener('click', function () {
                renderSlide(getNextSlideIndex(activeIdx, -1, SHOWCASE_SLIDES.length));
            });
        }
        if (nextBtn) {
            nextBtn.addEventListener('click', function () {
                renderSlide(getNextSlideIndex(activeIdx, 1, SHOWCASE_SLIDES.length));
            });
        }

        renderSlide(0);

        // 2. Launch Waitlist Form
        const form = document.getElementById('gm-waitlist-form');
        const emailInput = document.getElementById('gm-waitlist-email');
        const platformSelect = document.getElementById('gm-waitlist-platform');
        const errorEl = document.getElementById('gm-waitlist-error');
        const successBox = document.getElementById('gm-waitlist-success');
        const confirmedEmailEl = document.getElementById('gm-waitlist-confirmed-email');
        const confirmedPlatformEl = document.getElementById('gm-waitlist-confirmed-platform');
        const resetBtn = document.getElementById('gm-waitlist-reset');

        function showConfirmation(payload) {
            if (!payload) return;
            if (form) form.classList.add('hidden');
            if (errorEl) {
                errorEl.textContent = '';
                errorEl.classList.add('hidden');
            }
            if (confirmedEmailEl) confirmedEmailEl.textContent = payload.email;
            if (confirmedPlatformEl) confirmedPlatformEl.textContent = payload.platform;
            if (successBox) successBox.classList.remove('hidden');
        }

        const existing = readSavedWaitlist();
        if (existing) {
            showConfirmation(existing);
        }

        if (form) {
            form.addEventListener('submit', async function (e) {
                e.preventDefault();
                const emailVal = emailInput ? emailInput.value : '';
                const platformVal = platformSelect ? platformSelect.value : 'Web / PWA';
                const result = await submitWaitlistSignup(emailVal, platformVal);

                if (!result.ok) {
                    if (errorEl) {
                        errorEl.textContent = result.error;
                        errorEl.classList.remove('hidden');
                    }
                    if (emailInput) emailInput.focus();
                    return;
                }

                showConfirmation(result.payload);
            });
        }

        if (resetBtn) {
            resetBtn.addEventListener('click', function () {
                try {
                    if (typeof global.localStorage !== 'undefined') {
                        global.localStorage.removeItem(WAITLIST_STORAGE_KEY);
                    }
                } catch (e) {
                    // ignore
                }
                if (successBox) successBox.classList.add('hidden');
                if (form) form.classList.remove('hidden');
                if (emailInput) {
                    emailInput.value = '';
                    emailInput.focus();
                }
            });
        }

        // 3. Four Quarters Development Series Tabs & Deep-Linking
        initDevDiarySection();
    }

    function escapeHtml(raw) {
        return String(raw || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function resolveInitialDiaryQuarter(searchStr, hashStr) {
        try {
            const params = new URLSearchParams(String(searchStr || ''));
            const qParam = String(params.get('diary') || '').trim().toLowerCase();
            if (['q1', 'q2', 'q3', 'q4'].indexOf(qParam) !== -1) {
                return { id: qParam, shouldScroll: true };
            }
        } catch (e) {
            // ignore URL parsing error
        }
        const hash = String(hashStr || '').trim().toLowerCase();
        const match = hash.match(/^#dev-diary-(q[1-4])$/);
        if (match) {
            return { id: match[1], shouldScroll: true };
        }
        return { id: 'q1', shouldScroll: hash === '#dev-diary' };
    }

    function initDevDiarySection() {
        if (typeof document === 'undefined') return;
        const tabBar = document.getElementById('gm-diary-tabs');
        const panelEl = document.getElementById('gm-diary-panel');
        const sectionEl = document.getElementById('dev-diary');
        if (!tabBar || !panelEl) return;

        let activeId = 'q1';

        function renderDiaryTabs() {
            tabBar.innerHTML = GRIDIRON_DEV_DIARIES.map(function (entry) {
                const isActive = entry.id === activeId;
                const badgeCls = entry.live
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                    : 'bg-white/5 text-slate-400 border-white/10';
                const btnCls = isActive
                    ? 'bg-emerald-500/15 border-emerald-400/65 text-white shadow-[0_0_20px_rgba(16,185,129,0.2)]'
                    : 'bg-[#05080A]/85 hover:bg-white/5 border-white/10 hover:border-white/25 text-slate-300';
                return (
                    '<button type="button" role="tab" id="gm-diary-tab-' + escapeHtml(entry.id) + '" ' +
                    'aria-selected="' + (isActive ? 'true' : 'false') + '" ' +
                    'data-gm-diary-tab="' + escapeHtml(entry.id) + '" ' +
                    'class="text-left p-3.5 sm:p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-2 ' + btnCls + '">' +
                        '<div class="flex items-center justify-between gap-2 w-full">' +
                            '<span class="font-mono text-[10px] font-black uppercase tracking-widest ' + (isActive ? 'text-emerald-300' : 'text-goldMogul') + '">' + escapeHtml(entry.tabLabel) + '</span>' +
                            '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-mono text-[9px] font-bold uppercase tracking-wider whitespace-nowrap ' + badgeCls + '">' +
                                (entry.live ? '<span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>' : '🔒 ') +
                                escapeHtml(entry.live ? 'LIVE NOW' : 'UPCOMING') +
                            '</span>' +
                        '</div>' +
                        '<p class="font-heading text-xs sm:text-[13px] font-bold leading-snug line-clamp-2 ' + (isActive ? 'text-white' : 'text-slate-300') + '">' +
                            escapeHtml(entry.title) +
                        '</p>' +
                    '</button>'
                );
            }).join('');

            Array.from(tabBar.querySelectorAll('[data-gm-diary-tab]')).forEach(function (btn) {
                btn.addEventListener('click', function () {
                    const id = btn.getAttribute('data-gm-diary-tab');
                    selectQuarter(id, true);
                });
            });
        }

        function renderDiaryPanel() {
            const entry = GRIDIRON_DEV_DIARIES.find(function (item) {
                return item.id === activeId;
            }) || GRIDIRON_DEV_DIARIES[0];
            if (!entry) return;

            const statusBadge = entry.live
                ? '<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/50 text-emerald-300 font-mono text-[10px] font-black uppercase tracking-widest whitespace-nowrap"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>' + escapeHtml(entry.status) + '</span>'
                : '<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-goldMogul/15 border border-goldMogul/45 text-goldMogul font-mono text-[10px] font-black uppercase tracking-widest whitespace-nowrap">🔒 ' + escapeHtml(entry.status) + '</span>';

            if (entry.locked) {
                panelEl.innerHTML =
                    '<div class="p-6 sm:p-8 lg:p-10 space-y-6">' +
                        '<div class="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">' +
                            '<div>' +
                                '<p class="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-goldMogul mb-1.5">' + escapeHtml(entry.quarterLabel) + '</p>' +
                                '<h3 class="font-heading text-2xl sm:text-3xl font-black text-white tracking-tight leading-snug">' + escapeHtml(entry.title) + '</h3>' +
                            '</div>' +
                            statusBadge +
                        '</div>' +
                        '<div class="rounded-2xl bg-[#05080A]/80 border border-dashed border-goldMogul/35 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">' +
                            '<div class="space-y-2 max-w-2xl">' +
                                '<p class="font-mono text-[10px] font-bold uppercase tracking-widest text-slate-400">' + escapeHtml(entry.etaLabel || 'Upcoming Dispatches') + '</p>' +
                                '<p class="text-sm sm:text-base text-slate-300 leading-relaxed">' + escapeHtml(entry.summary) + '</p>' +
                            '</div>' +
                            '<div class="flex flex-wrap items-center gap-3 shrink-0">' +
                                '<a href="' + STEAM_STORE_URL + '" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emeraldMogul hover:bg-emerald-400 text-[#05080A] font-heading font-black text-xs uppercase tracking-wider transition-all shadow-[0_0_24px_rgba(16,185,129,0.25)] whitespace-nowrap">★ WISHLIST FOR UPDATES</a>' +
                                '<a href="#waitlist" class="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/15 font-mono text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap">JOIN LAUNCH ALERT →</a>' +
                            '</div>' +
                        '</div>' +
                    '</div>';
                return;
            }

            const sectionsHtml = (entry.sections || []).map(function (sec) {
                const isGold = sec.accent === 'gold';
                const borderCls = isGold ? 'border-goldMogul/30 hover:border-goldMogul/55' : 'border-emeraldMogul/30 hover:border-emeraldMogul/55';
                const eyeCls = isGold ? 'text-goldMogul' : 'text-emerald-400';
                return (
                    '<div class="rounded-2xl bg-[#05080A]/80 border ' + borderCls + ' p-5 sm:p-6 transition-colors">' +
                        '<p class="font-mono text-[10px] font-bold uppercase tracking-[0.18em] ' + eyeCls + ' mb-1.5">' + escapeHtml(sec.eyebrow) + '</p>' +
                        '<h4 class="font-heading text-base sm:text-lg font-black text-white tracking-tight mb-2">' + escapeHtml(sec.title) + '</h4>' +
                        '<p class="text-sm text-slate-300 leading-relaxed">' + escapeHtml(sec.body) + '</p>' +
                    '</div>'
                );
            }).join('');

            panelEl.innerHTML =
                '<div class="p-6 sm:p-8 lg:p-10 space-y-6">' +
                    '<div class="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">' +
                        '<div class="max-w-3xl">' +
                            '<p class="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-400 mb-2">' + escapeHtml(entry.quarterLabel) + '</p>' +
                            '<h3 class="font-heading text-2xl sm:text-3xl font-black text-white tracking-tight leading-snug mb-2.5">' + escapeHtml(entry.title) + '</h3>' +
                            '<p class="text-sm sm:text-base text-slate-300 leading-relaxed">' + escapeHtml(entry.summary) + '</p>' +
                        '</div>' +
                        statusBadge +
                    '</div>' +
                    '<div class="grid grid-cols-1 md:grid-cols-2 gap-4">' +
                        sectionsHtml +
                    '</div>' +
                    '<div class="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">' +
                        '<span class="font-mono text-[11px] text-slate-400">Posted by <strong class="text-white">Charles · Terminal Software</strong></span>' +
                        '<div class="flex flex-wrap items-center gap-3">' +
                            '<a href="' + escapeHtml(entry.ctaPrimaryUrl) + '" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#05080A] hover:bg-white/10 text-goldMogul hover:text-amber-300 border border-goldMogul/45 font-mono text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap">' + escapeHtml(entry.ctaPrimaryLabel) + '</a>' +
                            '<a href="' + escapeHtml(entry.ctaSecondaryUrl) + '" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emeraldMogul hover:bg-emerald-400 text-[#05080A] font-heading font-black text-xs uppercase tracking-wider transition-all shadow-[0_0_24px_rgba(16,185,129,0.3)] whitespace-nowrap">' + escapeHtml(entry.ctaSecondaryLabel) + '</a>' +
                        '</div>' +
                    '</div>' +
                '</div>';
        }

        function selectQuarter(quarterId, updateUrl) {
            const exists = GRIDIRON_DEV_DIARIES.some(function (item) {
                return item.id === quarterId;
            });
            activeId = exists ? quarterId : 'q1';
            renderDiaryTabs();
            renderDiaryPanel();
            if (updateUrl && typeof global.history !== 'undefined' && typeof global.history.replaceState === 'function') {
                try {
                    const url = new URL(global.location.href);
                    url.searchParams.set('diary', activeId);
                    url.hash = 'dev-diary';
                    global.history.replaceState(null, '', url.toString());
                } catch (e) {
                    // ignore
                }
            }
        }

        const initial = resolveInitialDiaryQuarter(
            typeof global.location !== 'undefined' ? global.location.search : '',
            typeof global.location !== 'undefined' ? global.location.hash : ''
        );
        selectQuarter(initial.id, false);

        if (initial.shouldScroll && sectionEl && typeof sectionEl.scrollIntoView === 'function') {
            setTimeout(function () {
                sectionEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 120);
        }
    }

    const api = {
        WAITLIST_STORAGE_KEY: WAITLIST_STORAGE_KEY,
        STEAM_STORE_URL: STEAM_STORE_URL,
        STEAM_Q1_NEWS_URL: STEAM_Q1_NEWS_URL,
        SHOWCASE_SLIDES: SHOWCASE_SLIDES,
        GRIDIRON_DEV_DIARIES: GRIDIRON_DEV_DIARIES,
        validateWaitlistEmail: validateWaitlistEmail,
        normalizePlatform: normalizePlatform,
        buildWaitlistPayload: buildWaitlistPayload,
        getNextSlideIndex: getNextSlideIndex,
        resolveInitialDiaryQuarter: resolveInitialDiaryQuarter,
        submitWaitlistSignup: submitWaitlistSignup,
        readSavedWaitlist: readSavedWaitlist,
        initGridironMogulPage: initGridironMogulPage
    };

    if (typeof global !== 'undefined') {
        global.GridironMogulPage = api;
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
