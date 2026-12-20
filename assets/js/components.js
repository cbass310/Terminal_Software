/**
 * Terminal Software Global Components
 * Manages Navbar, Unified Compliance Footer, GEO Schema Injection, and Terminal AI Copilot
 */

const TERMINAL_GAME_SUBDIRS = [
    '/gridiron/', '/hardwood/', '/baseball/', '/hockey/', '/nascar/', '/sportsbook/',
    '/poker/', '/blackjack/', '/solitaire/', '/freecell/', '/lastcard/', '/sudoku/',
    '/Terminal_Tetris/', '/chess/', '/checkers/', '/yatzy/', '/shut-the-box/'
];

// Guard against noisy third-party browser extension errors (e.g., MetaMask inpage.js
// failing to connect inside embedded previews) without hiding genuine app errors.
function isThirdPartyExtensionError(errOrEvent) {
    if (!errOrEvent) return false;
    const reason = errOrEvent.reason || errOrEvent.error || errOrEvent;
    const filename = String(errOrEvent.filename || '');
    const message = String(
        (reason && typeof reason === 'object' ? reason.message : reason) ||
        errOrEvent.message ||
        ''
    );
    const stack = String((reason && typeof reason === 'object' ? reason.stack : '') || '');
    const combined = `${filename}\n${message}\n${stack}`;
    if (/(?:chrome-extension|moz-extension|safari-extension|safari-web-extension):\/\//i.test(combined)) {
        return true;
    }
    if (/failed to connect to metamask/i.test(combined)) {
        return true;
    }
    return false;
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function' && !window.__terminalExtErrorGuardAttached) {
    window.__terminalExtErrorGuardAttached = true;
    window.addEventListener('unhandledrejection', (event) => {
        if (isThirdPartyExtensionError(event)) {
            if (typeof event.preventDefault === 'function') event.preventDefault();
            if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
        }
    }, true);
    window.addEventListener('error', (event) => {
        if (isThirdPartyExtensionError(event)) {
            if (typeof event.preventDefault === 'function') event.preventDefault();
            if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
        }
    }, true);
}

const STRIPE_OPERATOR_LINK = "https://buy.stripe.com/eVqbJ21EV5wj29qajg7kc02";
const TERMINAL_AI_API_BASE = "https://api.terminalsoftware.online";
const TERMINAL_GUEST_QUOTA_KEY = "terminal_guest_queries";
const TERMINAL_FREE_QUERY_LIMIT = 3;
const TERMINAL_OPERATOR_QUERY_LIMIT = 100;

function buildStripeCheckoutUrl(email) {
    const cleanEmail = typeof email === 'string' ? email.trim() : '';
    return cleanEmail
        ? `${STRIPE_OPERATOR_LINK}?prefilled_email=${encodeURIComponent(cleanEmail)}&client_reference_id=${encodeURIComponent(cleanEmail.toLowerCase())}`
        : STRIPE_OPERATOR_LINK;
}

const TerminalAiBilling = {
    STRIPE_OPERATOR_LINK,
    API_BASE: TERMINAL_AI_API_BASE,
    GUEST_STORAGE_KEY: TERMINAL_GUEST_QUOTA_KEY,
    FREE_LIMIT: TERMINAL_FREE_QUERY_LIMIT,
    OPERATOR_LIMIT: TERMINAL_OPERATOR_QUERY_LIMIT,
    buildStripeCheckoutUrl,

    getGuestQueriesUsed(storage) {
        const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
        if (!store) return 0;
        try {
            const raw = store.getItem(TERMINAL_GUEST_QUOTA_KEY);
            if (!raw) return 0;
            const trimmed = String(raw).trim();
            if (/^\d+$/.test(trimmed)) {
                return Math.max(0, parseInt(trimmed, 10));
            }
            const parsed = JSON.parse(trimmed);
            if (typeof parsed === 'number' && Number.isFinite(parsed)) {
                return Math.max(0, Math.floor(parsed));
            }
            if (parsed && typeof parsed.count === 'number' && Number.isFinite(parsed.count)) {
                return Math.max(0, Math.floor(parsed.count));
            }
        } catch (e) {}
        return 0;
    },

    incrementGuestQueriesUsed(storage) {
        const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
        const next = this.getGuestQueriesUsed(store) + 1;
        if (store) {
            try {
                store.setItem(TERMINAL_GUEST_QUOTA_KEY, String(next));
            } catch (e) {}
        }
        return next;
    },

    getGuestQuotaState(storage) {
        const used = this.getGuestQueriesUsed(storage);
        const remaining = Math.max(0, TERMINAL_FREE_QUERY_LIMIT - used);
        return {
            isOperator: false,
            isSignedIn: false,
            tier: 'free',
            remaining,
            limit: TERMINAL_FREE_QUERY_LIMIT,
            used: Math.min(TERMINAL_FREE_QUERY_LIMIT, used),
            email: null
        };
    },

    parseQuotaSnapshot(payload, fallback) {
        const base = fallback || {
            isOperator: false,
            isSignedIn: true,
            tier: 'free',
            remaining: TERMINAL_FREE_QUERY_LIMIT,
            limit: TERMINAL_FREE_QUERY_LIMIT,
            used: 0,
            email: null
        };
        const q = (payload && typeof payload === 'object' && payload.quota && typeof payload.quota === 'object')
            ? payload.quota
            : (payload && typeof payload === 'object' ? payload : null);

        if (!q) return { ...base };

        const rawTier = String(
            q.tier ?? q.plan ?? q.plan_tier ?? q.subscription_tier ?? q.status_tier ?? ''
        ).toLowerCase();

        const rawLimit = Number(
            q.limit ?? q.monthly_limit ?? q.max_queries ?? q.quota_limit ?? q.total
        );
        const hasValidLimit = Number.isFinite(rawLimit) && rawLimit > 0;

        const isOperator = Boolean(
            q.is_operator === true ||
            q.is_pro === true ||
            q.is_paid === true ||
            q.subscribed === true ||
            q.active_subscription === true ||
            rawTier.includes('operator') ||
            rawTier.includes('pro') ||
            rawTier.includes('paid') ||
            rawTier.includes('architect') ||
            (hasValidLimit && rawLimit >= TERMINAL_OPERATOR_QUERY_LIMIT)
        );

        const limit = hasValidLimit
            ? Math.floor(rawLimit)
            : (isOperator ? TERMINAL_OPERATOR_QUERY_LIMIT : TERMINAL_FREE_QUERY_LIMIT);

        const rawRemaining = Number(
            q.remaining ?? q.remaining_queries ?? q.queries_remaining ?? q.left
        );
        const rawUsed = Number(
            q.used ?? q.queries_used ?? q.count
        );

        let remaining;
        if (Number.isFinite(rawRemaining)) {
            remaining = Math.max(0, Math.min(limit, Math.floor(rawRemaining)));
        } else if (Number.isFinite(rawUsed)) {
            remaining = Math.max(0, Math.min(limit, limit - Math.floor(rawUsed)));
        } else {
            remaining = Math.max(0, Math.min(limit, typeof base.remaining === 'number' ? base.remaining : limit));
        }

        const used = Math.max(0, limit - remaining);

        return {
            isOperator,
            isSignedIn: base.isSignedIn !== false,
            tier: isOperator ? 'operator' : 'free',
            remaining,
            limit,
            used,
            email: base.email || (typeof q.email === 'string' ? q.email : null)
        };
    },

    formatQuotaPillState(state) {
        const s = state || this.getGuestQuotaState();
        const isOperator = Boolean(s.isOperator);
        const limit = Number.isFinite(Number(s.limit)) && Number(s.limit) > 0
            ? Math.floor(Number(s.limit))
            : (isOperator ? TERMINAL_OPERATOR_QUERY_LIMIT : TERMINAL_FREE_QUERY_LIMIT);
        const remaining = Number.isFinite(Number(s.remaining))
            ? Math.max(0, Math.min(limit, Math.floor(Number(s.remaining))))
            : 0;

        if (isOperator) {
            return {
                text: `⚡ OPERATOR PRO • ${remaining} / ${limit} QUERIES LEFT`,
                showUpgradeBtn: false,
                variant: remaining === 0 ? 'exhausted' : 'operator',
                checkoutUrl: buildStripeCheckoutUrl(s.email)
            };
        }
        return {
            text: `⚡ FREE TIER • ${remaining} / ${limit} QUERIES LEFT`,
            showUpgradeBtn: true,
            variant: remaining === 0 ? 'exhausted' : 'free',
            checkoutUrl: buildStripeCheckoutUrl(s.email)
        };
    },

    buildPaywallCardData(state) {
        const s = state || this.getGuestQuotaState();
        const isOperator = Boolean(s.isOperator);
        const isSignedIn = Boolean(s.isSignedIn);
        const limit = Number.isFinite(Number(s.limit)) && Number(s.limit) > 0
            ? Math.floor(Number(s.limit))
            : (isOperator ? TERMINAL_OPERATOR_QUERY_LIMIT : TERMINAL_FREE_QUERY_LIMIT);

        return {
            headline: isOperator ? 'MONTHLY QUOTA REACHED' : 'FREE TEASER QUERIES EXHAUSTED',
            copy: 'Unlock 100 monthly Ask Terminal Anything queries across Live Sports, Prediction Markets, and Crypto Radar for $9.99/mo.',
            ctaLabel: '⚡ UPGRADE TO OPERATOR ($9.99/MO)',
            checkoutUrl: buildStripeCheckoutUrl(s.email),
            showSignInBtn: !isSignedIn,
            limitLabel: `0 / ${limit} QUERIES LEFT`
        };
    }
};

async function syncStripeOperatorLinks(explicitEmail) {
    if (typeof document === 'undefined') return null;
    let email = typeof explicitEmail === 'string' ? explicitEmail.trim() : '';
    if (!email) {
        try {
            const activeDb = (typeof window !== 'undefined' && window.db) || (typeof db !== 'undefined' ? db : null);
            if (activeDb && activeDb.auth && typeof activeDb.auth.getSession === 'function') {
                const { data } = await activeDb.auth.getSession();
                if (data && data.session && data.session.user && data.session.user.email) {
                    email = String(data.session.user.email).trim();
                }
            }
        } catch (e) {}
    }

    const checkoutUrl = buildStripeCheckoutUrl(email);
    document.querySelectorAll('[data-stripe-operator-cta="true"]').forEach((el) => {
        if (el.tagName === 'A') {
            el.setAttribute('href', checkoutUrl);
            el.setAttribute('target', '_blank');
            el.setAttribute('rel', 'noopener noreferrer');
        }
    });
    return { email: email || null, checkoutUrl };
}

if (typeof window !== 'undefined') {
    window.STRIPE_OPERATOR_LINK = STRIPE_OPERATOR_LINK;
    window.buildStripeCheckoutUrl = buildStripeCheckoutUrl;
    window.TerminalAiBilling = TerminalAiBilling;
    window.syncStripeOperatorLinks = syncStripeOperatorLinks;
}

function isTerminalGamePage(pathname) {
    const p = String(pathname !== undefined ? pathname : (typeof window !== 'undefined' ? window.location.pathname : ''));
    return TERMINAL_GAME_SUBDIRS.some(dir => p.includes(dir));
}

function injectGEOSchema() {
    const path = window.location.pathname;
    let schema = {};

    // 1. GEO Product/Pricing Schema for Store
    if (path.includes('store.html') || path.includes('dashboard-store.html')) {
        schema = {
            "@context": "https://schema.org",
            "@graph": [
                {
                    "@type": "Product",
                    "@id": "https://terminalsoftware.online/store/#product",
                    "name": "Terminal Software Institutional Telemetry",
                    "description": "High-frequency API and Dashboard access for Crypto momentum and Sportsbook +EV data.",
                    "brand": {
                        "@type": "Brand",
                        "name": "Terminal Software"
                    },
                    "offers": {
                        "@type": "AggregateOffer",
                        "priceCurrency": "USD",
                        "lowPrice": "49.00",
                        "highPrice": "299.00"
                    }
                },
                {
                    "@type": "FAQPage",
                    "mainEntity": [{
                        "@type": "Question",
                        "name": "What does the Terminal Software API provide?",
                        "acceptedAnswer": {
                            "@type": "Answer",
                            "text": "The Terminal Software API provides direct access to high-frequency live crypto momentum metrics and verified Expected Value (+EV) sports betting data."
                        }
                    }]
                }
            ]
        };
    } 
    // 2. GEO Tech/API Schema for Documentation
    else if (path.includes('api.html') || path.includes('docs.html')) {
        schema = {
            "@context": "https://schema.org",
            "@graph": [
                {
                    "@type": "TechArticle",
                    "@id": "https://terminalsoftware.online/api/#article",
                    "headline": "Terminal Software Telemetry API Documentation",
                    "description": "Technical documentation, endpoints, and authentication for the Terminal Software Sports and Crypto Data-as-a-Service API.",
                    "publisher": {
                        "@type": "Organization",
                        "name": "Terminal Software"
                    }
                }
            ]
        };
    } 
    // 3. GEO Video Game Schema for SCT & Games Hub
    else if (path.includes('squared-circle-tycoon.html') || path.includes('games.html') || ['/gridiron/', '/hardwood/', '/baseball/', '/hockey/', '/nascar/', '/sportsbook/', '/poker/', '/blackjack/', '/solitaire/', '/freecell/', '/lastcard/', '/sudoku/', '/Terminal_Tetris/', '/chess/', '/checkers/', '/yatzy/', '/shut-the-box/'].some(dir => path.includes(dir))) {
        schema = {
            "@context": "https://schema.org",
            "@graph": [
                {
                    "@type": "SoftwareApplication",
                    "@id": "https://terminalsoftware.online/games/#software",
                    "name": "Terminal Software Terminal Arcade",
                    "applicationCategory": "GameApplication",
                    "operatingSystem": "Web, iOS, Android",
                    "author": {
                        "@type": "Organization",
                        "name": "Terminal Software"
                    },
                    "description": "Deep, premium management and booking simulation games driven by quantitative engines.",
                    "offers": {
                        "@type": "Offer",
                        "price": "0.00",
                        "priceCurrency": "USD"
                    }
                }
            ]
        };
    } 
    // 4. GEO Schema for Operator Dashboard Landing Page
    else if (path.includes('operator.html') || path.includes('sports.html')) {
        schema = {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Ask Terminal Anything — Operations Dashboard",
            "applicationCategory": "FinanceApplication",
            "operatingSystem": "Web Browser",
            "description": "Unified AI operating system connecting live sports, crypto, and prediction market telemetry, personal finance utilities, and browser-based strategy engines.",
            "publisher": {
                "@type": "Organization",
                "name": "Terminal Software"
            }
        };
    }
    // 5. GEO Tech Tutorial / HowTo Schema for pSEO pages
    else if (path.includes('/tutorials/')) {
        schema = {
            "@context": "https://schema.org",
            "@type": "HowTo",
            "name": "Terminal Software API Tutorial",
            "description": "A technical guide for quantitative developers building automated scripts using the Terminal Software API.",
            "publisher": {
                "@type": "Organization",
                "name": "Terminal Software"
            }
        };
    }
    // 6. Dedicated GreenBar Personal Finance page already embeds comprehensive JSON-LD in <head>
    else if (path.includes('greenbar')) {
        if (document.getElementById('greenbar-jsonld')) return;
        schema = {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "GreenBar Personal Finance",
            "applicationCategory": "FinanceApplication",
            "operatingSystem": "Web, Android, iOS",
            "publisher": {
                "@type": "Organization",
                "name": "C.bass Enterprises LLC DBA Terminal Software",
                "url": "https://terminalsoftware.online"
            }
        };
    }
    // 7. Default GEO Organization Schema
    else {
        schema = {
            "@context": "https://schema.org",
            "@graph": [
                {
                    "@type": "Organization",
                    "@id": "https://terminalsoftware.online/#organization",
                    "name": "Terminal Software",
                    "legalName": "C.bass Enterprises LLC DBA Terminal Software",
                    "url": "https://terminalsoftware.online",
                    "logo": "https://terminalsoftware.online/assets/images/teminal-logo.jpg",
                    "founder": "Charles Bass",
                    "description": "A premier remote software studio specializing in consumer utility applications (GreenBar Personal Finance), sports management simulations, and AI-driven telemetry dashboards."
                },
                {
                    "@type": "FAQPage",
                    "mainEntity": [{
                        "@type": "Question",
                        "name": "What does Terminal Software do?",
                        "acceptedAnswer": {
                            "@type": "Answer",
                            "text": "Terminal Software develops consumer financial utilities like GreenBar Personal Finance, premium sports management simulations, and operates a verified, live Data-as-a-Service (DaaS) telemetry pipeline for sports betting and cryptocurrency markets."
                        }
                    }]
                }
            ]
        };
    }

    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.text = JSON.stringify(schema);
    document.head.appendChild(script);
}

