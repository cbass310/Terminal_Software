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
    const STEAM_DEV_DIARY_Q1_URL = 'https://store.steampowered.com/app/5873880/Gridiron_Mogul/?utm_source=terminalsoftware&utm_medium=dev_diary_q1';
    const STEAM_HUB_DISCUSSIONS_URL = 'https://steamcommunity.com/app/5873880/discussions/';

    // =========================================================================
    // FOUR QUARTERS DEVELOPMENT SERIES — EASY WEEKLY UPDATE DATA
    // To publish Quarters 2–4: change `locked: false`, set `status` to
    // 'LIVE • <DATE>', add `bannerImage` / `openingHook` / `articleBlocks`,
    // and push live!
    // =========================================================================
    const GRIDIRON_DEV_DIARIES = [
        {
            id: 'q1',
            tabLabel: 'Q1: OPENING DRIVE',
            tabBadge: 'LIVE',
            quarterLabel: 'QUARTER 01 // OPENING DRIVE',
            dateLabel: 'DEC 29, 2026',
            status: 'LIVE • DEC 29, 2026',
            live: true,
            locked: false,
            bannerImage: 'assets/img/dev-diary-q1.jpg',
            bannerAlt: 'Gridiron Mogul — Quarter 1: Opening Drive Developer Diary Banner',
            title: 'Quarter 1: Opening Drive',
            openingHook: [
                "Hey everyone—we are less than four weeks away from January 22, 2027, when Gridiron Mogul launches v1.0 across PC & Mac (Steam & itch.io), Web PWA, Android, and Apple / iOS. Leading up to kickoff, I'm running a Four Quarters Development Series breaking down the game under the hood each week before launch day.",
                'Welcome to Quarter 1: Opening Drive.'
            ],
            articleBlocks: [
                {
                    heading: "Who's Building This (And What I Learned Getting Here)",
                    paragraphs: [
                        "I'm Charles, the solo developer behind Terminal Software. I originally founded Terminal Software as a software and AI studio to build out my engineering portfolio and take on contracting work, while chasing a lifelong goal of making the kinds of deep sports management sims I grew up losing entire weekends to.",
                        "Back in April, I shipped my first game, Squared Circle Tycoon, to mixed reviews. I'm not going to hide from that—it was a huge, humbling learning experience. I kept supporting and updating it instead of walking away, and every piece of honest feedback players gave me on depth, UI polish, balance, and quality assurance went straight into the notebook.",
                        "Over the last several months, I poured every one of those lessons into Gridiron Mogul. Modern football games have drifted toward card packs, battle passes, and yearly full-price reskins, leaving front-office and ownership diehards as an afterthought. I built Gridiron Mogul—and put it through months of 50-season stress testing and a public Steam Playtest before launch—to put the entire league back in your hands, from the Owner's Chair all the way down to the sideline."
                    ]
                },
                {
                    heading: 'The $9.99 Anti-Cash-Grab Promise',
                    bullets: [
                        { lead: '', text: 'Flat $9.99 USD standalone for the complete 50-season game across PC & Mac (Steam & itch.io), Web PWA, Android, and Apple / iOS.' },
                        { lead: '', text: 'Zero microtransactions. Zero card packs. Zero pay-to-win.' },
                        { lead: '', text: 'No yearly $25 roster sequels. Core gameplay, simulation, and football-calendar updates throughout 2027 are 100% free for everyone who owns v1.0.' }
                    ]
                },
                {
                    heading: 'Straight Talk on AI Tools',
                    paragraphs: [
                        "Let's get one more thing out in the open right away: I built Gridiron Mogul as a solo developer using AI tools to help accelerate the coding, artwork, and production so I could bring a much bigger experience to life.",
                        "I know AI is a tricky subject across gaming communities, and I respect anyone who feels strongly about it. What I want to be clear about is that this isn't a throwaway prompt or a low-effort template—every football rule, salary cap system, offseason stage, and boardroom mechanic reflects my own vision for what a great franchise sim should be, backed by months of hands-on iteration, 50-season stress testing, and live playtesting. Using modern tools is simply what allows one person to build a sim of this scope and offer it for $9.99 with free updates.",
                        "I'm not asking for blind trust—just a fair shot. Jump into the free Playtest, put the football logic and front-office depth through the wringer, and judge the game strictly on what's in front of you."
                    ]
                },
                {
                    heading: "Stepping Into the Owner's Chair",
                    paragraphs: [
                        'Most football sims stop at the General Manager\'s desk. In Gridiron Mogul, you own the entire franchise across a 50-season dynasty arc:'
                    ],
                    bullets: [
                        { lead: 'Boardroom & Front Office:', text: 'Manage real hard-cap math (including dead money and contract incentives), hire and fire your GM, Head Coach, and coordinators, negotiate sponsorships, lobby City Hall on stadium deals, and vote at the annual Owners Summit.' },
                        { lead: 'Play Your Way:', text: 'Built in a bold comic-noir graphic novel style with full Dark & Light modes, plus toggleable 0–99 ratings, Tier Medals, or Fog of War scouting depending on how hardcore you want your league.' },
                        { lead: 'Built for the Long Haul:', text: 'Stress-tested across 50-season dynasties so cap economics, AI roster compliance, and career stats hold up in Year 35 just as cleanly as they do in Week 1.' }
                    ]
                },
                {
                    heading: 'Our 2027 Roadmap, Terminal AI & Bring Your Own API Key',
                    paragraphs: [
                        "January 22 is kickoff, not the finish line. Throughout 2027, Gridiron Mogul will evolve alongside the real football calendar—rolling out free core updates synced to Free Agency, the Draft, Training Camp, and a major summer surprise we're keeping under wraps until August.",
                        "Alongside those free updates, we're pushing into live, context-aware AI integration that reacts dynamically to your exact roster, rivalries, contract holdouts, media firestorms, and multi-decade league history—breaking past the repetitive static templates that hit most sports sims by Season 4.",
                        'Three completely transparent ways to play:'
                    ],
                    ordered: [
                        { lead: '100% Standalone ($9.99, zero recurring fees):', text: 'Play the complete 50-season game locally out of the box with all free 2027 core updates—no subscription or AI key ever required.' },
                        { lead: 'Bring Your Own API Key (BYOK):', text: 'Plug in your own AI API key directly and tap into live AI-powered dynasty depth without paying Terminal Software a dime in subscription fees.' },
                        { lead: 'Optional Terminal AI Subscription:', text: "If you don't want to manage your own API keys, our optional Terminal AI pass gives you plug-and-play cloud firepower—priced purely to cover live server compute, never pay-to-win." }
                    ]
                },
                {
                    heading: 'The Steam Playtest Is Live Right Now',
                    paragraphs: [
                        'Nothing beats franchise-mode veterans trying to break the cap rules, fleece the Trade AI, and push live GameCast to its limits.'
                    ],
                    ordered: [
                        { lead: '', text: 'Hit ', boldMid: 'Request Access', after: ' on the Steam store page.' },
                        { lead: '', text: 'Bring up to 3 Steam friends using your Playtest invites.' },
                        { lead: '', text: 'Drop your honest feedback, balance critiques, and bug catches on the Steam Community Hub, X, or Facebook—every catch goes straight into pre-launch patches before January 22.' }
                    ]
                },
                {
                    heading: 'Coming Up in the Four Quarters Series',
                    bullets: [
                        { lead: 'Quarter 2:', text: 'The 6-Stage Offseason, Hard Salary Cap Math & Trade AI' },
                        { lead: 'Quarter 3:', text: 'Sunday Matchday — Live GameCast, Luxury Box vs. Sideline Control & Broadcast Desk' },
                        { lead: 'Quarter 4:', text: '50-Season Dynasty Legacy, Our 2027 Roadmap & A Closer Look at Terminal AI' }
                    ],
                    signoff: [
                        'Thanks for giving it a look—jump into the Playtest and tell me what breaks.',
                        '— Charles, Terminal Software'
                    ]
                }
            ],
            ctaPrimaryLabel: '★ WISHLIST & JOIN PLAYTEST ON STEAM',
            ctaPrimaryUrl: STEAM_DEV_DIARY_Q1_URL,
            ctaSecondaryLabel: 'JOIN DISCUSSION ON STEAM HUB ↗',
            ctaSecondaryUrl: STEAM_HUB_DISCUSSIONS_URL
        },
        {
            id: 'q2',
            tabLabel: 'Q2: SECOND QUARTER',
            tabBadge: 'UPCOMING',
            quarterLabel: 'QUARTER 02 // SECOND QUARTER',
            dateLabel: 'UPCOMING',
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
            tabBadge: 'UPCOMING',
            quarterLabel: 'QUARTER 03 // THIRD QUARTER',
            dateLabel: 'UPCOMING',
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
            tabBadge: 'UPCOMING',
            quarterLabel: 'QUARTER 04 // FOURTH QUARTER',
            dateLabel: 'UPCOMING',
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
                return { id: qParam, shouldScroll: true, autoExpand: qParam === 'q1' };
            }
        } catch (e) {
            // ignore URL parsing error
        }
        const hash = String(hashStr || '').trim().toLowerCase();
        const match = hash.match(/^#dev-diary-(q[1-4])$/);
        if (match) {
            return { id: match[1], shouldScroll: true, autoExpand: match[1] === 'q1' };
        }
        return { id: 'q1', shouldScroll: hash === '#dev-diary', autoExpand: false };
    }

    function renderArticleBlocks(blocks) {
        return (blocks || []).map(function (block) {
            let html = '<div class="space-y-3">';
            if (block.heading) {
                html += '<h4 class="font-heading text-lg sm:text-xl font-black text-white tracking-tight border-l-2 border-emeraldMogul pl-3.5">' + escapeHtml(block.heading) + '</h4>';
            }
            if (Array.isArray(block.paragraphs)) {
                html += block.paragraphs.map(function (p) {
                    return '<p class="text-sm sm:text-[15px] text-slate-300 leading-relaxed">' + escapeHtml(p) + '</p>';
                }).join('');
            }
            if (Array.isArray(block.bullets)) {
                html += '<ul class="space-y-2.5 pl-1">' + block.bullets.map(function (item) {
                    const leadHtml = item.lead ? '<strong class="text-white font-bold">' + escapeHtml(item.lead) + '</strong> ' : '';
                    return (
                        '<li class="flex items-start gap-2.5 text-sm sm:text-[15px] text-slate-300 leading-relaxed">' +
                            '<span class="text-emerald-400 font-mono font-bold mt-0.5 shrink-0">▸</span>' +
                            '<span>' + leadHtml + escapeHtml(item.text) + '</span>' +
                        '</li>'
                    );
                }).join('') + '</ul>';
            }
            if (Array.isArray(block.ordered)) {
                html += '<ol class="space-y-2.5 pl-1">' + block.ordered.map(function (item, idx) {
                    const leadHtml = item.lead ? '<strong class="text-white font-bold">' + escapeHtml(item.lead) + '</strong> ' : '';
                    const bodyHtml = item.boldMid
                        ? escapeHtml(item.text) + '<strong class="text-white font-bold">' + escapeHtml(item.boldMid) + '</strong>' + escapeHtml(item.after || '')
                        : escapeHtml(item.text);
                    return (
                        '<li class="flex items-start gap-2.5 text-sm sm:text-[15px] text-slate-300 leading-relaxed">' +
                            '<span class="font-mono text-xs font-black text-goldMogul mt-1 shrink-0">' + (idx + 1) + '.</span>' +
                            '<span>' + leadHtml + bodyHtml + '</span>' +
                        '</li>'
                    );
                }).join('') + '</ol>';
            }
            if (Array.isArray(block.signoff)) {
                html += '<div class="pt-3 border-t border-white/10 space-y-1 font-mono text-xs sm:text-sm text-slate-200">' +
                    block.signoff.map(function (line, i) {
                        return '<p class="' + (i === 1 ? 'text-goldMogul font-bold' : 'text-slate-300') + '">' + escapeHtml(line) + '</p>';
                    }).join('') +
                '</div>';
            }
            html += '</div>';
            return html;
        }).join('');
    }

    function initDevDiarySection() {
        if (typeof document === 'undefined') return;
        const tabBar = document.getElementById('gm-diary-tabs');
        const panelEl = document.getElementById('gm-diary-panel');
        const sectionEl = document.getElementById('dev-diary');
        if (!tabBar || !panelEl) return;

        let activeId = 'q1';
        let isExpanded = false;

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
                                (entry.live ? '<span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>' : '') +
                                '[' + escapeHtml(entry.tabBadge || (entry.live ? 'LIVE' : 'UPCOMING')) + ']' +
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
                    selectQuarter(id, true, false);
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

            const bannerHtml = entry.bannerImage
                ? '<div class="rounded-xl overflow-hidden border border-white/10 bg-[#05080A] mb-6">' +
                      '<img src="' + escapeHtml(entry.bannerImage) + '" alt="' + escapeHtml(entry.bannerAlt || entry.title) + '" class="w-full rounded-xl aspect-video object-cover" onerror="this.parentElement.style.display=\'none\'">' +
                  '</div>'
                : '';

            const hookHtml = (entry.openingHook || []).map(function (p) {
                return '<p class="text-sm sm:text-base text-slate-200 leading-relaxed">' + escapeHtml(p) + '</p>';
            }).join('');

            const bodyHtml = renderArticleBlocks(entry.articleBlocks);
            const expandLabel = isExpanded ? 'COLLAPSE QUARTER 1 DIARY ↑' : 'READ FULL QUARTER 1 DIARY ↓';

            panelEl.innerHTML =
                '<div class="p-6 sm:p-8 lg:p-10">' +
                    bannerHtml +
                    '<div class="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5 mb-5">' +
                        '<div class="max-w-3xl">' +
                            '<div class="flex flex-wrap items-center gap-2.5 mb-2">' +
                                '<span class="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-400">' + escapeHtml(entry.quarterLabel) + '</span>' +
                                '<span class="text-slate-600" aria-hidden="true">•</span>' +
                                '<span class="font-mono text-[11px] font-bold uppercase tracking-widest text-goldMogul">' + escapeHtml(entry.dateLabel) + '</span>' +
                            '</div>' +
                            '<h3 class="font-heading text-2xl sm:text-3xl font-black text-white tracking-tight leading-snug">' + escapeHtml(entry.title) + '</h3>' +
                        '</div>' +
                        statusBadge +
                    '</div>' +
                    '<div class="space-y-4 mb-6">' +
                        hookHtml +
                    '</div>' +
                    '<div class="flex flex-wrap items-center gap-3">' +
                        '<button type="button" id="gm-diary-expand-btn" aria-expanded="' + (isExpanded ? 'true' : 'false') + '" aria-controls="gm-diary-q1-body" class="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-400/50 font-mono text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap">' +
                            escapeHtml(expandLabel) +
                        '</button>' +
                    '</div>' +
                    '<div id="gm-diary-q1-body" class="' + (isExpanded ? 'mt-8 pt-8 border-t border-white/10 space-y-7' : 'hidden mt-8 pt-8 border-t border-white/10 space-y-7') + '">' +
                        bodyHtml +
                        '<div class="pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">' +
                            '<a href="' + escapeHtml(entry.ctaPrimaryUrl) + '" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-emeraldMogul hover:bg-emerald-400 text-[#05080A] font-heading font-black text-xs uppercase tracking-wider transition-all shadow-[0_0_24px_rgba(16,185,129,0.3)] whitespace-nowrap">' + escapeHtml(entry.ctaPrimaryLabel) + '</a>' +
                            '<a href="' + escapeHtml(entry.ctaSecondaryUrl) + '" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#05080A] hover:bg-white/10 text-goldMogul hover:text-amber-300 border border-goldMogul/45 font-mono text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap">' + escapeHtml(entry.ctaSecondaryLabel) + '</a>' +
                        '</div>' +
                    '</div>' +
                '</div>';

            const expandBtn = document.getElementById('gm-diary-expand-btn');
            const bodyContainer = document.getElementById('gm-diary-q1-body');
            if (expandBtn && bodyContainer) {
                expandBtn.addEventListener('click', function () {
                    isExpanded = !isExpanded;
                    expandBtn.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
                    expandBtn.textContent = isExpanded ? 'COLLAPSE QUARTER 1 DIARY ↑' : 'READ FULL QUARTER 1 DIARY ↓';
                    if (isExpanded) {
                        bodyContainer.classList.remove('hidden');
                    } else {
                        bodyContainer.classList.add('hidden');
                    }
                });
            }
        }

        function selectQuarter(quarterId, updateUrl, expandQ1) {
            const exists = GRIDIRON_DEV_DIARIES.some(function (item) {
                return item.id === quarterId;
            });
            activeId = exists ? quarterId : 'q1';
            if (typeof expandQ1 === 'boolean') {
                isExpanded = expandQ1;
            }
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
        selectQuarter(initial.id, false, initial.autoExpand);

        if (initial.shouldScroll && sectionEl && typeof sectionEl.scrollIntoView === 'function') {
            setTimeout(function () {
                sectionEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 120);
        }
    }

    const api = {
        WAITLIST_STORAGE_KEY: WAITLIST_STORAGE_KEY,
        STEAM_STORE_URL: STEAM_STORE_URL,
        STEAM_DEV_DIARY_Q1_URL: STEAM_DEV_DIARY_Q1_URL,
        STEAM_HUB_DISCUSSIONS_URL: STEAM_HUB_DISCUSSIONS_URL,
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
