// --- 1. GLOBAL SUPABASE INITIALIZATION ---
// This creates the database connection and exposes it globally so ALL your HTML pages can use it.
const supabaseUrl = 'https://pkyvpckvpnfksykhuqew.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBreXZwY2t2cG5ma3N5a2h1cWV3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY1NzY2MzUsImV4cCI6MjA5MjE1MjYzNX0.k1dOad6WRSmTnuc1__cWDEtZCHN89vDQvOyyH5OWUHo';

// Pure auth-routing guard helpers (never redirect on TOKEN_REFRESHED or non-login pages)
function isLoginPagePath(pathname) {
    const clean = String(pathname || '').split('?')[0].split('#')[0].toLowerCase();
    return clean.endsWith('/login.html') || clean === 'login.html' || clean.endsWith('/login');
}

function shouldRedirectToHubOnAuth(event, pathname) {
    if (!isLoginPagePath(pathname)) return false;
    if (event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') return false;
    return event === 'SIGNED_IN';
}

if (typeof module === 'object' && module.exports) {
    module.exports = { isLoginPagePath, shouldRedirectToHubOnAuth };
}

if (typeof window !== 'undefined') {
    window.isLoginPagePath = isLoginPagePath;
    window.shouldRedirectToHubOnAuth = shouldRedirectToHubOnAuth;

    let resolveSupabaseReady = null;
    const supabaseReadyPromise = new Promise((resolve) => {
        resolveSupabaseReady = resolve;
    });

    let realClientMounted = false;
    let authListenerAttached = false;

    function attachSafeAuthListener(client) {
        if (authListenerAttached || !client || !client.auth || typeof client.auth.onAuthStateChange !== 'function') return;
        authListenerAttached = true;
        client.auth.onAuthStateChange((event, session) => {
            // Never redirect on TOKEN_REFRESHED or while browsing non-login pages.
            if (typeof window.updateAuthStatus === 'function') {
                window.updateAuthStatus();
            }
            if (typeof window.setupSmartNavbar === 'function' && !document.getElementById('desktop-auth-container')) {
                window.setupSmartNavbar();
            }
            if (session && shouldRedirectToHubOnAuth(event, window.location.pathname)) {
                window.location.href = 'terminal-ai.html';
            }
        });
    }

    function createFallbackDb() {
        const emptyQuery = {
            select: () => emptyQuery,
            insert: () => emptyQuery,
            update: () => emptyQuery,
            delete: () => emptyQuery,
            eq: () => emptyQuery,
            neq: () => emptyQuery,
            gt: () => emptyQuery,
            gte: () => emptyQuery,
            lt: () => emptyQuery,
            lte: () => emptyQuery,
            in: () => emptyQuery,
            is: () => emptyQuery,
            ilike: () => emptyQuery,
            order: () => emptyQuery,
            limit: () => emptyQuery,
            single: async () => ({ data: null, error: null }),
            maybeSingle: async () => ({ data: null, error: null }),
            then: (resolve) => Promise.resolve({ data: [], count: 0, error: null }).then(resolve)
        };
        return {
            auth: {
                getSession: async () => {
                    // Wait briefly for dynamic Supabase CDN load so slow mobile networks
                    // never get a false-negative null session and bounce to login.html -> terminal-ai.html
                    await Promise.race([
                        supabaseReadyPromise,
                        new Promise((r) => setTimeout(r, 3000))
                    ]);
                    if (realClientMounted && window.db && window.db !== fallbackDb && window.db.auth) {
                        return window.db.auth.getSession();
                    }
                    return { data: { session: null }, error: null };
                },
                onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
                signOut: async () => ({ error: null })
            },
            from: () => emptyQuery,
            channel: () => ({
                on: function() { return this; },
                subscribe: function() { return this; }
            })
        };
    }

    const fallbackDb = createFallbackDb();
    if (window.supabase && typeof window.supabase.createClient === 'function') {
        db = window.supabase.createClient(supabaseUrl, supabaseKey);
        realClientMounted = true;
        resolveSupabaseReady(true);
        attachSafeAuthListener(db);
    } else {
        db = fallbackDb;
        const supaScript = document.createElement('script');
        supaScript.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
        supaScript.onload = () => {
            if (window.supabase && typeof window.supabase.createClient === 'function') {
                db = window.supabase.createClient(supabaseUrl, supabaseKey);
                window.db = db;
                realClientMounted = true;
                attachSafeAuthListener(db);
                if (typeof window.setupSmartNavbar === 'function') window.setupSmartNavbar();
            }
            resolveSupabaseReady(true);
        };
        supaScript.onerror = () => resolveSupabaseReady(false);
        document.head.appendChild(supaScript);
    }
    window.db = db;

    // --- 2. BULLETPROOF SIGN OUT LOGIC ---
    // Fixes the race condition by forcing the browser to wait for the server before redirecting
    async function handleSignOut(e) {
        if (e) e.preventDefault(); // Stop any default button clicks
        
        try {
            const activeDb = window.db || db;
            if (activeDb && activeDb.auth) {
                await activeDb.auth.signOut(); // Browser waits here until the server confirms the token is dead
            }
            
            // Wipe local storage to ensure a clean slate for the next user session
            localStorage.removeItem('ts_active_books');
            localStorage.removeItem('ts_default_bankroll');
            
            // Safely redirect to the homepage
            window.location.replace('index.html');
        } catch (error) {
            console.error('Fatal Sign Out Error:', error);
            // Force the redirect anyway just in case the API hangs
            window.location.replace('index.html'); 
        }
    }
    window.handleSignOut = handleSignOut;

    // --- 3. GLOBAL SMART NAVBAR LOGIC ---
    // This checks if the user is logged in and updates the top navigation bar accordingly.
    async function setupSmartNavbar() {
        const authNavDesktop = document.getElementById('dynamic-auth-nav');
        const authNavMobile = document.getElementById('dynamic-auth-nav-mobile');
        
        try {
            const activeDb = window.db || db;
            const { data: { session } } = await activeDb.auth.getSession();

            if (session) {
                // USER IS LOGGED IN
                if(authNavDesktop) authNavDesktop.innerHTML = `
                    <a href="dashboard.html" class="text-sm font-black text-brand tracking-wide uppercase drop-shadow-[0_0_8px_rgba(245,158,11,0.5)]">Enter Portal</a>
                    <button onclick="handleSignOut(event)" class="text-xs font-bold bg-white/10 hover:bg-red-500/20 hover:text-red-400 text-slate-400 border border-white/10 hover:border-red-500/50 py-2 px-4 rounded-lg transition-all uppercase tracking-widest ml-4 focus:outline-none cursor-pointer">Sign Out</button>
                `;
                if(authNavMobile) authNavMobile.innerHTML = `
                    <a href="dashboard.html" class="block px-4 py-3 rounded-xl text-base font-black text-background bg-brand hover:bg-yellow-400 uppercase tracking-wide transition shadow-lg text-center">Enter Portal</a>
                    <button onclick="handleSignOut(event)" class="block w-full mt-2 px-4 py-3 rounded-xl text-base font-black text-red-400 bg-red-500/10 border border-red-500/30 uppercase tracking-wide transition text-center focus:outline-none cursor-pointer">Sign Out</button>
                `;
            } else {
                // USER IS LOGGED OUT
                if(authNavDesktop) authNavDesktop.innerHTML = `
                    <a href="login.html" class="text-xs font-black bg-brand hover:bg-yellow-400 text-background px-6 py-2 rounded-lg transition-all uppercase tracking-widest shadow-[0_0_15px_rgba(245,158,11,0.3)]">Sign In / Register</a>
                `;
                if(authNavMobile) authNavMobile.innerHTML = `
                    <a href="login.html" class="block px-4 py-3 rounded-xl text-base font-black text-background bg-brand hover:bg-yellow-400 uppercase tracking-wide transition shadow-lg text-center">Sign In / Register</a>
                `;
            }
        } catch(e) { 
            console.error("Smart Nav Error:", e); 
        }
    }

    window.setupSmartNavbar = setupSmartNavbar;
}