function updateAuthStatus() {
    const desktopAuth = document.getElementById('desktop-auth-container');
    const mobileAuth = document.getElementById('mobile-auth-container');
    
    // Dynamic Path Resolver for subdirectories
    const isSubdir = ['/gridiron/', '/hardwood/', '/baseball/', '/hockey/', '/nascar/', '/sportsbook/', '/poker/', '/blackjack/', '/solitaire/', '/freecell/', '/lastcard/', '/sudoku/', '/Terminal_Tetris/', '/chess/', '/checkers/', '/yatzy/', '/shut-the-box/', '/tutorials/', '/nba/'].some(dir => window.location.pathname.includes(dir));
    const root = isSubdir ? '../' : '';

    // Check if user is logged in by scanning for Supabase auth token
    let isLoggedIn = false;
    for (let i = 0; i < localStorage.length; i++) {
        if (localStorage.key(i).includes('-auth-token')) {
            isLoggedIn = true;
            break;
        }
    }

    // Dynamic Auth HTML (Wired to Glassmorphic Auth Modal)
    const desktopHtml = isLoggedIn 
        ? `<button onclick="if(typeof handleSignOut === 'function') { handleSignOut(); } else { localStorage.clear(); window.location.href='${root}login.html'; }" class="text-[10px] font-bold text-slate-400 hover:text-red-400 uppercase tracking-widest transition-colors cursor-pointer whitespace-nowrap shrink-0">Sign Out</button>`
        : `<button type="button" onclick="openAuthModal('signin')" class="text-[10px] font-bold text-white bg-white/10 hover:bg-white hover:text-background px-3.5 lg:px-5 py-2 lg:py-2.5 rounded-lg uppercase tracking-widest transition-all cursor-pointer whitespace-nowrap shrink-0">Sign In</button>`;

    const mobileHtml = isLoggedIn
        ? `<button onclick="if(typeof handleSignOut === 'function') { handleSignOut(); } else { localStorage.clear(); window.location.href='${root}login.html'; }" class="block w-full text-left px-4 py-3 text-sm text-red-400 hover:text-red-300 font-bold uppercase tracking-widest border-t border-white/10 mt-2 cursor-pointer">Sign Out</button>`
        : `<button type="button" onclick="openAuthModal('signin')" class="block w-full text-center px-4 py-3 mt-2 text-xs text-background bg-white font-black uppercase tracking-widest rounded-lg cursor-pointer">Sign In</button>`;

    if (desktopAuth) desktopAuth.innerHTML = desktopHtml;
    if (mobileAuth) mobileAuth.innerHTML = mobileHtml;
}

function renderGlobalComponents() {
    const navbar = document.getElementById('global-nav');
    const footer = document.getElementById('global-footer');

    // Dynamic Path Resolver for subdirectories
    const isGamePage = isTerminalGamePage();
    const isSubdir = isGamePage || window.location.pathname.includes('/tutorials/') || window.location.pathname.includes('/nba/');
    const root = isSubdir ? '../' : '';

    const desktopFocusBtnHtml = isGamePage ? `
                    <button type="button" id="terminal-focus-toggle-btn" onclick="toggleTerminalFocusMode()" aria-label="Toggle Focus Mode" aria-pressed="false" title="Focus Mode (F)" class="px-2.5 py-1.5 rounded-lg bg-cyanAccent/10 hover:bg-cyanAccent/20 border border-cyanAccent/35 text-cyanAccent hover:text-white font-mono text-[10px] font-bold uppercase tracking-widest transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0">
                        <span aria-hidden="true" class="text-xs leading-none">⛶</span>
                        <span>FOCUS</span>
                    </button>` : '';

    const mobileFocusBtnHtml = isGamePage ? `
                    <button type="button" id="terminal-focus-toggle-mobile-btn" onclick="toggleTerminalFocusMode()" aria-label="Toggle Focus Mode" aria-pressed="false" title="Focus Mode" class="px-2 py-1 rounded-lg bg-cyanAccent/10 hover:bg-cyanAccent/20 border border-cyanAccent/35 text-cyanAccent font-mono text-[10px] font-bold uppercase tracking-wider mr-1.5 cursor-pointer flex items-center gap-1 whitespace-nowrap">
                        <span aria-hidden="true">⛶</span>
                        <span>FOCUS</span>
                    </button>` : '';

    // 1. NAVBAR HTML
    if (navbar) {
        navbar.innerHTML = `
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div class="flex items-center justify-between h-20 w-full">
                
                <a href="${root}index.html" class="flex items-center gap-2.5 lg:gap-3 group shrink-0 pr-2 lg:pr-4">
                    <img src="${root}assets/images/teminal-logo.jpg" alt="Logo" class="h-9 lg:h-10 w-auto rounded-md shadow-md transform group-hover:scale-105 transition-all duration-300">
                    <span class="font-heading text-base lg:text-lg xl:text-xl font-black uppercase tracking-tighter text-white hidden sm:block drop-shadow-sm group-hover:opacity-90 transition-opacity duration-300 whitespace-nowrap">
                        Terminal<span class="text-brand">Software</span>
                    </span>
                </a>
                
                <div class="hidden md:flex gap-2.5 lg:gap-5 items-center justify-end w-full ml-auto">
                    
                    <div class="relative group py-2 shrink-0">
                        <button class="text-[11px] lg:text-xs font-semibold text-white group-hover:text-cyanAccent transition tracking-wide uppercase flex items-center gap-1 focus:outline-none whitespace-nowrap">
                            Resources
                            <svg class="w-3 h-3 transition-transform group-hover:rotate-180 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
                        </button>
                        <div class="absolute left-0 mt-2 w-60 rounded-xl bg-studio/95 backdrop-blur-xl border border-white/10 shadow-2xl opacity-0 invisible pointer-events-none group-hover:opacity-100 group-hover:visible group-hover:pointer-events-auto transition-all duration-300 z-50 overflow-hidden">
                            <a href="${root}terminal-ai.html" class="px-5 py-3 text-[10px] font-bold text-white hover:bg-white/10 uppercase tracking-widest border-b border-white/5 flex items-center justify-between gap-2">
                                <span>ASK TERMINAL <span class="text-transparent bg-clip-text bg-gradient-to-r from-cyanAccent to-neon font-black">ANYTHING</span></span>
                                <span class="w-1.5 h-1.5 rounded-full bg-neon animate-pulse shadow-[0_0_8px_rgba(57,255,20,0.8)] shrink-0"></span>
                            </a>
                            <a href="${root}dashboard.html" class="block px-5 py-3 text-[10px] font-bold text-white hover:bg-white/10 hover:text-neon uppercase tracking-widest border-b border-white/5">Sports Matrix</a>
                            <a href="${root}nba/index.html" class="px-5 py-3 text-[10px] font-bold text-white hover:bg-white/10 hover:text-cyanAccent uppercase tracking-widest border-b border-white/5 flex items-center justify-between gap-2">
                                <span>NBA Front Office</span>
                                <span class="px-1.5 py-0.5 rounded bg-cyanAccent/15 border border-cyanAccent/40 text-cyanAccent text-[8px] font-mono font-black shrink-0">QUANT</span>
                            </a>
                            <a href="${root}crypto-dashboard.html" class="block px-5 py-3 text-[10px] font-bold text-white hover:bg-white/10 hover:text-cyanAccent uppercase tracking-widest border-b border-white/5">Crypto Radar</a>
                            <a href="${root}predictions-dashboard.html" class="block px-5 py-3 text-[10px] font-bold text-white hover:bg-white/10 hover:text-[#a855f7] uppercase tracking-widest border-b border-white/5">Prediction Markets</a>
                            <a href="${root}greenbar.html" class="block px-5 py-3 text-[10px] font-bold text-[#00FF41] hover:bg-white/10 uppercase tracking-widest border-b border-white/5 flex items-center justify-between">
                                GreenBar Personal Finance
                            </a>
                            <a href="${root}games.html" class="px-5 py-3 text-[10px] font-bold text-white hover:bg-white/10 uppercase tracking-widest border-b border-white/5 flex items-center justify-between gap-2">
                                <span><span class="text-white font-bold">TERMINAL</span> <span class="bg-gradient-to-r from-cyan-400 via-[#39FF14] to-amber-400 bg-clip-text text-transparent font-black">ARCADE</span></span>
                                <span class="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_8px_#f59e0b] shrink-0"></span>
                            </a>
                            <a href="${root}b2b.html" class="block px-5 py-3 text-[10px] font-bold text-brand hover:bg-white/10 uppercase tracking-widest flex items-center justify-between">
                                B2B Consultations
                            </a>
                            <a href="${root}api.html" class="hidden px-5 py-3 text-[10px] font-bold text-white hover:bg-white/10 hover:text-cyanAccent uppercase tracking-widest border-t border-white/5">Developer API</a>
                        </div>
                    </div>

                    <a href="${root}greenbar.html" class="text-[11px] lg:text-xs font-semibold text-[#00FF41] hover:text-white transition tracking-wide uppercase whitespace-nowrap shrink-0">Utilities</a>

                    <div class="relative group py-2 shrink-0">
                        <button class="text-[11px] lg:text-xs font-semibold text-white group-hover:text-neon transition tracking-wide uppercase flex items-center gap-1 focus:outline-none whitespace-nowrap">
                            Free Tools
                            <svg class="w-3 h-3 transition-transform group-hover:rotate-180 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
                        </button>
                        <div class="absolute left-0 mt-2 w-52 rounded-xl bg-studio/95 backdrop-blur-xl border border-white/10 shadow-2xl opacity-0 invisible pointer-events-none group-hover:opacity-100 group-hover:visible group-hover:pointer-events-auto transition-all duration-300 z-50 overflow-hidden">
                            <a href="${root}calculators.html" class="block px-5 py-3 text-[10px] font-bold text-white hover:bg-white/10 hover:text-neon uppercase tracking-widest border-b border-white/5">Calculators</a>
                            <a href="${root}education.html" class="block px-5 py-3 text-[10px] font-bold text-white hover:bg-white/10 hover:text-cyanAccent uppercase tracking-widest border-b border-white/5">Education Hub</a>
                            <a href="${root}ledger.html" class="block px-5 py-3 text-[10px] font-bold text-white hover:bg-white/10 hover:text-neon uppercase tracking-widest flex items-center justify-between border-b border-white/5">
                                Public Ledger
                                <svg class="w-3 h-3 text-neon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                            </a>
                            <a href="${root}tracker.html" class="block px-5 py-3 text-[10px] font-bold text-white hover:bg-white/10 hover:text-neon uppercase tracking-widest flex items-center justify-between">
                                Tracker
                                <svg class="w-3 h-3 text-neon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"></path></svg>
                            </a>
                        </div>
                    </div>

                    <a href="${root}store.html" class="text-[11px] lg:text-xs font-semibold text-white hover:text-brand transition tracking-wide uppercase whitespace-nowrap shrink-0">Store</a>
                    
                    <a href="${root}account.html" class="text-[11px] lg:text-xs font-semibold text-brand tracking-wide uppercase border-b-2 border-brand pb-1 ml-0 lg:ml-1 whitespace-nowrap shrink-0">Account</a>
                    
                    ${desktopFocusBtnHtml}

                    <button type="button" id="terminal-pwa-install-btn" class="hidden px-2.5 py-1.5 rounded-lg bg-cyanAccent/15 hover:bg-cyanAccent/25 border border-cyanAccent/45 text-cyanAccent hover:text-white font-mono text-[10px] font-bold uppercase tracking-widest transition-all cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 shadow-[0_0_12px_rgba(6,182,212,0.18)]" aria-label="Install Terminal Software App">
                        <span aria-hidden="true" class="leading-none">⬇</span>
                        <span>INSTALL APP</span>
                    </button>

                    <div id="desktop-auth-container" class="flex items-center gap-2 lg:gap-4 ml-1 lg:ml-2 pl-2.5 lg:pl-4 border-l border-white/10 shrink-0 whitespace-nowrap">
                    </div>
                </div>
                
                <div class="md:hidden flex items-center">
                    ${mobileFocusBtnHtml}
                    <button id="mobile-menu-btn" aria-label="Open Navigation Menu" class="text-slate-400 hover:text-white p-2 transition focus:outline-none">
                        <svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"></path></svg>
                    </button>
                </div>
            </div>
        </div>
        
        <div id="mobile-menu" class="hidden md:hidden absolute w-full bg-studio/95 backdrop-blur-xl border-b border-white/10 transition-all shadow-2xl z-50">
            <div class="px-4 pt-4 pb-6 space-y-4 font-heading font-black uppercase tracking-wide">
                <a href="${root}index.html" class="block px-4 py-2 text-white hover:text-brand">Home</a>
                <a href="${root}greenbar.html" class="block px-4 py-2 text-[#00FF41] hover:text-white">Utilities (GreenBar)</a>
                
                <div class="pt-2 pb-2 border-y border-white/5 my-2">
                    <span class="block px-4 py-2 text-[10px] font-bold text-slate-500 tracking-widest">RESOURCES</span>
                    <a href="${root}terminal-ai.html" class="px-6 py-2 text-sm text-white hover:text-cyanAccent flex items-center justify-between gap-2 transition">
                        <span>ASK TERMINAL <span class="text-transparent bg-clip-text bg-gradient-to-r from-cyanAccent to-neon font-black">ANYTHING</span></span>
                        <span class="w-1.5 h-1.5 rounded-full bg-neon animate-pulse shadow-[0_0_8px_rgba(57,255,20,0.8)] shrink-0"></span>
                    </a>
                    <a href="${root}dashboard.html" class="block px-6 py-2 text-sm text-slate-300 hover:text-neon transition">- Sports Matrix</a>
                    <a href="${root}nba/index.html" class="px-6 py-2 text-sm text-slate-300 hover:text-cyanAccent flex items-center justify-between gap-2 transition">
                        <span>- NBA Front Office</span>
                        <span class="px-1.5 py-0.5 rounded bg-cyanAccent/15 border border-cyanAccent/40 text-cyanAccent text-[9px] font-mono font-black shrink-0">QUANT</span>
                    </a>
                    <a href="${root}crypto-dashboard.html" class="block px-6 py-2 text-sm text-slate-300 hover:text-cyanAccent transition">- Crypto Radar</a>
                    <a href="${root}predictions-dashboard.html" class="block px-6 py-2 text-sm text-slate-300 hover:text-[#a855f7] transition">- Prediction Markets</a>
                    <a href="${root}greenbar.html" class="block px-6 py-2 text-sm text-[#00FF41] hover:text-white transition">- GreenBar Personal Finance</a>
                    <a href="${root}games.html" class="px-6 py-2 text-sm text-white hover:bg-white/5 flex items-center justify-between gap-2 transition">
                        <span><span class="text-white font-bold">TERMINAL</span> <span class="bg-gradient-to-r from-cyan-400 via-[#39FF14] to-amber-400 bg-clip-text text-transparent font-black">ARCADE</span></span>
                        <span class="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_8px_#f59e0b] shrink-0"></span>
                    </a>
                    <a href="${root}b2b.html" class="block px-6 py-2 text-sm text-brand hover:text-white transition">- B2B Consultations</a>
                    <a href="${root}api.html" class="hidden px-6 py-2 text-sm text-slate-300 hover:text-cyanAccent transition">- Developer API</a>
                </div>
                
                <div class="pt-2 pb-2 border-b border-white/5 my-2">
                    <span class="block px-4 py-2 text-[10px] font-bold text-slate-500 tracking-widest">FREE TOOLS</span>
                    <a href="${root}calculators.html" class="block px-6 py-2 text-sm text-slate-300 hover:text-neon transition">- Calculators</a>
                    <a href="${root}education.html" class="block px-6 py-2 text-sm text-slate-300 hover:text-cyanAccent transition">- Education Hub</a>
                    <a href="${root}ledger.html" class="block px-6 py-2 text-sm text-slate-300 hover:text-neon transition flex items-center gap-2">
                        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        Public Ledger
                    </a>
                    <a href="${root}tracker.html" class="block px-6 py-2 text-sm text-neon hover:text-white transition flex items-center gap-2">
                        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"></path></svg>
                        Tracker
                    </a>
                </div>

                <a href="${root}store.html" class="block px-4 py-2 text-white">Store</a>
                <a href="${root}account.html" class="block px-4 py-2 text-brand">Account</a>

                <button type="button" id="terminal-pwa-install-mobile-btn" class="hidden w-full items-center justify-center gap-2 px-4 py-3 mt-2 rounded-lg bg-cyanAccent/15 hover:bg-cyanAccent/25 border border-cyanAccent/45 text-cyanAccent font-mono text-xs font-black uppercase tracking-widest transition-all cursor-pointer shadow-[0_0_14px_rgba(6,182,212,0.18)]" aria-label="Install Terminal Software App">
                    <span aria-hidden="true" class="leading-none">⬇</span>
                    <span>INSTALL APP</span>
                </button>

                <div id="mobile-auth-container" class="pt-2">
                </div>
            </div>
        </div>`;
    }

    // 2. UNIFIED FOOTER HTML
    if (footer) {
        footer.innerHTML = `
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row justify-between items-center text-sm text-slate-500 font-medium gap-8 md:gap-4">
            
            <div class="flex items-center gap-3">
                <img src="${root}assets/images/teminal-logo.jpg" alt="Icon" class="h-8 w-auto grayscale opacity-50 rounded" onerror="this.src='${root}favicon.svg'">
                &copy; 2026 Terminal Software.
            </div>
            
            <div class="flex flex-wrap justify-center gap-6">
                <a href="${root}index.html" class="hover:text-white transition uppercase tracking-wide text-[10px] md:text-xs">Home</a>
                <a href="${root}greenbar.html" class="hover:text-[#00FF41] transition uppercase tracking-wide text-[10px] md:text-xs font-bold text-[#00A86B]">Utilities (GreenBar)</a>
                <a href="${root}games.html" class="hover:text-brand transition uppercase tracking-wide text-[10px] md:text-xs text-slate-400">Terminal Arcade</a>
                <a href="${root}nba/index.html" class="hover:text-cyanAccent transition uppercase tracking-wide text-[10px] md:text-xs text-slate-400">NBA Front Office</a>
                <a href="${root}operator.html" class="hover:text-cyanAccent transition uppercase tracking-wide text-[10px] md:text-xs text-slate-400">Telemetry &amp; DaaS</a>
                <a href="${root}education.html" class="hover:text-white transition uppercase tracking-wide text-[10px] md:text-xs text-slate-400">Education</a>
                <a href="${root}calculators.html" class="hover:text-white transition uppercase tracking-wide text-[10px] md:text-xs text-slate-400">Calculators</a>
                <a href="${root}ledger.html" class="hover:text-neon transition uppercase tracking-wide text-[10px] md:text-xs font-bold text-slate-400 flex items-center gap-1">
                    <span class="w-1.5 h-1.5 rounded-full bg-neon animate-pulse"></span>
                    Live Ledger
                </a>
                <a href="${root}tos.html" class="hover:text-white transition uppercase tracking-wide text-[10px] md:text-xs">Terms</a>
                <a href="${root}privacy.html" class="hover:text-white transition uppercase tracking-wide text-[10px] md:text-xs">Privacy</a>
                <a href="${root}about.html" class="hover:text-white transition uppercase tracking-wide text-[10px] md:text-xs">Contact</a>
            </div>

            <div class="flex items-center gap-5">
                <a href="https://x.com/Terminal_Soft" target="_blank" rel="noopener noreferrer" class="text-slate-500 hover:text-brand transition-colors" aria-label="Twitter/X">
                    <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.008 5.93H5.078z"/></svg>
                </a>
                <a href="https://www.facebook.com/TerminalSoftware/" target="_blank" rel="noopener noreferrer" class="text-slate-500 hover:text-brand transition-colors" aria-label="Facebook">
                    <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M22.675 0h-21.35C.597 0 0 .597 0 1.325v21.351C0 23.403.597 24 1.325 24H12.82v-9.294H9.692v-3.622h3.128V8.413c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12V24h6.116c.73 0 1.323-.597 1.323-1.325V1.325C24 .597 23.403 0 22.675 0z"/></svg>
                </a>
                <a href="https://www.reddit.com/user/Terminal-Software/" target="_blank" rel="noopener noreferrer" class="text-slate-500 hover:text-brand transition-colors" aria-label="Reddit">
                    <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.505 1.12-.816 2.646-1.364 4.354-1.468l.849-3.974c.026-.123.142-.207.268-.198l2.96.626a1.24 1.24 0 0 1 1.59-1.005zm-7.616 8.528c-.85 0-1.534.686-1.534 1.536 0 .848.685 1.534 1.534 1.534.848 0 1.534-.686 1.534-1.534 0-.85-.686-1.536-1.534-1.536zm5.212 0c-.85 0-1.534.686-1.534 1.536 0 .848.685 1.534 1.534 1.534.848 0 1.534-.686 1.534-1.534 0-.85-.686-1.536-1.534-1.536zm-4.394 3.738c-1.054 0-1.956.402-2.316.924l.654.498c.205-.285.805-.59 1.662-.59 1.134 0 1.754.4 1.831.464l.582-.622c-.152-.142-1.018-.674-2.413-.674z"/></svg>
                </a>
                <a href="https://store.steampowered.com/curator/46867666-Terminal-Software/" target="_blank" rel="noopener noreferrer" class="text-slate-500 hover:text-brand transition-colors" aria-label="Terminal Software on Steam" title="Follow Terminal Software on Steam">
                    <svg class="w-5 h-5 fill-current" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z"/></svg>
                </a>
            </div>
        </div>
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 pt-8 border-t border-white/5 text-center">
            <p class="text-[10px] text-slate-600/60 font-mono leading-relaxed max-w-5xl mx-auto uppercase tracking-tighter">
                Terminal Software is an informational Data-as-a-Service (DaaS) pipeline. We are not a sportsbook or a registered investment advisor, and we do not accept wagers, deposits, or hold user funds. All quantitative data, odds, and crypto market signals are provided for educational and entertainment purposes only and do not constitute financial, trading, or investment advice. Digital assets and sports markets carry inherent financial risks; Terminal Software assumes no liability for any decisions made or losses incurred using this data. If you or someone you know has a gambling problem, please play responsibly and call 1-800-GAMBLER.
            </p>
        </div>`;
    }

    // Re-bind mobile menu logic after injection
    const btn = document.getElementById('mobile-menu-btn');
    const menu = document.getElementById('mobile-menu');
    if (btn && menu) {
        btn.onclick = () => menu.classList.toggle('hidden');
    }
}

