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
    }

    const api = {
        WAITLIST_STORAGE_KEY: WAITLIST_STORAGE_KEY,
        SHOWCASE_SLIDES: SHOWCASE_SLIDES,
        validateWaitlistEmail: validateWaitlistEmail,
        normalizePlatform: normalizePlatform,
        buildWaitlistPayload: buildWaitlistPayload,
        getNextSlideIndex: getNextSlideIndex,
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