// ----------------------------------------------------------------------
// TERMINAL AI COPILOT GLOBAL INJECTION & SITE-WIDE QUOTA ENGINE
// ----------------------------------------------------------------------
function injectTerminalAICopilot() {
    // Only inject if it doesn't already exist on the page
    if (document.getElementById('terminal-ai-modal')) return;

    // Dynamic Path Resolver for subdirectories
    const isSubdir = ['/gridiron/', '/hardwood/', '/baseball/', '/hockey/', '/nascar/', '/sportsbook/', '/poker/', '/blackjack/', '/solitaire/', '/freecell/', '/lastcard/', '/sudoku/', '/Terminal_Tetris/', '/chess/', '/checkers/', '/yatzy/', '/shut-the-box/', '/tutorials/', '/nba/'].some(dir => window.location.pathname.includes(dir));
    const root = isSubdir ? '../' : '';

    const FIREHOSE_ENDPOINT = `${TERMINAL_AI_API_BASE}/query`;
    const QUOTA_ENDPOINT = `${TERMINAL_AI_API_BASE}/quota`;

    let copilotQuotaState = TerminalAiBilling.getGuestQuotaState();
    let copilotCooldownSec = 0;
    let copilotCooldownInterval = null;

    const INITIAL_BOOT_LOG_HTML = `
        <div class="text-slate-400 font-mono text-xs uppercase tracking-widest border-l-2 border-cyanAccent/60 pl-4 py-1 w-full bg-white/[0.02] rounded-r-xl">
            <span class="text-cyanAccent font-bold">&gt;</span> Initializing Master Terminal Node... <span class="text-neon">[OK]</span><br>
            <span class="text-cyanAccent font-bold">&gt;</span> Establishing Quantitative DaaS Uplink... <span class="text-neon">[OK]</span><br>
            <span class="text-cyanAccent font-bold">&gt;</span> Ready for Live Sports, Crypto ADX, or Prediction Market queries.
        </div>
    `;

    // 1. Create and inject the upgraded modal HTML structure
    const modalHTML = `
        <div id="terminal-ai-modal" class="hidden pointer-events-none fixed inset-0 z-[1000] bg-background/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 opacity-0 transition-opacity duration-300">
            <div id="terminal-ai-content" class="bg-studio/95 backdrop-blur-2xl border border-cyanAccent/30 rounded-3xl shadow-[0_0_60px_rgba(6,182,212,0.2)] w-full max-w-4xl flex flex-col h-[84vh] max-h-[780px] overflow-hidden relative transform scale-95 transition-all duration-300">

                <!-- Reactive Ambient Inner Glow Orbs -->
                <div class="pointer-events-none absolute inset-0 overflow-hidden z-0">
                    <div id="ai-modal-glow-primary" class="absolute -top-28 left-1/4 w-96 h-96 rounded-full blur-[120px] opacity-25 transition-all duration-700" style="background: radial-gradient(circle, #06b6d4 0%, transparent 70%);"></div>
                    <div id="ai-modal-glow-secondary" class="absolute -bottom-28 right-10 w-80 h-80 rounded-full blur-[120px] opacity-20 transition-all duration-700" style="background: radial-gradient(circle, #f59e0b 0%, transparent 70%);"></div>
                </div>

                <!-- Modal Header -->
                <div class="relative z-10 flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-white/10 bg-black/60 shrink-0">
                    <div class="flex items-center gap-3">
                        <span class="relative flex h-2.5 w-2.5">
                            <span id="ai-modal-status-ping" class="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyanAccent opacity-75"></span>
                            <span id="ai-modal-status-dot" class="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyanAccent shadow-[0_0_10px_rgba(6,182,212,0.8)]"></span>
                        </span>
                        <div>
                            <h2 class="font-impact text-white tracking-widest uppercase text-lg sm:text-xl leading-none font-black">
                                ASK TERMINAL <span class="text-transparent bg-clip-text bg-gradient-to-r from-cyanAccent via-neon to-brand">ANYTHING</span>
                            </h2>
                            <span id="ai-modal-intent-tag" class="font-mono text-[10px] text-cyanAccent uppercase tracking-widest block mt-0.5">Terminal A.I. Co-Pilot</span>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-2 ml-auto">
                        <!-- Live Quota Pill + Compact Upgrade CTA -->
                        <span id="ai-modal-quota-pill" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 font-mono text-[10px] font-bold uppercase tracking-wider shadow-[0_0_12px_rgba(245,158,11,0.18)] transition-all">
                            ⚡ FREE TIER • 3 / 3 QUERIES LEFT
                        </span>
                        <a id="ai-modal-upgrade-btn" href="${STRIPE_OPERATOR_LINK}" target="_blank" rel="noopener noreferrer" data-stripe-operator-cta="true" class="inline-flex items-center px-2.5 py-1 rounded-full bg-gradient-to-r from-brand to-amber-500 hover:from-amber-400 hover:to-brand text-background font-mono text-[10px] font-black uppercase tracking-wider shadow-[0_0_14px_rgba(245,158,11,0.35)] transition-all no-underline">
                            UPGRADE $9.99
                        </a>

                        <!-- Reset Chat Button -->
                        <button type="button" id="reset-ai-modal-chat" class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-300 hover:text-white transition-all cursor-pointer" title="Reset Conversation">
                            Reset
                        </button>

                        <!-- Close (X) Button -->
                        <button type="button" id="close-ai-modal" class="text-slate-400 hover:text-redAccent transition-colors p-1 rounded-lg hover:bg-white/5 focus:outline-none cursor-pointer" aria-label="Close Copilot Modal">
                            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M6 18L18 6M6 6l12 12"></path></svg>
                        </button>
                    </div>
                </div>

                <!-- Chat Stream Container -->
                <div id="ai-chat-container" class="relative z-10 flex-grow overflow-y-auto p-5 sm:p-6 flex flex-col gap-4 hide-scrollbar">
                    ${INITIAL_BOOT_LOG_HTML}
                </div>

                <!-- Quick-Prompt Chips & Glowing Input Footer -->
                <div class="relative z-10 bg-black/80 border-t border-white/10 p-4 sm:p-5 shrink-0 space-y-3">
                    <!-- 4 Quick-Prompt Chips -->
                    <div class="flex flex-wrap items-center gap-2">
                        <button type="button" data-ai-chip="Give me live matchup intel and key line movement on today's active sports slate" class="ai-modal-chip px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-neon/15 border border-white/10 hover:border-neon/50 font-mono text-[11px] text-slate-300 hover:text-neon transition-all cursor-pointer">
                            ⚡ Live Matchup Intel
                        </button>
                        <button type="button" data-ai-chip="Which crypto assets have the strongest ADX trend velocity and breakout regime right now?" class="ai-modal-chip px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-cyanAccent/15 border border-white/10 hover:border-cyanAccent/50 font-mono text-[11px] text-slate-300 hover:text-cyanAccent transition-all cursor-pointer">
                            📈 Hot Crypto ADX
                        </button>
                        <button type="button" data-ai-chip="Show top Kalshi prediction market volume movers and implied probabilities" class="ai-modal-chip px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-purpleAccent/15 border border-white/10 hover:border-purpleAccent/50 font-mono text-[11px] text-slate-300 hover:text-purpleAccent transition-all cursor-pointer">
                            🌍 Kalshi Movers
                        </button>
                        <button type="button" data-ai-chip="Give me the cross-market Morning Briefing across Live Sports, Crypto ADX, and Kalshi Event Contracts" class="ai-modal-chip px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-brand/15 border border-white/10 hover:border-brand/50 font-mono text-[11px] text-slate-300 hover:text-brand transition-all cursor-pointer">
                            ☀️ Market Briefing
                        </button>
                    </div>

                    <!-- Glowing Input Bar -->
                    <div class="w-full flex items-center gap-2 bg-background/90 border border-white/15 focus-within:border-cyanAccent/70 rounded-2xl p-1.5 shadow-[0_0_25px_rgba(6,182,212,0.15)] transition-all">
                        <div class="pl-3 pr-1 text-cyanAccent font-bold font-mono text-sm select-none">&gt;</div>
                        <input
                            type="text"
                            id="ai-query-input"
                            class="w-full bg-transparent py-2.5 px-2 text-white focus:outline-none placeholder-slate-500 font-mono text-xs sm:text-sm disabled:opacity-50"
                            placeholder="Ask about live games, crypto, or markets..."
                            autocomplete="off"
                            spellcheck="false"
                        >
                        <button
                            type="button"
                            id="ai-submit-btn"
                            class="shrink-0 bg-gradient-to-r from-cyanAccent to-cyan-500 hover:from-cyan-400 hover:to-cyanAccent text-background font-heading font-black text-xs uppercase tracking-wider px-4 py-2.5 rounded-xl transition-all shadow-[0_0_18px_rgba(6,182,212,0.4)] flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <span id="ai-submit-btn-text">EXECUTE -&gt;</span>
                        </button>
                    </div>
                </div>

            </div>
        </div>
    `;

    const wrapper = document.createElement('div');
    wrapper.innerHTML = modalHTML;
    document.body.appendChild(wrapper.firstElementChild);

    // 2. Bind references
    const aiToggleBtn = document.getElementById('terminal-ai-toggle');
    const aiModalWindow = document.getElementById('terminal-ai-modal');
    const aiModalContent = document.getElementById('terminal-ai-content');
    const aiCloseBtn = document.getElementById('close-ai-modal');
    const aiResetBtn = document.getElementById('reset-ai-modal-chat');
    const aiChatContainer = document.getElementById('ai-chat-container');
    const aiQueryInput = document.getElementById('ai-query-input');
    const aiSubmitBtn = document.getElementById('ai-submit-btn');
    const aiSubmitBtnText = document.getElementById('ai-submit-btn-text');
    const aiQuotaPill = document.getElementById('ai-modal-quota-pill');
    const aiUpgradeBtn = document.getElementById('ai-modal-upgrade-btn');

    // ------------------------------------------------------------------
    // LIVE STRIPE & SERVER QUOTA ENGINE
    // ------------------------------------------------------------------
    function refreshModalQuotaPill() {
        if (!copilotQuotaState.isSignedIn) {
            copilotQuotaState = TerminalAiBilling.getGuestQuotaState();
        }
        const pillState = TerminalAiBilling.formatQuotaPillState(copilotQuotaState);

        if (aiQuotaPill) {
            aiQuotaPill.textContent = pillState.text;
            aiQuotaPill.setAttribute('data-quota-variant', pillState.variant);
            if (pillState.variant === 'operator') {
                aiQuotaPill.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono text-[10px] font-bold uppercase tracking-wider transition-all';
                aiQuotaPill.style.background = 'linear-gradient(90deg, rgba(6,182,212,0.22), rgba(16,185,129,0.24))';
                aiQuotaPill.style.border = '1px solid rgba(52,211,153,0.6)';
                aiQuotaPill.style.color = '#6ee7b7';
                aiQuotaPill.style.boxShadow = '0 0 16px rgba(16,185,129,0.32)';
            } else if (pillState.variant === 'exhausted') {
                aiQuotaPill.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono text-[10px] font-bold uppercase tracking-wider transition-all';
                aiQuotaPill.style.background = 'rgba(239,68,68,0.18)';
                aiQuotaPill.style.border = '1px solid rgba(239,68,68,0.55)';
                aiQuotaPill.style.color = '#f87171';
                aiQuotaPill.style.boxShadow = '0 0 12px rgba(239,68,68,0.28)';
            } else {
                aiQuotaPill.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono text-[10px] font-bold uppercase tracking-wider transition-all';
                aiQuotaPill.style.background = 'rgba(245,158,11,0.16)';
                aiQuotaPill.style.border = '1px solid rgba(251,191,36,0.45)';
                aiQuotaPill.style.color = '#fcd34d';
                aiQuotaPill.style.boxShadow = '0 0 12px rgba(245,158,11,0.2)';
            }
        }

        if (aiUpgradeBtn) {
            aiUpgradeBtn.setAttribute('href', pillState.checkoutUrl);
            if (pillState.showUpgradeBtn) {
                aiUpgradeBtn.classList.remove('hidden');
            } else {
                aiUpgradeBtn.classList.add('hidden');
            }
        }
    }

    async function fetchModalLiveQuota(email) {
        if (!email) {
            copilotQuotaState = TerminalAiBilling.getGuestQuotaState();
            refreshModalQuotaPill();
            return copilotQuotaState;
        }

        try {
            const resp = await fetch(`${QUOTA_ENDPOINT}?email=${encodeURIComponent(email)}`, {
                method: 'GET',
                headers: { 'Accept': 'application/json' }
            });
            if (resp.ok) {
                const payload = await resp.json();
                copilotQuotaState = TerminalAiBilling.parseQuotaSnapshot(payload, {
                    ...copilotQuotaState,
                    isSignedIn: true,
                    email
                });
            }
        } catch (e) {
            // Keep existing detected state if quota endpoint is temporarily unreachable
        }
        refreshModalQuotaPill();
        return copilotQuotaState;
    }

    async function detectCopilotUserTier() {
        try {
            const activeDb = window.db || (typeof db !== 'undefined' ? db : null);
            if (!activeDb || !activeDb.auth) {
                copilotQuotaState = TerminalAiBilling.getGuestQuotaState();
                refreshModalQuotaPill();
                return;
            }
            const { data: { session } } = await activeDb.auth.getSession();
            if (!session || !session.user || !session.user.email) {
                copilotQuotaState = TerminalAiBilling.getGuestQuotaState();
                refreshModalQuotaPill();
                syncStripeOperatorLinks('');
                return;
            }

            const email = String(session.user.email).trim();
            copilotQuotaState = {
                isOperator: false,
                isSignedIn: true,
                tier: 'free',
                remaining: TERMINAL_FREE_QUERY_LIMIT,
                limit: TERMINAL_FREE_QUERY_LIMIT,
                used: 0,
                email
            };
            syncStripeOperatorLinks(email);
            await fetchModalLiveQuota(email);
        } catch (e) {
            refreshModalQuotaPill();
        }
    }

    function startModalCooldown(seconds = 10) {
        copilotCooldownSec = seconds;
        if (copilotCooldownInterval) clearInterval(copilotCooldownInterval);

        function updateCooldownState() {
            if (copilotCooldownSec > 0) {
                if (aiQueryInput) aiQueryInput.disabled = true;
                if (aiSubmitBtn) aiSubmitBtn.disabled = true;
                if (aiSubmitBtnText) aiSubmitBtnText.textContent = `WAIT ${copilotCooldownSec}s...`;
            } else {
                clearInterval(copilotCooldownInterval);
                copilotCooldownInterval = null;
                if (aiQueryInput) {
                    aiQueryInput.disabled = false;
                    aiQueryInput.focus();
                }
                if (aiSubmitBtn) aiSubmitBtn.disabled = false;
                if (aiSubmitBtnText) aiSubmitBtnText.textContent = 'EXECUTE ->';
            }
        }

        updateCooldownState();
        copilotCooldownInterval = setInterval(() => {
            copilotCooldownSec = Math.max(0, copilotCooldownSec - 1);
            updateCooldownState();
        }, 1000);
    }

    function setModalReactiveGlow(intent) {
        const norm = String(intent || 'IDLE').toUpperCase();
        const primaryOrb = document.getElementById('ai-modal-glow-primary');
        const secondaryOrb = document.getElementById('ai-modal-glow-secondary');
        const pingEl = document.getElementById('ai-modal-status-ping');
        const dotEl = document.getElementById('ai-modal-status-dot');
        const tagEl = document.getElementById('ai-modal-intent-tag');

        let primaryHex = '#06b6d4';
        let secondaryHex = '#f59e0b';
        let dotClass = 'bg-cyanAccent';
        let tagText = 'Terminal A.I. Co-Pilot';
        let tagColor = 'text-cyanAccent';
        let borderClass = 'border-cyanAccent/35';

        if (norm === 'SPORTS') {
            primaryHex = '#39FF14';
            secondaryHex = '#10b981';
            dotClass = 'bg-neon';
            tagText = 'TERMINAL A.I. CO-PILOT';
            tagColor = 'text-neon';
            borderClass = 'border-neon/40';
        } else if (norm === 'CRYPTO') {
            primaryHex = '#06b6d4';
            secondaryHex = '#38bdf8';
            dotClass = 'bg-cyanAccent';
            tagText = 'CRYPTO ADX TELEMETRY NODE';
            tagColor = 'text-cyanAccent';
            borderClass = 'border-cyanAccent/45';
        } else if (norm === 'PREDICTIONS') {
            primaryHex = '#a855f7';
            secondaryHex = '#c084fc';
            dotClass = 'bg-purpleAccent';
            tagText = 'EVENT CONTRACT NODE';
            tagColor = 'text-purpleAccent';
            borderClass = 'border-purpleAccent/45';
        }

        if (primaryOrb) primaryOrb.style.background = `radial-gradient(circle, ${primaryHex} 0%, transparent 70%)`;
        if (secondaryOrb) secondaryOrb.style.background = `radial-gradient(circle, ${secondaryHex} 0%, transparent 70%)`;
        if (pingEl) pingEl.className = `animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${dotClass}`;
        if (dotEl) dotEl.className = `relative inline-flex rounded-full h-2.5 w-2.5 ${dotClass}`;
        if (tagEl) {
            tagEl.className = `font-mono text-[9px] uppercase tracking-widest ${tagColor}`;
            tagEl.textContent = tagText;
        }
        if (aiModalContent) {
            aiModalContent.classList.remove('border-cyanAccent/30', 'border-cyanAccent/35', 'border-cyanAccent/45', 'border-neon/40', 'border-purpleAccent/45');
            aiModalContent.classList.add(borderClass);
        }
    }

    function detectModalPromptIntent(promptText) {
        const q = String(promptText || '').toLowerCase();
        if (q.includes('kalshi') || q.includes('polymarket') || q.includes('prediction') || q.includes('contract') || q.includes('probability')) return 'PREDICTIONS';
        if (q.includes('crypto') || q.includes('btc') || q.includes('bitcoin') || q.includes('sol') || q.includes('eth') || q.includes('adx')) return 'CRYPTO';
        if (q.includes('+ev') || q.includes('sports') || q.includes('odds') || q.includes('line') || q.includes('pinnacle') || q.includes('prop')) return 'SPORTS';
        return 'GENERAL';
    }

    function openAIModal() {
        if (!aiModalWindow || !aiModalContent) return;
        refreshModalQuotaPill();
        detectCopilotUserTier();
        aiModalWindow.classList.remove('hidden', 'pointer-events-none');
        setTimeout(() => {
            aiModalWindow.classList.remove('opacity-0');
            aiModalContent.classList.remove('scale-95');
            if (aiQueryInput && !aiQueryInput.disabled) aiQueryInput.focus();
        }, 10);
    }

    function closeAI() {
        if (!aiModalWindow || !aiModalContent) return;
        aiModalWindow.classList.add('opacity-0', 'pointer-events-none');
        aiModalContent.classList.add('scale-95');
        setTimeout(() => {
            aiModalWindow.classList.add('hidden');
        }, 300);
    }

    function resetAIChat() {
        if (!aiChatContainer) return;
        aiChatContainer.innerHTML = INITIAL_BOOT_LOG_HTML;
        setModalReactiveGlow('IDLE');
        if (aiQueryInput && !aiQueryInput.disabled) {
            aiQueryInput.value = '';
            aiQueryInput.focus();
        }
    }

    if (aiToggleBtn) {
        aiToggleBtn.addEventListener('click', openAIModal);
    }
    if (aiCloseBtn) aiCloseBtn.addEventListener('click', closeAI);
    if (aiResetBtn) aiResetBtn.addEventListener('click', resetAIChat);
    if (aiModalWindow) {
        aiModalWindow.addEventListener('click', (e) => {
            if (e.target === aiModalWindow) closeAI();
        });
    }

    // Bind Quick-Prompt Chips
    document.querySelectorAll('.ai-modal-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
            const promptText = chip.getAttribute('data-ai-chip');
            if (promptText && aiQueryInput) {
                aiQueryInput.value = promptText;
                handleAIQuery();
            }
        });
    });

    if (aiQueryInput) {
        aiQueryInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') handleAIQuery();
        });
    }
    if (aiSubmitBtn) {
        aiSubmitBtn.addEventListener('click', handleAIQuery);
    }

    function renderModalPaywallCard() {
        const paywall = TerminalAiBilling.buildPaywallCardData(copilotQuotaState);
        const card = document.createElement('div');
        card.className = 'w-full max-w-3xl self-start font-mono';
        card.setAttribute('data-ai-paywall-card', 'true');
        card.innerHTML = `
            <div class="bg-slate-950/90 backdrop-blur-xl border border-amber-400/50 rounded-2xl p-5 sm:p-6 shadow-[0_0_35px_rgba(245,158,11,0.2)] relative overflow-hidden">
                <div class="pointer-events-none absolute -top-12 -right-12 w-40 h-40 rounded-full bg-brand/15 blur-[60px]"></div>
                <div class="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-white/10">
                    <div class="flex items-center gap-2.5">
                        <span class="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300 font-bold text-sm">⚡</span>
                        <div>
                            <div class="text-[9px] text-amber-300 font-bold uppercase tracking-widest">TERMINAL AI // QUOTA GATE</div>
                            <h3 class="font-impact text-white uppercase tracking-wider text-lg leading-tight">${escapeAIHtml(paywall.headline)}</h3>
                        </div>
                    </div>
                    <span class="px-2.5 py-1 rounded-full bg-red-500/20 border border-red-500/40 text-[10px] font-bold text-red-400 uppercase">${escapeAIHtml(paywall.limitLabel)}</span>
                </div>
                <p class="relative z-10 text-xs sm:text-sm text-slate-300 leading-relaxed mb-4">
                    ${escapeAIHtml(paywall.copy)}
                </p>
                <div class="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <a href="${escapeAIHtml(paywall.checkoutUrl)}" target="_blank" rel="noopener noreferrer" data-stripe-operator-cta="true" class="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-cyanAccent via-emerald-400 to-neon hover:brightness-110 text-background font-heading font-black text-xs uppercase tracking-wider text-center shadow-[0_0_24px_rgba(6,182,212,0.38)] transition-all no-underline">
                        ${escapeAIHtml(paywall.ctaLabel)}
                    </a>
                    ${paywall.showSignInBtn ? `
                    <button type="button" onclick="if(typeof window.openAuthModal === 'function'){ window.openAuthModal('signin'); } else { window.location.href='${root}login.html'; }" class="py-3 px-4 rounded-xl bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-background border border-cyanAccent/40 font-mono font-bold text-xs uppercase tracking-wider text-center transition-all cursor-pointer">
                        SIGN IN
                    </button>` : ''}
                </div>
            </div>
        `;
        aiChatContainer.appendChild(card);
        scrollAIToBottom();
    }

    async function handleAIQuery(explicitPromptText) {
        if (!aiQueryInput) return;
        const text = String(explicitPromptText !== undefined ? explicitPromptText : aiQueryInput.value).trim();
        if (!text) return;

        // 1. Block if 10-second anti-spam cooldown is active
        if (copilotCooldownSec > 0) return;

        // 2. Check guest local teaser limit before calling API
        if (!copilotQuotaState.isSignedIn) {
            copilotQuotaState = TerminalAiBilling.getGuestQuotaState();
            refreshModalQuotaPill();
            if (copilotQuotaState.remaining <= 0) {
                renderAIUserMessage(text);
                aiQueryInput.value = '';
                renderModalPaywallCard();
                return;
            }
        } else if (copilotQuotaState.remaining <= 0) {
            renderAIUserMessage(text);
            aiQueryInput.value = '';
            renderModalPaywallCard();
            return;
        }

        const prelimIntent = detectModalPromptIntent(text);
        setModalReactiveGlow(prelimIntent);

        renderAIUserMessage(text);
        aiQueryInput.value = '';

        // Engage 10-second anti-spam cooldown immediately
        startModalCooldown(10);

        const logId = `log-${Date.now()}`;
        renderAISystemLogs(logId);

        const payloadBody = {
            prompt: text,
            user_email: copilotQuotaState.email || null
        };

        try {
            const response = await fetch(FIREHOSE_ENDPOINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payloadBody)
            });

            const data = await response.json().catch(() => null);

            const logEl = document.getElementById(logId);
            if (logEl) logEl.remove();

            const isQuotaExceeded =
                response.status === 402 ||
                (data && (data.error === 'QUOTA_EXCEEDED' || data.code === 'QUOTA_EXCEEDED' || data.status === 'blocked'));

            if (isQuotaExceeded) {
                if (data && data.quota) {
                    copilotQuotaState = TerminalAiBilling.parseQuotaSnapshot(data.quota, copilotQuotaState);
                } else {
                    copilotQuotaState = { ...copilotQuotaState, remaining: 0 };
                }
                refreshModalQuotaPill();
                renderModalPaywallCard();
                return;
            }

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            if (data && data.quota) {
                copilotQuotaState = TerminalAiBilling.parseQuotaSnapshot(data.quota, copilotQuotaState);
                refreshModalQuotaPill();
            } else if (!copilotQuotaState.isSignedIn) {
                TerminalAiBilling.incrementGuestQueriesUsed();
                copilotQuotaState = TerminalAiBilling.getGuestQuotaState();
                refreshModalQuotaPill();
            } else {
                copilotQuotaState = {
                    ...copilotQuotaState,
                    remaining: Math.max(0, copilotQuotaState.remaining - 1)
                };
                refreshModalQuotaPill();
            }

            if (data && data.status === 'success' && data.node_response) {
                const resolvedIntent = data.intent || prelimIntent;
                setModalReactiveGlow(resolvedIntent);
                routeAIResponse(resolvedIntent, data.node_response);
            } else {
                renderAIError('Invalid payload received from Master Node.');
            }
        } catch (error) {
            const logEl = document.getElementById(logId);
            if (logEl) logEl.remove();
            renderAIError('CONNECTION SEVERED: Backend API unreachable. Query was not deducted from your quota.');
        } finally {
            scrollAIToBottom();
        }
    }

    function routeAIResponse(intent, payload) {
        const chatWrapper = document.createElement('div');
        chatWrapper.className = 'w-full md:w-5/6 max-w-3xl self-start font-mono';
        const normIntent = String(intent || 'GENERAL').toUpperCase();
        const safeModule = escapeAIHtml(payload.module || normIntent + '_NODE');
        const safeStatus = escapeAIHtml(payload.status || 'VERIFIED');
        const rawBody = payload.response || (payload.action ? `${payload.action} | ${payload.insights || ''}` : (payload.insights || 'Telemetry synthesis complete.'));
        let contentHtml = '';

        if (normIntent === 'SPORTS') {
            contentHtml = `
                <div class="bg-black/70 border border-neon/40 rounded-2xl p-5 shadow-[0_0_25px_rgba(57,255,20,0.1)] relative overflow-hidden">
                    <div class="flex items-center gap-3 mb-3 border-b border-white/10 pb-2.5">
                        <span class="w-2 h-2 rounded-full bg-neon shadow-[0_0_8px_#39FF14]"></span>
                        <h3 class="font-impact text-white uppercase tracking-widest text-base sm:text-lg leading-none">${safeModule}</h3>
                        <span class="ml-auto text-[9px] bg-neon/15 text-neon font-bold px-2.5 py-0.5 rounded border border-neon/40 uppercase tracking-widest">${safeStatus}</span>
                    </div>
                    <div class="text-xs sm:text-sm text-slate-200 ai-typewriter-target leading-relaxed whitespace-pre-line break-words"></div>
                </div>`;
        } else if (normIntent === 'CRYPTO') {
            contentHtml = `
                <div class="bg-black/70 border border-cyanAccent/45 rounded-2xl p-5 shadow-[0_0_25px_rgba(6,182,212,0.12)] relative overflow-hidden">
                    <div class="flex items-center gap-3 mb-3 border-b border-white/10 pb-2.5">
                        <span class="w-2 h-2 rounded-full bg-cyanAccent shadow-[0_0_8px_#06b6d4]"></span>
                        <h3 class="font-impact text-white uppercase tracking-widest text-base sm:text-lg leading-none">${safeModule}</h3>
                        <span class="ml-auto text-[9px] bg-cyanAccent/15 text-cyanAccent font-bold px-2.5 py-0.5 rounded border border-cyanAccent/40 uppercase tracking-widest">${safeStatus}</span>
                    </div>
                    <div class="text-xs sm:text-sm text-slate-200 ai-typewriter-target leading-relaxed whitespace-pre-line break-words"></div>
                </div>`;
        } else if (normIntent === 'PREDICTIONS') {
            contentHtml = `
                <div class="bg-black/70 border border-purpleAccent/45 rounded-2xl p-5 shadow-[0_0_25px_rgba(168,85,247,0.12)] relative overflow-hidden">
                    <div class="flex items-center gap-3 mb-3 border-b border-white/10 pb-2.5">
                        <span class="w-2 h-2 rounded-full bg-purpleAccent shadow-[0_0_8px_#a855f7]"></span>
                        <h3 class="font-impact text-white uppercase tracking-widest text-base sm:text-lg leading-none">${safeModule}</h3>
                        <span class="ml-auto text-[9px] bg-purpleAccent/15 text-purpleAccent font-bold px-2.5 py-0.5 rounded border border-purpleAccent/40 uppercase tracking-widest">${safeStatus}</span>
                    </div>
                    <div class="text-xs sm:text-sm text-slate-200 ai-typewriter-target leading-relaxed whitespace-pre-line break-words"></div>
                </div>`;
        } else {
            contentHtml = `
                <div class="bg-black/70 border border-brand/35 rounded-2xl p-5 shadow-lg">
                    <div class="text-[10px] font-bold text-brand uppercase tracking-widest mb-2.5 pb-2 border-b border-white/10 flex items-center justify-between">
                        <span class="flex items-center gap-2">
                            <span class="w-1.5 h-1.5 rounded-full bg-brand animate-pulse"></span>
                            TERMINAL AI CO-PILOT // ${safeModule}
                        </span>
                        <span class="text-slate-500">${safeStatus}</span>
                    </div>
                    <div class="text-xs sm:text-sm text-slate-200 ai-typewriter-target leading-relaxed whitespace-pre-line break-words"></div>
                </div>`;
        }

        chatWrapper.innerHTML = contentHtml;
        aiChatContainer.appendChild(chatWrapper);

        const target = chatWrapper.querySelector('.ai-typewriter-target');
        if (target) {
            typeAIWriterEffect(target, String(rawBody || ''));
        } else {
            scrollAIToBottom();
        }
    }

    function renderAIUserMessage(text) {
        const bubble = document.createElement('div');
        bubble.className = 'w-full md:w-2/3 max-w-2xl self-end text-right mt-1';
        bubble.innerHTML = `
            <div class="inline-block bg-cyanAccent/15 border border-cyanAccent/40 backdrop-blur-md rounded-2xl rounded-tr-sm px-4 py-3 text-xs sm:text-sm text-white shadow-lg text-left font-mono">
                <div class="text-[9px] text-cyanAccent uppercase tracking-widest mb-1">OPERATOR_PROMPT //</div>
                <div>${escapeAIHtml(text)}</div>
            </div>
        `;
        aiChatContainer.appendChild(bubble);
        scrollAIToBottom();
    }

    function renderAISystemLogs(id) {
        const logs = document.createElement('div');
        logs.id = id;
        logs.className = 'w-full self-start pl-4 py-2 font-mono';
        logs.innerHTML = `
            <div class="text-[10px] font-bold text-cyanAccent uppercase tracking-widest leading-relaxed animate-pulse">
                &gt; Intercepting telemetry query...<br>
                &gt; Routing to Master Terminal Node...<br>
                &gt; Synthesizing response<span class="animate-pulse">_</span>
            </div>
        `;
        aiChatContainer.appendChild(logs);
        scrollAIToBottom();
    }

    function renderAIError(msg) {
        const err = document.createElement('div');
        err.className = 'w-full self-start py-1 font-mono';
        err.innerHTML = `
            <div class="text-xs text-amber-300 font-bold uppercase tracking-wider border border-amber-500/40 bg-amber-500/10 p-4 rounded-2xl flex items-center gap-2.5">
                <span class="text-brand">⚠</span>
                <span>&gt; TERMINAL WARNING: ${escapeAIHtml(msg)}</span>
            </div>
        `;
        aiChatContainer.appendChild(err);
        scrollAIToBottom();
    }

    function formatAIResponseHtml(rawText) {
        const escaped = escapeAIHtml(rawText).replace(/\r\n?/g, '\n');
        // 1. Convert markdown bullet lines (* Item) to clean bullet characters
        let formatted = escaped.replace(/(^|\n)([ \t]*)\*[ \t]+/g, '$1$2• ');
        // 2. Convert **bold** into styled <strong>
        formatted = formatted.replace(/\*\*([^*\n]+?)\*\*/g, '<strong class="text-white font-bold">$1</strong>');
        // 3. Convert single *bold* into styled <strong>
        formatted = formatted.replace(/(^|[^*])\*([^\s*](?:[^*\n]*?[^\s*])?)\*(?!\*)/g, '$1<strong class="text-white font-bold">$2</strong>');
        return formatted;
    }

    window.formatTerminalAIResponseHtml = formatAIResponseHtml;

    function typeAIWriterEffect(element, text, speed = 10) {
        const normalized = String(text || '');
        element.innerHTML = '';
        let i = 0;

        function type() {
            if (i < normalized.length) {
                const nextStep = Math.min(normalized.length, i + 4);
                const partial = normalized.slice(0, nextStep);
                element.innerHTML = `${formatAIResponseHtml(partial)}<span class="text-cyanAccent">_</span>`;
                i = nextStep;
                scrollAIToBottom();
                setTimeout(type, speed);
            } else {
                element.innerHTML = formatAIResponseHtml(normalized);
                scrollAIToBottom();
            }
        }
        type();
    }

    function scrollAIToBottom() {
        if (aiChatContainer) {
            aiChatContainer.scrollTop = aiChatContainer.scrollHeight;
        }
    }

    function escapeAIHtml(unsafe) {
        return String(unsafe === null || unsafe === undefined ? '' : unsafe).replace(/[&<"'>]/g, function (m) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m];
        });
    }

    // 5. GLOBAL CROSS-PAGE TRIGGER HELPER
    window.openTerminalAIWithPrompt = function (promptText) {
        openAIModal();
        if (promptText && String(promptText).trim()) {
            const cleanPrompt = String(promptText).trim();
            if (aiQueryInput) {
                aiQueryInput.value = cleanPrompt;
            }
            setTimeout(() => {
                handleAIQuery(cleanPrompt);
            }, 120);
        }
    };

    // Expose global quota refresh hook so Auth Modal sign-in updates Copilot immediately
    window.refreshCopilotQuotaAuth = function () {
        detectCopilotUserTier();
    };

    // Initialize quota pill and detect Supabase tier
    refreshModalQuotaPill();
    detectCopilotUserTier();
}

// ----------------------------------------------------------------------
// GLOBAL GLASSMORPHIC SIGN-IN / SIGN-UP / RESET MODAL
// ----------------------------------------------------------------------
function injectAuthModal() {
    if (document.getElementById('terminal-auth-modal')) return;

    const isSubdir = ['/gridiron/', '/hardwood/', '/baseball/', '/hockey/', '/nascar/', '/sportsbook/', '/poker/', '/blackjack/', '/solitaire/', '/freecell/', '/lastcard/', '/sudoku/', '/Terminal_Tetris/', '/chess/', '/checkers/', '/yatzy/', '/shut-the-box/', '/tutorials/', '/nba/'].some(dir => window.location.pathname.includes(dir));
    const root = isSubdir ? '../' : '';

    const authModalHTML = `
        <div id="terminal-auth-modal" class="hidden pointer-events-none fixed inset-0 z-[1100] bg-background/80 backdrop-blur-md flex items-center justify-center p-4 opacity-0 transition-opacity duration-300">
            <div id="terminal-auth-card" class="bg-studio/95 backdrop-blur-2xl border border-white/15 rounded-3xl p-7 sm:p-8 max-w-md w-full shadow-[0_0_50px_rgba(0,0,0,0.8)] relative overflow-hidden transform scale-95 transition-all duration-300">

                <!-- Ambient Top Glow -->
                <div class="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full bg-brand/15 blur-[90px]"></div>
                <div class="pointer-events-none absolute -bottom-24 right-0 w-64 h-64 rounded-full bg-cyanAccent/10 blur-[90px]"></div>

                <!-- Close (X) Button -->
                <button type="button" id="close-auth-modal-btn" onclick="closeAuthModal()" class="absolute top-5 right-5 text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl p-2 transition-colors focus:outline-none cursor-pointer z-20" aria-label="Close Auth Modal">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M6 18L18 6M6 6l12 12"></path></svg>
                </button>

                <!-- Header: Logo + SYSTEM ACCESS + OPERATOR AUTHENTICATION -->
                <div class="text-center mb-6 relative z-10">
                    <div class="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-black/50 border border-white/15 shadow-[0_0_25px_rgba(245,158,11,0.2)] mb-3.5 p-2">
                        <img src="${root}assets/images/favicon.png" alt="Terminal Software" class="w-full h-full object-contain rounded-lg" onerror="this.src='${root}assets/images/teminal-logo.jpg'">
                    </div>
                    <h2 id="auth-modal-headline" class="font-heading text-2xl sm:text-3xl font-black text-white uppercase tracking-tight leading-none">
                        SYSTEM <span class="text-brand">ACCESS</span>
                    </h2>
                    <p id="auth-modal-subtitle" class="font-mono text-[11px] text-slate-400 mt-1.5 uppercase tracking-widest">
                        OPERATOR AUTHENTICATION
                    </p>
                </div>

                <!-- Google OAuth Button + Divider -->
                <div id="auth-modal-oauth-section" class="relative z-10 mb-5">
                    <button type="button" id="auth-modal-google-btn" class="w-full bg-white/5 hover:bg-white/10 text-white border border-white/15 hover:border-cyanAccent/50 font-bold py-3.5 px-4 rounded-xl transition-all duration-300 flex items-center justify-center gap-3 uppercase tracking-widest text-xs shadow-[0_0_18px_rgba(255,255,255,0.04)] cursor-pointer">
                        <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                        </svg>
                        <span>Continue with Google</span>
                    </button>

                    <div class="flex items-center gap-3 mt-5">
                        <div class="h-px bg-white/10 flex-grow"></div>
                        <span class="text-[10px] text-slate-500 font-mono uppercase tracking-widest">— OR —</span>
                        <div class="h-px bg-white/10 flex-grow"></div>
                    </div>
                </div>

                <!-- Feedback Banner (Error / Success) -->
                <div id="auth-modal-feedback" class="hidden relative z-10 mb-4 px-3.5 py-2.5 rounded-xl font-mono text-xs font-bold uppercase tracking-wide text-center border"></div>

                <!-- Email & Passphrase Form -->
                <form id="terminal-auth-modal-form" class="space-y-4 relative z-10">
                    <div id="auth-modal-handle-group" class="hidden">
                        <label for="auth-modal-handle" class="block text-[10px] font-mono font-bold text-slate-400 mb-1.5 uppercase tracking-widest">Operator Handle</label>
                        <input
                            type="text"
                            id="auth-modal-handle"
                            autocomplete="username"
                            placeholder="e.g. Matrix_Sniper"
                            class="w-full bg-background/90 border border-white/15 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-600 font-mono focus:outline-none focus:border-cyanAccent focus:ring-1 focus:ring-cyanAccent/40 transition-all"
                        >
                    </div>

                    <div>
                        <label for="auth-modal-email" class="block text-[10px] font-mono font-bold text-slate-400 mb-1.5 uppercase tracking-widest">Secure Email</label>
                        <input
                            type="email"
                            id="auth-modal-email"
                            required
                            autocomplete="email"
                            placeholder="operator@institution.com"
                            class="w-full bg-background/90 border border-white/15 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-600 font-mono focus:outline-none focus:border-cyanAccent focus:ring-1 focus:ring-cyanAccent/40 transition-all"
                        >
                    </div>

                    <div id="auth-modal-password-group">
                        <label for="auth-modal-password" class="block text-[10px] font-mono font-bold text-slate-400 mb-1.5 uppercase tracking-widest">Passphrase</label>
                        <input
                            type="password"
                            id="auth-modal-password"
                            required
                            autocomplete="current-password"
                            placeholder="••••••••••••"
                            class="w-full bg-background/90 border border-white/15 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-600 font-mono focus:outline-none focus:border-cyanAccent focus:ring-1 focus:ring-cyanAccent/40 transition-all"
                        >
                    </div>

                    <button
                        type="submit"
                        id="auth-modal-submit-btn"
                        class="w-full bg-brand hover:bg-cyanAccent text-background font-heading font-black text-sm py-3.5 rounded-xl shadow-[0_0_25px_rgba(245,158,11,0.35)] hover:shadow-[0_0_30px_rgba(6,182,212,0.45)] transition-all duration-300 uppercase tracking-widest cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed mt-2"
                    >
                        AUTHENTICATE
                    </button>
                </form>

                <!-- Mode Switcher Links -->
                <div class="mt-6 pt-5 border-t border-white/10 text-center relative z-10 flex flex-col gap-2.5">
                    <div class="flex flex-wrap items-center justify-center gap-3 text-[11px] font-mono uppercase tracking-wider">
                        <button type="button" id="auth-mode-link-signin" onclick="openAuthModal('signin')" class="text-cyanAccent font-bold hover:underline cursor-pointer hidden">
                            Sign In
                        </button>
                        <button type="button" id="auth-mode-link-signup" onclick="openAuthModal('signup')" class="text-slate-300 hover:text-brand font-bold transition-colors cursor-pointer">
                            Register New Account
                        </button>
                        <span id="auth-mode-sep" class="text-slate-600">•</span>
                        <button type="button" id="auth-mode-link-reset" onclick="openAuthModal('reset')" class="text-slate-400 hover:text-cyanAccent font-bold transition-colors cursor-pointer">
                            Reset Passphrase
                        </button>
                    </div>

                    <!-- Legal Footer Note -->
                    <p class="text-[10px] font-mono text-slate-500 leading-relaxed mt-1">
                        By authenticating, you agree to our
                        <a href="${root}tos.html" class="text-slate-400 hover:text-brand underline underline-offset-2">Terms of Service</a>
                        &amp;
                        <a href="${root}privacy.html" class="text-slate-400 hover:text-brand underline underline-offset-2">Privacy Policy</a>.
                    </p>
                </div>

            </div>
        </div>
    `;

    const wrapper = document.createElement('div');
    wrapper.innerHTML = authModalHTML;
    document.body.appendChild(wrapper.firstElementChild);

    let currentModalAuthMode = 'signin'; // 'signin' | 'signup' | 'reset'

    const modalEl = document.getElementById('terminal-auth-modal');
    const cardEl = document.getElementById('terminal-auth-card');
    const formEl = document.getElementById('terminal-auth-modal-form');
    const googleBtn = document.getElementById('auth-modal-google-btn');
    const oauthSection = document.getElementById('auth-modal-oauth-section');
    const feedbackEl = document.getElementById('auth-modal-feedback');
    const handleGroup = document.getElementById('auth-modal-handle-group');
    const handleInput = document.getElementById('auth-modal-handle');
    const emailInput = document.getElementById('auth-modal-email');
    const passwordGroup = document.getElementById('auth-modal-password-group');
    const passwordInput = document.getElementById('auth-modal-password');
    const submitBtn = document.getElementById('auth-modal-submit-btn');
    const subtitleEl = document.getElementById('auth-modal-subtitle');

    const linkSignin = document.getElementById('auth-mode-link-signin');
    const linkSignup = document.getElementById('auth-mode-link-signup');
    const linkReset = document.getElementById('auth-mode-link-reset');
    const linkSep = document.getElementById('auth-mode-sep');

    function showAuthFeedback(message, isSuccess = false) {
        if (!feedbackEl) return;
        feedbackEl.textContent = message;
        feedbackEl.classList.remove('hidden', 'bg-red-500/15', 'border-red-500/40', 'text-red-400', 'bg-neon/15', 'border-neon/40', 'text-neon');
        if (isSuccess) {
            feedbackEl.classList.add('bg-neon/15', 'border-neon/40', 'text-neon');
        } else {
            feedbackEl.classList.add('bg-red-500/15', 'border-red-500/40', 'text-red-400');
        }
    }

    function clearAuthFeedback() {
        if (!feedbackEl) return;
        feedbackEl.textContent = '';
        feedbackEl.classList.add('hidden');
    }

    function configureAuthModalMode(mode) {
        const norm = String(mode || 'signin').toLowerCase();
        if (norm === 'register' || norm === 'signup') {
            currentModalAuthMode = 'signup';
        } else if (norm === 'reset' || norm === 'forgot') {
            currentModalAuthMode = 'reset';
        } else {
            currentModalAuthMode = 'signin';
        }

        clearAuthFeedback();

        if (currentModalAuthMode === 'signin') {
            if (subtitleEl) subtitleEl.textContent = 'OPERATOR AUTHENTICATION';
            if (submitBtn) submitBtn.textContent = 'AUTHENTICATE';
            if (oauthSection) oauthSection.classList.remove('hidden');
            if (handleGroup) handleGroup.classList.add('hidden');
            if (handleInput) handleInput.required = false;
            if (passwordGroup) passwordGroup.classList.remove('hidden');
            if (passwordInput) passwordInput.required = true;

            if (linkSignin) linkSignin.classList.add('hidden');
            if (linkSignup) linkSignup.classList.remove('hidden');
            if (linkReset) linkReset.classList.remove('hidden');
            if (linkSep) linkSep.classList.remove('hidden');
        } else if (currentModalAuthMode === 'signup') {
            if (subtitleEl) subtitleEl.textContent = 'NEW OPERATOR PROVISIONING';
            if (submitBtn) submitBtn.textContent = 'INITIALIZE ACCOUNT';
            if (oauthSection) oauthSection.classList.remove('hidden');
            if (handleGroup) handleGroup.classList.remove('hidden');
            if (handleInput) handleInput.required = false;
            if (passwordGroup) passwordGroup.classList.remove('hidden');
            if (passwordInput) passwordInput.required = true;

            if (linkSignin) linkSignin.classList.remove('hidden');
            if (linkSignup) linkSignup.classList.add('hidden');
            if (linkReset) linkReset.classList.remove('hidden');
            if (linkSep) linkSep.classList.remove('hidden');
        } else if (currentModalAuthMode === 'reset') {
            if (subtitleEl) subtitleEl.textContent = 'PASSPHRASE RECOVERY PROTOCOL';
            if (submitBtn) submitBtn.textContent = 'SEND RESET LINK';
            if (oauthSection) oauthSection.classList.add('hidden');
            if (handleGroup) handleGroup.classList.add('hidden');
            if (handleInput) handleInput.required = false;
            if (passwordGroup) passwordGroup.classList.add('hidden');
            if (passwordInput) passwordInput.required = false;

            if (linkSignin) linkSignin.classList.remove('hidden');
            if (linkSignup) linkSignup.classList.remove('hidden');
            if (linkReset) linkReset.classList.add('hidden');
            if (linkSep) linkSep.classList.remove('hidden');
        }
    }

    function refreshAllAuthUIAfterLogin() {
        updateAuthStatus();
        syncStripeOperatorLinks();
        if (typeof window.refreshCopilotQuotaAuth === 'function') {
            window.refreshCopilotQuotaAuth();
        }
        if (typeof window.detectUserQuotaTier === 'function') {
            window.detectUserQuotaTier();
        }
    }

    window.openAuthModal = function (mode = 'signin') {
        if (!modalEl || !cardEl) return;
        configureAuthModalMode(mode);

        // Close mobile menu drawer if open
        const mobileMenu = document.getElementById('mobile-menu');
        if (mobileMenu && !mobileMenu.classList.contains('hidden')) {
            mobileMenu.classList.add('hidden');
        }

        modalEl.classList.remove('hidden', 'pointer-events-none');
        setTimeout(() => {
            modalEl.classList.remove('opacity-0');
            cardEl.classList.remove('scale-95');
            if (emailInput) emailInput.focus();
        }, 10);
    };

    window.closeAuthModal = function () {
        if (!modalEl || !cardEl) return;
        modalEl.classList.add('opacity-0', 'pointer-events-none');
        cardEl.classList.add('scale-95');
        setTimeout(() => {
            modalEl.classList.add('hidden');
        }, 280);
    };

    if (modalEl) {
        modalEl.addEventListener('click', (e) => {
            if (e.target === modalEl) window.closeAuthModal();
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modalEl && !modalEl.classList.contains('hidden')) {
            window.closeAuthModal();
        }
    });

    // Google OAuth Handler (returns directly to window.location.href)
    if (googleBtn) {
        googleBtn.addEventListener('click', async () => {
            clearAuthFeedback();
            const activeDb = window.db || (typeof db !== 'undefined' ? db : null);
            if (!activeDb || !activeDb.auth || typeof activeDb.auth.signInWithOAuth !== 'function') {
                showAuthFeedback('Supabase authentication client unavailable.', false);
                return;
            }
            try {
                googleBtn.disabled = true;
                const cleanReturnUrl = window.location.origin + window.location.pathname + window.location.search;
                const { error } = await activeDb.auth.signInWithOAuth({
                    provider: 'google',
                    options: {
                        redirectTo: cleanReturnUrl
                    }
                });
                if (error) throw error;
            } catch (err) {
                googleBtn.disabled = false;
                showAuthFeedback(err.message || 'Failed to initialize Google OAuth.', false);
            }
        });
    }

    // Form Submit Handler (signInWithPassword, signUp, resetPasswordForEmail)
    if (formEl) {
        formEl.addEventListener('submit', async (e) => {
            e.preventDefault();
            clearAuthFeedback();

            const activeDb = window.db || (typeof db !== 'undefined' ? db : null);
            if (!activeDb || !activeDb.auth) {
                showAuthFeedback('Database connection error. Please try again.', false);
                return;
            }

            const emailVal = emailInput ? emailInput.value.trim() : '';
            const passwordVal = passwordInput ? passwordInput.value : '';
            const handleVal = handleInput ? handleInput.value.trim() : '';

            if (!emailVal) {
                showAuthFeedback('Please enter a valid email address.', false);
                return;
            }

            const originalBtnText = submitBtn ? submitBtn.textContent : 'AUTHENTICATE';
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = 'PROCESSING...';
            }

            try {
                if (currentModalAuthMode === 'signin') {
                    if (typeof activeDb.auth.signInWithPassword !== 'function') {
                        throw new Error('Authentication service is still initializing. Please try again in a moment.');
                    }
                    const { data, error } = await activeDb.auth.signInWithPassword({
                        email: emailVal,
                        password: passwordVal
                    });
                    if (error) throw error;

                    showAuthFeedback('ACCESS GRANTED // SESSION VERIFIED', true);
                    refreshAllAuthUIAfterLogin();
                    setTimeout(() => {
                        window.closeAuthModal();
                        if (submitBtn) {
                            submitBtn.disabled = false;
                            submitBtn.textContent = originalBtnText;
                        }
                    }, 550);
                    return;
                } else if (currentModalAuthMode === 'signup') {
                    if (typeof activeDb.auth.signUp !== 'function') {
                        throw new Error('Authentication service is still initializing. Please try again in a moment.');
                    }
                    const signUpOptions = handleVal
                        ? { data: { operator_handle: handleVal } }
                        : undefined;
                    const { data, error } = await activeDb.auth.signUp({
                        email: emailVal,
                        password: passwordVal,
                        options: signUpOptions
                    });
                    if (error) throw error;

                    if (data && data.session) {
                        showAuthFeedback('OPERATOR ACCOUNT PROVISIONED // SIGNED IN', true);
                        refreshAllAuthUIAfterLogin();
                        setTimeout(() => {
                            window.closeAuthModal();
                        }, 700);
                    } else {
                        showAuthFeedback('ACCOUNT CREATED // CHECK YOUR EMAIL OR SIGN IN BELOW', true);
                        setTimeout(() => {
                            configureAuthModalMode('signin');
                            showAuthFeedback('REGISTRATION COMPLETE // ENTER PASSPHRASE TO SIGN IN', true);
                        }, 1200);
                    }
                } else if (currentModalAuthMode === 'reset') {
                    if (typeof activeDb.auth.resetPasswordForEmail !== 'function') {
                        throw new Error('Authentication service is still initializing. Please try again in a moment.');
                    }
                    const { error } = await activeDb.auth.resetPasswordForEmail(emailVal, {
                        redirectTo: window.location.origin + '/' + (isSubdir ? '' : '') + 'login.html'
                    });
                    if (error) throw error;

                    showAuthFeedback('RECOVERY LINK DISPATCHED // CHECK YOUR INBOX', true);
                }
            } catch (err) {
                showAuthFeedback(err.message || 'Authentication failed. Verify your credentials.', false);
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    if (currentModalAuthMode === 'signin') submitBtn.textContent = 'AUTHENTICATE';
                    else if (currentModalAuthMode === 'signup') submitBtn.textContent = 'INITIALIZE ACCOUNT';
                    else submitBtn.textContent = 'SEND RESET LINK';
                }
            }
        });
    }
}

// ----------------------------------------------------------------------
// UNIVERSAL VIEWPORT-FIT & FOCUS MODE SYSTEM (ALL TERMINAL ARCADE GAMES)
// ----------------------------------------------------------------------
function hasVisibleOverlayModal() {
    const modalSelectors = [
        '#terminal-auth-modal',
        '#terminal-ai-modal',
        '#results-modal',
        '#leaderboard-modal',
        '#promotion-modal',
        '#paytable-modal',
        '#wild-color-modal',
        '#rules-modal'
    ];
    for (let i = 0; i < modalSelectors.length; i++) {
        const el = document.querySelector(modalSelectors[i]);
        if (el && !el.classList.contains('hidden')) return true;
    }
    return false;
}

function isEditableEventTarget(target) {
    if (!target) return false;
    const tag = String(target.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target.isContentEditable);
}

function initGameViewportFitAndFocusMode() {
    if (!isTerminalGamePage()) return;

    document.body.classList.add('terminal-game-page');

    // 1. Inject shared viewport-fit & focus mode stylesheet
    if (!document.getElementById('terminal-viewport-fit')) {
        const styleEl = document.createElement('style');
        styleEl.id = 'terminal-viewport-fit';
        styleEl.textContent = `
            /* Hide touch-only on-screen pads on desktop/laptop mouse+keyboard devices */
            @media (min-width: 768px) and (hover: hover) and (pointer: fine) {
                .touch-controls-only {
                    display: none !important;
                }
            }

            /* Universal Mobile-First Zero-Scroll Layout Pass (phones 375px-430px, strictly <= 767px) */
            @media (max-width: 767px) {
                :root {
                    --tce-card-w: 54px;
                    --tce-card-h: 76px;
                    --tce-card-sm-w: 46px;
                    --tce-card-sm-h: 64px;
                    --tce-card-lg-w: 62px;
                    --tce-card-lg-h: 88px;
                }
                body.terminal-game-page #global-nav > div {
                    padding-left: 0.5rem !important;
                    padding-right: 0.5rem !important;
                }
                body.terminal-game-page #global-nav > div > div.h-20 {
                    height: 42px !important;
                    min-height: 42px !important;
                    padding-top: 0.2rem !important;
                    padding-bottom: 0.2rem !important;
                }
                body.terminal-game-page #global-nav img {
                    height: 1.55rem !important;
                }
                body.terminal-game-page #global-nav #mobile-menu-btn {
                    padding: 0.25rem !important;
                }
                body.terminal-game-page #global-nav #mobile-menu-btn svg {
                    width: 1.35rem !important;
                    height: 1.35rem !important;
                }
                body.terminal-game-page #terminal-focus-toggle-mobile-btn {
                    padding: 0.2rem 0.45rem !important;
                    font-size: 9px !important;
                }
                body.terminal-game-page main {
                    padding: 0.375rem 0.5rem !important;
                    gap: 0.35rem !important;
                    row-gap: 0.35rem !important;
                }
                body.terminal-game-page main > header {
                    padding: 0.42rem 0.55rem !important;
                    margin-bottom: 0.35rem !important;
                    gap: 0.35rem !important;
                    border-radius: 1rem !important;
                }
                body.terminal-game-page main > header > div:first-child {
                    gap: 0.35rem !important;
                }
                body.terminal-game-page main > header p,
                body.terminal-game-page .mobile-hide-sub,
                body.terminal-game-page p.subtitle,
                body.terminal-game-page [class*="-header-eyebrow"] {
                    display: none !important;
                }
                body.terminal-game-page main > header h1 {
                    font-size: 1rem !important;
                    line-height: 1.08 !important;
                }
                body.terminal-game-page main > header a,
                body.terminal-game-page main > header button {
                    padding: 0.22rem 0.48rem !important;
                    font-size: 9px !important;
                    line-height: 1.15 !important;
                    border-radius: 0.55rem !important;
                    white-space: nowrap !important;
                }
                /* Single-Row Compact Horizontal Telemetry Strip (~32px tall) */
                body.terminal-game-page [class*="kpi-strip"],
                body.terminal-game-page [class*="telemetry-bar"] {
                    display: flex !important;
                    flex-wrap: nowrap !important;
                    overflow-x: auto !important;
                    -webkit-overflow-scrolling: touch;
                    scrollbar-width: none;
                    gap: 0.28rem !important;
                    margin-top: 0.32rem !important;
                    padding-top: 0.32rem !important;
                    padding-bottom: 0.1rem !important;
                }
                body.terminal-game-page [class*="kpi-strip"]::-webkit-scrollbar,
                body.terminal-game-page [class*="telemetry-bar"]::-webkit-scrollbar {
                    display: none;
                }
                body.terminal-game-page [class*="kpi-strip"] > div,
                body.terminal-game-page [class*="telemetry-bar"] > div {
                    flex: 1 0 auto !important;
                    min-width: max-content !important;
                    padding: 0.18rem 0.48rem !important;
                    border-radius: 0.55rem !important;
                    gap: 0.3rem !important;
                    white-space: nowrap !important;
                }
                body.terminal-game-page [class*="kpi-strip"] > div > span:first-child,
                body.terminal-game-page [class*="telemetry-bar"] > div > span:first-child {
                    font-size: 8px !important;
                    letter-spacing: 0.04em !important;
                }
                body.terminal-game-page [class*="kpi-strip"] > div > span:last-child,
                body.terminal-game-page [class*="telemetry-bar"] > div > span:last-child {
                    font-size: 10.5px !important;
                    line-height: 1.1 !important;
                }

                /* Mobile Playing Card Scaling via CSS Variables */
                body.terminal-game-page .tce-card.tce-size-md {
                    width: var(--tce-card-w, 54px) !important;
                    height: var(--tce-card-h, 76px) !important;
                    padding: 0.22rem !important;
                    border-radius: 0.65rem !important;
                    flex-shrink: 0 !important;
                }
                body.terminal-game-page .tce-card.tce-size-sm {
                    width: var(--tce-card-sm-w, 46px) !important;
                    height: var(--tce-card-sm-h, 64px) !important;
                    padding: 0.18rem !important;
                    border-radius: 0.55rem !important;
                    flex-shrink: 0 !important;
                }
                body.terminal-game-page .tce-card.tce-size-lg {
                    width: var(--tce-card-lg-w, 62px) !important;
                    height: var(--tce-card-lg-h, 88px) !important;
                    padding: 0.26rem !important;
                    border-radius: 0.72rem !important;
                    flex-shrink: 0 !important;
                }
                body.terminal-game-page .tce-card .tce-rank {
                    font-size: 0.68rem !important;
                    line-height: 1 !important;
                }
                body.terminal-game-page .tce-card .tce-rank-bottom {
                    font-size: 0.58rem !important;
                    line-height: 1 !important;
                }
                body.terminal-game-page .tce-card .tce-suit-code {
                    display: none !important;
                }
                body.terminal-game-page .tce-card .tce-corner-suit svg {
                    width: 0.56rem !important;
                    height: 0.56rem !important;
                }
                body.terminal-game-page .tce-card .tce-center-emblem svg {
                    width: 1.15rem !important;
                    height: 1.15rem !important;
                }
                body.terminal-game-page .tce-color-card .tce-center-emblem {
                    width: 1.65rem !important;
                    height: 1.65rem !important;
                    border-radius: 0.45rem !important;
                }
                body.terminal-game-page .tce-color-card .tce-center-emblem span {
                    font-size: 0.92rem !important;
                }
                body.terminal-game-page .tce-color-card .tce-center-emblem svg {
                    width: 1rem !important;
                    height: 1rem !important;
                }
            }

            /* Compact Laptop Mode (e.g. 1366x768, 1920x1080 @ 125-150% scaling) */
            @media (max-height: 820px) and (min-width: 768px) {
                body.terminal-game-page #global-nav > div > div.h-20 {
                    height: 48px !important;
                    min-height: 48px !important;
                    padding-top: 0.375rem !important;
                    padding-bottom: 0.375rem !important;
                }
                body.terminal-game-page #global-nav img {
                    height: 1.85rem !important;
                }
                body.terminal-game-page #global-nav .font-heading {
                    font-size: 1rem !important;
                }
                body.terminal-game-page #desktop-auth-container button {
                    padding-top: 0.375rem !important;
                    padding-bottom: 0.375rem !important;
                    padding-left: 0.85rem !important;
                    padding-right: 0.85rem !important;
                }
                body.terminal-game-page main {
                    padding-top: 0.5rem !important;
                    padding-bottom: 0.5rem !important;
                    gap: 0.5rem !important;
                    row-gap: 0.5rem !important;
                }
                body.terminal-game-page main > header {
                    padding: 0.45rem 0.9rem !important;
                    margin-bottom: 0.5rem !important;
                }
                body.terminal-game-page main > header p {
                    display: none !important;
                }
                body.terminal-game-page main > header h1 {
                    font-size: 1.25rem !important;
                    line-height: 1.1 !important;
                }
            }

            /* Ultra-Compact Short Laptop Mode (max-height: 780px, e.g. 1366x768 or 1080p @ 150% with browser chrome) */
            @media (max-height: 780px) and (min-width: 768px) {
                :root {
                    --tce-card-w: 62px;
                    --tce-card-h: 88px;
                    --tce-card-sm-w: 52px;
                    --tce-card-sm-h: 74px;
                    --tce-card-lg-w: 72px;
                    --tce-card-lg-h: 102px;
                }
                body.terminal-game-page #global-nav > div > div.h-20 {
                    height: 42px !important;
                    min-height: 42px !important;
                    padding-top: 0.25rem !important;
                    padding-bottom: 0.25rem !important;
                }
                body.terminal-game-page #global-nav img {
                    height: 1.65rem !important;
                }
                body.terminal-game-page #global-nav .font-heading {
                    font-size: 0.95rem !important;
                }
                body.terminal-game-page #desktop-auth-container button,
                body.terminal-game-page #terminal-focus-toggle-btn {
                    padding-top: 0.28rem !important;
                    padding-bottom: 0.28rem !important;
                }
                body.terminal-game-page main {
                    padding-top: 0.375rem !important;
                    padding-bottom: 0.375rem !important;
                    gap: 0.4rem !important;
                    row-gap: 0.4rem !important;
                }
                body.terminal-game-page main > header {
                    padding: 0.375rem 0.75rem !important;
                    margin-bottom: 0.5rem !important;
                    gap: 0.45rem !important;
                }
                body.terminal-game-page main > header h1 {
                    font-size: 1.15rem !important;
                    line-height: 1.08 !important;
                }
                body.terminal-game-page [class*="kpi-strip"],
                body.terminal-game-page [class*="telemetry-bar"] {
                    gap: 0.35rem !important;
                }
                body.terminal-game-page [class*="kpi-strip"] > div,
                body.terminal-game-page [class*="telemetry-bar"] > div {
                    padding: 0.2rem 0.6rem !important;
                }

                /* Responsive TerminalCardEngine card sizing via CSS variables */
                body.terminal-game-page .tce-card.tce-size-md {
                    width: var(--tce-card-w, 62px) !important;
                    height: var(--tce-card-h, 88px) !important;
                    padding: 0.28rem !important;
                    border-radius: 0.75rem !important;
                }
                body.terminal-game-page .tce-card.tce-size-sm {
                    width: var(--tce-card-sm-w, 52px) !important;
                    height: var(--tce-card-sm-h, 74px) !important;
                    padding: 0.22rem !important;
                    border-radius: 0.65rem !important;
                }
                body.terminal-game-page .tce-card.tce-size-lg {
                    width: var(--tce-card-lg-w, 72px) !important;
                    height: var(--tce-card-lg-h, 102px) !important;
                    padding: 0.32rem !important;
                    border-radius: 0.85rem !important;
                }
                body.terminal-game-page .tce-card .tce-rank {
                    font-size: 0.72rem !important;
                    line-height: 1 !important;
                }
                body.terminal-game-page .tce-card .tce-rank-bottom {
                    font-size: 0.62rem !important;
                    line-height: 1 !important;
                }
                body.terminal-game-page .tce-card .tce-corner-suit svg {
                    width: 0.62rem !important;
                    height: 0.62rem !important;
                }
                body.terminal-game-page .tce-card .tce-center-emblem svg {
                    width: 1.35rem !important;
                    height: 1.35rem !important;
                }
                body.terminal-game-page .tce-color-card .tce-center-emblem {
                    width: 1.95rem !important;
                    height: 1.95rem !important;
                    border-radius: 0.55rem !important;
                }
                body.terminal-game-page .tce-color-card .tce-center-emblem span {
                    font-size: 1.05rem !important;
                }
                body.terminal-game-page .tce-color-card .tce-center-emblem svg {
                    width: 1.15rem !important;
                    height: 1.15rem !important;
                }
            }

            /* Universal Focus Mode: full viewport gameplay */
            body.terminal-focus-mode #global-nav,
            body.terminal-focus-mode #global-footer {
                display: none !important;
            }
            body.terminal-focus-mode main {
                padding-top: 0.45rem !important;
                padding-bottom: 0.45rem !important;
                gap: 0.45rem !important;
                row-gap: 0.45rem !important;
                min-height: 100svh;
            }
            body.terminal-focus-mode main > header {
                padding: 0.4rem 0.85rem !important;
                margin-bottom: 0.4rem !important;
            }
            @media (min-width: 768px) {
                body.terminal-focus-mode main > header {
                    padding-right: 9.75rem !important;
                }
                body.terminal-focus-mode main > header button,
                body.terminal-focus-mode main > header a {
                    padding-top: 0.28rem !important;
                    padding-bottom: 0.28rem !important;
                    padding-left: 0.55rem !important;
                    padding-right: 0.55rem !important;
                    font-size: 10px !important;
                    white-space: nowrap !important;
                }
            }
            @media (min-width: 1024px) {
                body.terminal-focus-mode main > header,
                body.terminal-focus-mode main > header > div {
                    flex-wrap: nowrap !important;
                }
            }
            body.terminal-focus-mode main > header p {
                display: none !important;
            }
            body.terminal-focus-mode main > header h1 {
                font-size: 1.2rem !important;
                line-height: 1.1 !important;
            }

            /* Floating top-right Exit Focus + Fullscreen pill */
            #terminal-focus-pill {
                display: none;
                position: fixed;
                top: 0.55rem;
                right: 0.75rem;
                z-index: 950;
                align-items: center;
                gap: 0.35rem;
                padding: 0.22rem;
                border-radius: 9999px;
                background: rgba(2, 6, 23, 0.86);
                backdrop-filter: blur(12px);
                -webkit-backdrop-filter: blur(12px);
                border: 1px solid rgba(6, 182, 212, 0.45);
                box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55), 0 0 18px rgba(6, 182, 212, 0.2);
            }
            body.terminal-focus-mode #terminal-focus-pill {
                display: inline-flex;
            }
            #terminal-focus-pill button {
                font-family: "Space Mono", monospace;
                font-size: 10px;
                font-weight: 700;
                letter-spacing: 0.08em;
                text-transform: uppercase;
                border-radius: 9999px;
                cursor: pointer;
                transition: all 150ms ease;
            }
        `;
        document.head.appendChild(styleEl);
    }

    // 2. Inject floating Exit Focus + Fullscreen pill
    if (!document.getElementById('terminal-focus-pill')) {
        const pill = document.createElement('div');
        pill.id = 'terminal-focus-pill';
        pill.setAttribute('role', 'region');
        pill.setAttribute('aria-label', 'Focus Mode Controls');
        pill.innerHTML = `
            <button type="button" id="terminal-fullscreen-btn" onclick="toggleTerminalFullscreen()" aria-label="Toggle Fullscreen" title="Toggle Fullscreen" class="px-2 py-1 text-slate-300 hover:text-cyanAccent hover:bg-white/10 flex items-center justify-center">
                <svg id="terminal-fs-icon-expand" class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>
                </svg>
                <svg id="terminal-fs-icon-compress" class="w-3.5 h-3.5 hidden" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/>
                </svg>
            </button>
            <span class="w-px h-3.5 bg-white/15" aria-hidden="true"></span>
            <button type="button" id="terminal-exit-focus-btn" onclick="toggleTerminalFocusMode(false)" aria-label="Exit Focus Mode" title="Exit Focus Mode (Esc / F)" class="px-2.5 py-1 bg-cyanAccent/15 hover:bg-rose-500/25 text-cyanAccent hover:text-rose-200 border border-cyanAccent/35 hover:border-rose-400/50 flex items-center gap-1 whitespace-nowrap">
                <span aria-hidden="true">✕</span>
                <span>EXIT FOCUS</span>
            </button>
        `;
        document.body.appendChild(pill);
    }

    function syncFocusButtonState() {
        const active = document.body.classList.contains('terminal-focus-mode');
        const deskBtn = document.getElementById('terminal-focus-toggle-btn');
        const mobBtn = document.getElementById('terminal-focus-toggle-mobile-btn');
        if (deskBtn) deskBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
        if (mobBtn) mobBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }

    function syncFullscreenIcons() {
        const isFs = Boolean(document.fullscreenElement);
        const expandIcon = document.getElementById('terminal-fs-icon-expand');
        const compressIcon = document.getElementById('terminal-fs-icon-compress');
        const fsBtn = document.getElementById('terminal-fullscreen-btn');
        if (expandIcon) expandIcon.classList.toggle('hidden', isFs);
        if (compressIcon) compressIcon.classList.toggle('hidden', !isFs);
        if (fsBtn) fsBtn.setAttribute('aria-pressed', isFs ? 'true' : 'false');
    }

    window.toggleTerminalFocusMode = function (forceState) {
        const nextActive = typeof forceState === 'boolean'
            ? forceState
            : !document.body.classList.contains('terminal-focus-mode');
        document.body.classList.toggle('terminal-focus-mode', nextActive);
        syncFocusButtonState();

        if (!nextActive && document.fullscreenElement && typeof document.exitFullscreen === 'function') {
            document.exitFullscreen().catch(() => {});
        }
        window.dispatchEvent(new Event('resize'));
    };

    window.toggleTerminalFullscreen = function () {
        if (!document.fullscreenElement) {
            if (document.documentElement && typeof document.documentElement.requestFullscreen === 'function') {
                document.documentElement.requestFullscreen().catch(() => {});
            }
        } else if (typeof document.exitFullscreen === 'function') {
            document.exitFullscreen().catch(() => {});
        }
    };

    document.addEventListener('fullscreenchange', syncFullscreenIcons);

    // 3. Keyboard shortcuts: F to toggle Focus Mode, Escape to exit Focus Mode
    if (!window.__terminalFocusKeyBound) {
        window.__terminalFocusKeyBound = true;
        document.addEventListener('keydown', (e) => {
            if (isEditableEventTarget(e.target)) return;

            if (e.key === 'Escape') {
                if (document.body.classList.contains('terminal-focus-mode') && !hasVisibleOverlayModal()) {
                    e.preventDefault();
                    window.toggleTerminalFocusMode(false);
                }
                return;
            }

            if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) {
                if (hasVisibleOverlayModal()) return;
                e.preventDefault();
                window.toggleTerminalFocusMode();
            }
        });
    }
}

// ----------------------------------------------------------------------
// MOBILE WEB APP LAUNCH, SAFE-AREA POLISH, SW & IN-APP PWA INSTALL UI
// ----------------------------------------------------------------------
function injectMobilePWAPolish() {
    if (typeof document === 'undefined' || !document.head || typeof document.createElement !== 'function' || typeof document.getElementById !== 'function') return;
    if (document.getElementById('terminal-pwa-polish')) return;

    const styleEl = document.createElement('style');
    styleEl.id = 'terminal-pwa-polish';
    styleEl.textContent = `
        html {
            background-color: #020617 !important;
            color-scheme: dark;
            overflow-x: clip !important;
            overflow-y: auto;
            height: auto;
            overscroll-behavior-y: none;
            -webkit-tap-highlight-color: transparent;
        }
        body {
            background-color: #020617;
            overflow-x: clip !important;
            overflow-y: visible;
            min-height: 100svh;
            height: auto;
            overscroll-behavior-y: none;
            -webkit-tap-highlight-color: transparent;
        }
        @keyframes terminalPwaFadeIn {
            from { opacity: 0.01; }
            to { opacity: 1; }
        }
        body {
            animation: terminalPwaFadeIn 160ms ease-out;
        }
        @media (prefers-reduced-motion: reduce) {
            body {
                animation: none !important;
            }
        }
        /* Standalone iOS/Android Safe-Area Insets (Dynamic Island / Notch / Home Bar) */
        #global-nav {
            padding-top: env(safe-area-inset-top, 0px);
        }
        #global-footer {
            padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 1.5rem);
        }
        #cookie-banner,
        .touch-controls-only,
        .bj-controls-dock,
        [data-mobile-bottom-bar] {
            padding-bottom: max(env(safe-area-inset-bottom, 0px), 0.35rem);
        }
        #terminal-focus-pill {
            top: calc(env(safe-area-inset-top, 0px) + 0.55rem);
        }
        /* Prevent iOS Safari input auto-zoom on mobile (< 768px) */
        @media (max-width: 767px) {
            input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="hidden"]),
            select,
            textarea {
                font-size: max(16px, 1rem) !important;
            }
        }
    `;
    document.head.appendChild(styleEl);

    if (!window.__terminalPwaPageshowBound) {
        window.__terminalPwaPageshowBound = true;
        window.addEventListener('pageshow', (e) => {
            if (e.persisted && document.body) {
                document.body.style.opacity = '1';
            }
        });
    }
}

function registerTerminalServiceWorker() {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    if (window.location.protocol === 'file:' || window.__terminalSwRegistered) return;
    window.__terminalSwRegistered = true;

    const registerNow = () => {
        navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
            .then((reg) => {
                if (reg && typeof reg.update === 'function') {
                    reg.update().catch(() => {});
                }
            })
            .catch(() => {});
    };

    if (document.readyState === 'complete') {
        registerNow();
    } else {
        window.addEventListener('load', registerNow, { once: true });
    }
}

const TERMINAL_PWA_DISMISS_KEY = 'terminal_pwa_dismissed';
const TERMINAL_PWA_DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const TERMINAL_PWA_BANNER_DELAY_MS = 3000; // 3-second delay

function isTerminalStandaloneMode(win) {
    const w = win || (typeof window !== 'undefined' ? window : null);
    if (!w) return false;
    try {
        if (w.matchMedia && w.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (_e) {}
    return Boolean(w.navigator && w.navigator.standalone === true);
}

function isTerminalIOSSafari(nav) {
    const n = nav || (typeof navigator !== 'undefined' ? navigator : null);
    if (!n) return false;
    return /iphone|ipad|ipod/i.test(n.userAgent || '') && !n.standalone;
}

function isPwaBannerDismissedRecently(storage, nowMs) {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return false;
    try {
        const raw = store.getItem(TERMINAL_PWA_DISMISS_KEY);
        if (!raw) return false;
        const ts = Number(raw);
        if (!Number.isFinite(ts) || ts <= 0) return false;
        const now = typeof nowMs === 'number' ? nowMs : Date.now();
        return (now - ts) < TERMINAL_PWA_DISMISS_TTL_MS;
    } catch (_e) {
        return false;
    }
}

function markPwaBannerDismissed(storage, nowMs) {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return;
    try {
        const now = typeof nowMs === 'number' ? nowMs : Date.now();
        store.setItem(TERMINAL_PWA_DISMISS_KEY, String(now));
    } catch (_e) {}
}

// Early capture of beforeinstallprompt in case browser fires it before DOMContentLoaded
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function' && !window.__terminalEarlyInstallPromptBound) {
    window.__terminalEarlyInstallPromptBound = true;
    window._deferredInstallPrompt = window._deferredInstallPrompt || null;
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        window._deferredInstallPrompt = e;
        if (typeof window.__terminalOnBeforeInstallPrompt === 'function') {
            window.__terminalOnBeforeInstallPrompt(e);
        }
    });
    window.addEventListener('appinstalled', () => {
        window._deferredInstallPrompt = null;
        if (typeof window.__terminalOnAppInstalled === 'function') {
            window.__terminalOnAppInstalled();
        }
    });
}

function initPWAInstallUI() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (typeof document.createElement !== 'function') return;

    const isSubdir = isTerminalGamePage() || window.location.pathname.includes('/tutorials/') || window.location.pathname.includes('/nba/');
    const root = isSubdir ? '../' : '/';
    const faviconSrc = `${root}favicon.svg`;

    let bannerTimerId = null;

    function clearBannerTimer() {
        if (bannerTimerId !== null) {
            clearTimeout(bannerTimerId);
            bannerTimerId = null;
        }
    }

    function hideInstallBanner(persistDismiss) {
        clearBannerTimer();
        if (persistDismiss) {
            markPwaBannerDismissed();
        }
        const existing = document.getElementById('terminal-pwa-banner');
        if (!existing) return;
        existing.classList.add('opacity-0', 'translate-y-4', 'md:-translate-y-4', 'pointer-events-none');
        existing.classList.remove('opacity-100', 'translate-y-0');
        setTimeout(() => {
            if (existing.parentNode) existing.remove();
        }, 260);
    }

    function syncInstallButtons() {
        const deskBtn = document.getElementById('terminal-pwa-install-btn');
        const mobBtn = document.getElementById('terminal-pwa-install-mobile-btn');
        const show = !isTerminalStandaloneMode() && Boolean(window._deferredInstallPrompt);

        [deskBtn, mobBtn].forEach((btn) => {
            if (!btn) return;
            btn.classList.toggle('hidden', !show);
            btn.classList.toggle('flex', show);
        });
    }

    async function triggerNativeInstall() {
        const promptEvent = window._deferredInstallPrompt;
        if (!promptEvent || typeof promptEvent.prompt !== 'function') {
            syncInstallButtons();
            return;
        }
        try {
            await promptEvent.prompt();
            if (promptEvent.userChoice) {
                await promptEvent.userChoice;
            }
        } catch (_e) {}
        window._deferredInstallPrompt = null;
        hideInstallBanner(false);
        syncInstallButtons();
    }

    function showInstallBanner(mode) {
        if (isTerminalStandaloneMode() || isPwaBannerDismissedRecently()) return;
        if (mode === 'native' && !window._deferredInstallPrompt) return;
        if (mode === 'ios' && !isTerminalIOSSafari()) return;

        // Avoid duplicate banner
        const existing = document.getElementById('terminal-pwa-banner');
        if (existing) existing.remove();

        const isIOSMode = mode === 'ios';
        const actionHtml = isIOSMode
            ? `
                <div class="mt-3 flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] border border-cyanAccent/25 px-2.5 py-2">
                    <div class="text-[11px] font-mono text-slate-200 leading-snug">
                        <span class="whitespace-nowrap">Tap Share <svg class="w-3.5 h-3.5 text-cyanAccent inline-block align-[-2px] mx-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg></span>
                        <span>&rarr; <strong class="text-white whitespace-nowrap">&ldquo;Add to Home Screen&rdquo;</strong></span>
                    </div>
                    <button type="button" id="terminal-pwa-ios-gotit" class="shrink-0 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-[#06b6d4] to-[#10b981] text-[#020617] font-heading font-black text-[10px] uppercase tracking-wider hover:brightness-110 transition cursor-pointer shadow-[0_0_12px_rgba(16,185,129,0.3)]">
                        GOT IT
                    </button>
                </div>
            `
            : `
                <div class="mt-3 flex items-center gap-2">
                    <button type="button" id="terminal-pwa-banner-install-btn" class="flex-1 py-2 px-3.5 rounded-xl bg-gradient-to-r from-[#06b6d4] via-[#14b8a6] to-[#10b981] hover:brightness-110 text-[#020617] font-heading font-black text-xs uppercase tracking-widest transition-all shadow-[0_0_20px_rgba(6,182,212,0.38)] cursor-pointer flex items-center justify-center gap-1.5">
                        <span aria-hidden="true">⬇</span>
                        <span>INSTALL</span>
                    </button>
                    <button type="button" id="terminal-pwa-banner-later-btn" class="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-400 hover:text-white font-mono text-[10px] font-bold uppercase tracking-wider transition cursor-pointer">
                        LATER
                    </button>
                </div>
            `;

        const banner = document.createElement('aside');
        banner.id = 'terminal-pwa-banner';
        banner.setAttribute('role', 'region');
        banner.setAttribute('aria-label', 'Install Terminal Software App');
        banner.setAttribute('data-pwa-mode', mode);
        banner.className = [
            'fixed z-[1060] transition-all duration-300 ease-out',
            'left-1/2 -translate-x-1/2 w-[calc(100vw-1.5rem)] max-w-[390px]',
            'md:left-auto md:translate-x-0 md:right-5 md:top-[84px] md:bottom-auto md:w-[370px]',
            'opacity-0 translate-y-4 md:-translate-y-4 pointer-events-none'
        ].join(' ');
        // Keep mobile banner cleanly above the iOS/Android safe-area home bar
        banner.style.bottom = 'calc(env(safe-area-inset-bottom, 0px) + 0.85rem)';

        banner.innerHTML = `
            <div class="relative overflow-hidden rounded-2xl bg-[#0f172a]/95 backdrop-blur-xl border border-cyanAccent/40 p-3.5 shadow-[0_14px_40px_rgba(2,6,23,0.85),0_0_24px_rgba(6,182,212,0.18)]">
                <div class="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full bg-cyanAccent/15 blur-2xl"></div>
                <div class="pointer-events-none absolute -bottom-10 -left-10 w-28 h-28 rounded-full bg-emerald-400/10 blur-2xl"></div>
                <div class="relative z-10 flex items-start gap-3">
                    <img src="${faviconSrc}" alt="Terminal Software" class="w-11 h-11 rounded-xl shrink-0 border border-brand/35 shadow-[0_0_14px_rgba(245,158,11,0.25)] bg-[#020617]">
                    <div class="min-w-0 flex-1 pr-5">
                        <div class="font-heading text-xs sm:text-[13px] font-black uppercase tracking-wider text-white leading-tight">
                            INSTALL TERMINAL SOFTWARE
                        </div>
                        <p class="mt-1 font-mono text-[11px] text-slate-300 leading-snug">
                            Instant access to Terminal AI, Live Ledger &amp; 15 Arcade Games
                        </p>
                    </div>
                    <button type="button" id="terminal-pwa-banner-close" aria-label="Dismiss Install Banner" class="absolute -top-0.5 -right-0.5 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition cursor-pointer leading-none text-sm font-bold">
                        &#10005;
                    </button>
                </div>
                <div class="relative z-10">
                    ${actionHtml}
                </div>
            </div>
        `;

        document.body.appendChild(banner);

        // On desktop (>= 768px), clear inline bottom so md:top-[84px] controls position cleanly
        const syncPosition = () => {
            if (window.innerWidth >= 768) {
                banner.style.bottom = '';
            } else {
                banner.style.bottom = 'calc(env(safe-area-inset-bottom, 0px) + 0.85rem)';
            }
        };
        syncPosition();
        if (!window.__terminalPwaResizeBound) {
            window.__terminalPwaResizeBound = true;
            window.addEventListener('resize', () => {
                const el = document.getElementById('terminal-pwa-banner');
                if (!el) return;
                el.style.bottom = window.innerWidth >= 768 ? '' : 'calc(env(safe-area-inset-bottom, 0px) + 0.85rem)';
            });
        }

        const closeBtn = banner.querySelector('#terminal-pwa-banner-close');
        const laterBtn = banner.querySelector('#terminal-pwa-banner-later-btn');
        const iosGotItBtn = banner.querySelector('#terminal-pwa-ios-gotit');
        const installBtn = banner.querySelector('#terminal-pwa-banner-install-btn');

        if (closeBtn) closeBtn.addEventListener('click', () => hideInstallBanner(true));
        if (laterBtn) laterBtn.addEventListener('click', () => hideInstallBanner(true));
        if (iosGotItBtn) iosGotItBtn.addEventListener('click', () => hideInstallBanner(true));
        if (installBtn) installBtn.addEventListener('click', triggerNativeInstall);

        requestAnimationFrame(() => {
            banner.classList.remove('opacity-0', 'translate-y-4', 'md:-translate-y-4', 'pointer-events-none');
            banner.classList.add('opacity-100', 'translate-y-0');
        });
    }

    function scheduleInstallBanner(mode) {
        if (isTerminalStandaloneMode() || isPwaBannerDismissedRecently()) return;
        clearBannerTimer();
        bannerTimerId = setTimeout(() => {
            bannerTimerId = null;
            showInstallBanner(mode);
        }, TERMINAL_PWA_BANNER_DELAY_MS);
    }

    ['terminal-pwa-install-btn', 'terminal-pwa-install-mobile-btn'].forEach((id) => {
        const btn = document.getElementById(id);
        if (btn && !btn.dataset.pwaBound) {
            btn.dataset.pwaBound = '1';
            btn.addEventListener('click', triggerNativeInstall);
        }
    });

    window.__terminalOnBeforeInstallPrompt = () => {
        syncInstallButtons();
        scheduleInstallBanner('native');
    };

    window.__terminalOnAppInstalled = () => {
        window._deferredInstallPrompt = null;
        hideInstallBanner(false);
        syncInstallButtons();
    };

    // Subtle offline banner only when connectivity drops
    function syncOfflineToast() {
        const offline = navigator.onLine === false;
        let toast = document.getElementById('terminal-offline-toast');
        if (!offline) {
            if (toast) toast.remove();
            return;
        }
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'terminal-offline-toast';
            toast.setAttribute('role', 'status');
            toast.setAttribute('data-mobile-bottom-bar', 'true');
            toast.className = 'fixed bottom-3 left-3 z-[1050] flex items-center gap-2 rounded-xl bg-amber-500/95 text-background px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider shadow-lg';
            toast.innerHTML = '<span class="h-2 w-2 rounded-full bg-background animate-pulse"></span><span>Offline Mode — Cached View</span>';
            document.body.appendChild(toast);
        }
    }

    if (!window.__terminalOfflineListenersBound) {
        window.__terminalOfflineListenersBound = true;
        window.addEventListener('online', syncOfflineToast);
        window.addEventListener('offline', syncOfflineToast);
    }

    syncInstallButtons();
    syncOfflineToast();

    // If beforeinstallprompt already fired before DOMContentLoaded, schedule native banner now;
    // otherwise on iOS Safari (non-standalone), schedule the iOS fallback banner after 3 seconds.
    if (!isTerminalStandaloneMode()) {
        if (window._deferredInstallPrompt) {
            scheduleInstallBanner('native');
        } else if (isTerminalIOSSafari()) {
            scheduleInstallBanner('ios');
        }
    }
}

// Slide-out left sidebar drawer controller (< 1024px)
function toggleMobileSidebar(forceOpen) {
    const sidebar = document.getElementById('mobile-sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (!sidebar) return false;

    const currentlyClosed = sidebar.classList.contains('-translate-x-full');
    const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : currentlyClosed;

    if (shouldOpen) {
        sidebar.classList.remove('-translate-x-full');
        if (backdrop) {
            backdrop.classList.remove('hidden', 'pointer-events-none');
        }
    } else {
        sidebar.classList.add('-translate-x-full');
        if (backdrop) {
            backdrop.classList.add('hidden', 'pointer-events-none');
        }
    }

    document.querySelectorAll('[data-sidebar-toggle]').forEach((btn) => {
        btn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
    });

    return shouldOpen;
}

function initMobileSidebarDrawer() {
    const sidebar = document.getElementById('mobile-sidebar');
    if (!sidebar || sidebar.dataset.drawerBound === 'true') return;
    sidebar.dataset.drawerBound = 'true';

    // Auto-close drawer whenever a user taps any nav link or tab button on < 1024px
    sidebar.addEventListener('click', (event) => {
        if (window.innerWidth >= 1024) return;
        const interactive = event.target.closest('a, button');
        if (!interactive) return;
        if (interactive.hasAttribute('data-sidebar-close')) return;
        toggleMobileSidebar(false);
    });

    if (!window.__terminalSidebarGlobalListenersBound) {
        window.__terminalSidebarGlobalListenersBound = true;
        window.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && window.innerWidth < 1024) {
                toggleMobileSidebar(false);
            }
        });
        window.addEventListener('resize', () => {
            if (window.innerWidth >= 1024) {
                const sb = document.getElementById('mobile-sidebar');
                const bd = document.getElementById('sidebar-backdrop');
                if (sb && !sb.classList.contains('-translate-x-full')) {
                    sb.classList.add('-translate-x-full');
                }
                if (bd) {
                    bd.classList.add('hidden', 'pointer-events-none');
                }
                document.querySelectorAll('[data-sidebar-toggle]').forEach((btn) => {
                    btn.setAttribute('aria-expanded', 'false');
                });
            }
        });
    }
}

// Inject dark-mode PWA styles immediately to prevent white flash on launch
injectMobilePWAPolish();

window.TERMINAL_GAME_SUBDIRS = TERMINAL_GAME_SUBDIRS;
window.isThirdPartyExtensionError = isThirdPartyExtensionError;
window.isTerminalGamePage = isTerminalGamePage;
window.updateAuthStatus = updateAuthStatus;
window.injectMobilePWAPolish = injectMobilePWAPolish;
window.isTerminalStandaloneMode = isTerminalStandaloneMode;
window.isTerminalIOSSafari = isTerminalIOSSafari;
window.isPwaBannerDismissedRecently = isPwaBannerDismissedRecently;
window.markPwaBannerDismissed = markPwaBannerDismissed;
window.toggleMobileSidebar = toggleMobileSidebar;
window.closeMobileSidebar = () => toggleMobileSidebar(false);

// Ensure components populate right after load
function setupSmartNavbar() {
    injectMobilePWAPolish();
    renderGlobalComponents();
    injectAuthModal(); // Inject Global Glassmorphic Sign-In Modal
    updateAuthStatus();
    injectTerminalAICopilot(); // Inject AI Modal globally
    syncStripeOperatorLinks(); // Hydrate Stripe checkout CTAs with signed-in user email
    initGameViewportFitAndFocusMode(); // Inject Viewport-Fit & Focus Mode on game pages
    initMobileSidebarDrawer(); // Wire slide-out left drawer auto-close & Escape/resize guards
    initPWAInstallUI(); // Wire floating PWA Install banner, iOS fallback & navbar button
    registerTerminalServiceWorker(); // Ensure Network-First SW is registered site-wide
}

document.addEventListener('DOMContentLoaded', () => {
    injectGEOSchema();
    setupSmartNavbar();
});



