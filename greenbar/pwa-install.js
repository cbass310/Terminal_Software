/**
 * Greenbar Financial — Standalone PWA Install Banner, iOS Fallback & Top-Nav Install Pill
 * Strictly scoped to /greenbar/ and styled to match Greenbar's light-mode emerald fintech UI.
 */
(function initGreenbarPwa() {
    const DISMISS_KEY = 'greenbar_pwa_dismissed';
    const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
    const BANNER_DELAY_MS = 3000; // 3-second delay

    function isGreenbarStandalone(win) {
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w) return false;
        try {
            if (w.matchMedia && w.matchMedia('(display-mode: standalone)').matches) return true;
        } catch (_e) {}
        return Boolean(w.navigator && w.navigator.standalone === true);
    }

    function isGreenbarIOSSafari(nav) {
        const n = nav || (typeof navigator !== 'undefined' ? navigator : null);
        if (!n) return false;
        return /iphone|ipad|ipod/i.test(n.userAgent || '') && !n.standalone;
    }

    function isGreenbarDismissedRecently(storage, nowMs) {
        const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
        if (!store) return false;
        try {
            const raw = store.getItem(DISMISS_KEY);
            if (!raw) return false;
            const ts = Number(raw);
            if (!Number.isFinite(ts) || ts <= 0) return false;
            const now = typeof nowMs === 'number' ? nowMs : Date.now();
            return (now - ts) < DISMISS_TTL_MS;
        } catch (_e) {
            return false;
        }
    }

    function markGreenbarDismissed(storage, nowMs) {
        const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
        if (!store) return;
        try {
            const now = typeof nowMs === 'number' ? nowMs : Date.now();
            store.setItem(DISMISS_KEY, String(now));
        } catch (_e) {}
    }

    if (typeof window !== 'undefined') {
        window.isGreenbarStandalone = isGreenbarStandalone;
        window.isGreenbarIOSSafari = isGreenbarIOSSafari;
        window.isGreenbarDismissedRecently = isGreenbarDismissedRecently;
        window.markGreenbarDismissed = markGreenbarDismissed;
        window._greenbarInstallPrompt = window._greenbarInstallPrompt || null;
    }

    if (typeof window === 'undefined' || typeof document === 'undefined' || typeof document.createElement !== 'function') {
        return;
    }

    // 1. Register scoped Greenbar Service Worker (/greenbar/sw.js)
    function registerScopedServiceWorker() {
        if (!('serviceWorker' in navigator) || window.location.protocol === 'file:' || window.__greenbarSwRegistered) {
            return;
        }
        window.__greenbarSwRegistered = true;
        const doRegister = () => {
            navigator.serviceWorker
                .register('/greenbar/sw.js', { scope: '/greenbar/', updateViaCache: 'none' })
                .then((reg) => {
                    if (reg && typeof reg.update === 'function') {
                        reg.update().catch(() => {});
                    }
                })
                .catch(() => {});
        };
        if (document.readyState === 'complete') {
            doRegister();
        } else {
            window.addEventListener('load', doRegister, { once: true });
        }
    }

    // 2. Inject crisp light-mode fintech styles (independent of pre-compiled Tailwind bundle)
    function injectGreenbarPwaStyles() {
        if (!document.head || document.getElementById('greenbar-pwa-styles')) return;
        const style = document.createElement('style');
        style.id = 'greenbar-pwa-styles';
        style.textContent = `
            #greenbar-pwa-banner {
                position: fixed;
                z-index: 9999;
                left: 50%;
                bottom: calc(env(safe-area-inset-bottom, 0px) + 14px);
                width: calc(100vw - 24px);
                max-width: 384px;
                transform: translate(-50%, 16px);
                opacity: 0;
                pointer-events: none;
                transition: opacity 260ms ease, transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
                font-family: "DM Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
            }
            #greenbar-pwa-banner.gb-visible {
                transform: translate(-50%, 0);
                opacity: 1;
                pointer-events: auto;
            }
            @media (min-width: 768px) {
                #greenbar-pwa-banner {
                    left: auto;
                    right: 24px;
                    bottom: 24px;
                    width: 372px;
                    transform: translate(0, 16px);
                }
                #greenbar-pwa-banner.gb-visible {
                    transform: translate(0, 0);
                }
            }
            .gb-pwa-card {
                position: relative;
                background: #ffffff;
                border: 1px solid #e2e8f0;
                border-radius: 16px;
                padding: 16px;
                box-shadow: 0 20px 25px -5px rgba(15, 23, 42, 0.12), 0 8px 10px -6px rgba(15, 23, 42, 0.08);
                color: #0f172a;
            }
            .gb-pwa-top {
                display: flex;
                align-items: flex-start;
                gap: 12px;
            }
            .gb-pwa-logo {
                width: 44px;
                height: 44px;
                border-radius: 12px;
                background: linear-gradient(180deg, #ecfdf5 0%, #d1fae5 100%);
                border: 1px solid #a7f3d0;
                display: flex;
                align-items: center;
                justify-content: center;
                flex-shrink: 0;
                box-shadow: 0 2px 6px rgba(5, 150, 105, 0.12);
            }
            .gb-pwa-copy {
                flex: 1;
                min-width: 0;
                padding-right: 22px;
            }
            .gb-pwa-title {
                margin: 0;
                font-family: "Plus Jakarta Sans", "DM Sans", sans-serif;
                font-size: 15px;
                font-weight: 800;
                line-height: 1.25;
                color: #0f172a;
                letter-spacing: -0.01em;
            }
            .gb-pwa-sub {
                margin: 3px 0 0;
                font-size: 12.5px;
                line-height: 1.4;
                color: #475569;
            }
            .gb-pwa-close {
                position: absolute;
                top: 10px;
                right: 10px;
                width: 28px;
                height: 28px;
                border: none;
                border-radius: 8px;
                background: transparent;
                color: #94a3b8;
                font-size: 15px;
                line-height: 1;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                transition: background-color 150ms ease, color 150ms ease;
            }
            .gb-pwa-close:hover {
                background: #f1f5f9;
                color: #0f172a;
            }
            .gb-pwa-actions {
                margin-top: 12px;
                display: flex;
                align-items: center;
                gap: 8px;
            }
            .gb-pwa-install-btn {
                flex: 1;
                border: none;
                border-radius: 10px;
                background: #059669;
                color: #ffffff;
                font-family: "Plus Jakarta Sans", "DM Sans", sans-serif;
                font-size: 13px;
                font-weight: 700;
                padding: 9px 14px;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                box-shadow: 0 2px 8px rgba(5, 150, 105, 0.28);
                transition: background-color 150ms ease, transform 120ms ease;
            }
            .gb-pwa-install-btn:hover {
                background: #047857;
            }
            .gb-pwa-install-btn:active {
                transform: scale(0.985);
            }
            .gb-pwa-later-btn {
                border: 1px solid #e2e8f0;
                border-radius: 10px;
                background: #f8fafc;
                color: #475569;
                font-size: 12.5px;
                font-weight: 600;
                padding: 9px 12px;
                cursor: pointer;
                transition: background-color 150ms ease, color 150ms ease;
            }
            .gb-pwa-later-btn:hover {
                background: #f1f5f9;
                color: #0f172a;
            }
            .gb-pwa-ios-bar {
                margin-top: 12px;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                background: #f8fafc;
                border: 1px solid #e2e8f0;
                border-radius: 10px;
                padding: 8px 10px;
            }
            .gb-pwa-ios-cue {
                font-size: 12px;
                line-height: 1.4;
                color: #334155;
            }
            .gb-pwa-ios-cue strong {
                color: #0f172a;
                font-weight: 700;
            }
            .gb-pwa-ios-share-icon {
                width: 14px;
                height: 14px;
                color: #059669;
                display: inline-block;
                vertical-align: -2px;
                margin: 0 2px;
            }
            .gb-pwa-gotit-btn {
                flex-shrink: 0;
                border: none;
                border-radius: 8px;
                background: #059669;
                color: #ffffff;
                font-family: "Plus Jakarta Sans", "DM Sans", sans-serif;
                font-size: 12px;
                font-weight: 700;
                padding: 7px 12px;
                cursor: pointer;
                transition: background-color 150ms ease;
            }
            .gb-pwa-gotit-btn:hover {
                background: #047857;
            }

            /* Persistent compact Install App pill in Greenbar top navigation bar */
            #greenbar-nav-install-btn {
                display: none;
                align-items: center;
                gap: 5px;
                padding: 6px 12px;
                border-radius: 9999px;
                border: 1px solid #a7f3d0;
                background: #ecfdf5;
                color: #047857;
                font-family: "Plus Jakarta Sans", "DM Sans", sans-serif;
                font-size: 12px;
                font-weight: 700;
                line-height: 1.1;
                white-space: nowrap;
                flex-shrink: 0;
                cursor: pointer;
                transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
            }
            #greenbar-nav-install-btn:hover {
                background: #d1fae5;
                border-color: #34d399;
                color: #065f46;
            }
            #greenbar-nav-install-btn.gb-nav-visible {
                display: inline-flex;
            }
            html.dark #greenbar-nav-install-btn {
                background: rgba(16, 185, 129, 0.14);
                border-color: rgba(16, 185, 129, 0.35);
                color: #34d399;
            }
            html.dark #greenbar-nav-install-btn:hover {
                background: rgba(16, 185, 129, 0.24);
                color: #a7f3d0;
            }
            @media (max-width: 639px) {
                #greenbar-nav-install-btn {
                    padding: 0;
                    width: 28px;
                    height: 28px;
                    justify-content: center;
                }
                #greenbar-nav-install-btn .gb-nav-label {
                    display: none;
                }
                header:has(#greenbar-nav-install-btn.gb-nav-visible) > div {
                    padding-left: 8px !important;
                    padding-right: 8px !important;
                    gap: 4px !important;
                }
                header:has(#greenbar-nav-install-btn.gb-nav-visible) > div > div {
                    gap: 5px !important;
                }
                header:has(#greenbar-nav-install-btn.gb-nav-visible) a {
                    gap: 5px !important;
                }
                header:has(#greenbar-nav-install-btn.gb-nav-visible) a > svg {
                    width: 26px !important;
                    height: 26px !important;
                }
                header:has(#greenbar-nav-install-btn.gb-nav-visible) [data-testid="header-add-account-btn"] {
                    padding-left: 8px !important;
                    padding-right: 8px !important;
                }
            }
        `;
        document.head.appendChild(style);
    }

    const GREENBAR_SHIELD_SVG = `
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M12 2L4 5.2V11.2C4 16.25 7.41 20.86 12 22C16.59 20.86 20 16.25 20 11.2V5.2L12 2Z" stroke="#059669" stroke-width="1.9" stroke-linejoin="round" fill="#ffffff"/>
            <rect x="7.5" y="8" width="9" height="1.9" rx="0.95" fill="#059669"/>
            <rect x="7.5" y="11.2" width="7" height="1.9" rx="0.95" fill="#10B981"/>
            <rect x="7.5" y="14.4" width="4.8" height="1.9" rx="0.95" fill="#F59E0B"/>
        </svg>
    `;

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
            markGreenbarDismissed();
        }
        const existing = document.getElementById('greenbar-pwa-banner');
        if (!existing) return;
        existing.classList.remove('gb-visible');
        setTimeout(() => {
            if (existing.parentNode) existing.remove();
        }, 280);
    }

    async function triggerGreenbarInstall() {
        const promptEvent = window._greenbarInstallPrompt;
        if (!promptEvent || typeof promptEvent.prompt !== 'function') {
            syncTopNavInstallButton();
            return;
        }
        try {
            await promptEvent.prompt();
            if (promptEvent.userChoice) {
                await promptEvent.userChoice;
            }
        } catch (_e) {}
        window._greenbarInstallPrompt = null;
        hideInstallBanner(false);
        syncTopNavInstallButton();
    }

    // 3. Persistent compact "Install App" pill in Greenbar's top navigation bar
    function ensureTopNavInstallButton() {
        if (!document.body) return null;

        // Primary target: Greenbar Dashboard header right zone next to "+ Add Account" / Account pill
        const addAccountBtn = document.querySelector('[data-testid="header-add-account-btn"]');
        let targetContainer = addAccountBtn ? addAccountBtn.parentElement : null;
        let insertBeforeEl = addAccountBtn || null;

        // Fallback target on Welcome/Sign-In screen: top-right utility row next to Dark Mode toggle
        if (!targetContainer) {
            const buttons = Array.from(document.querySelectorAll('#root button'));
            const themeBtn = buttons.find((b) => /^\s*(dark|light)\s+mode\s*$/i.test(b.textContent || ''));
            if (themeBtn && themeBtn.parentElement) {
                targetContainer = themeBtn.parentElement;
                insertBeforeEl = themeBtn;
            }
        }

        if (!targetContainer) return null;

        let btn = document.getElementById('greenbar-nav-install-btn');
        if (!btn) {
            btn = document.createElement('button');
            btn.type = 'button';
            btn.id = 'greenbar-nav-install-btn';
            btn.setAttribute('aria-label', 'Install Greenbar App');
            btn.setAttribute('title', 'Install App');
            btn.innerHTML = `
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                    <polyline points="7 10 12 15 17 10"/>
                    <line x1="12" y1="15" x2="12" y2="3"/>
                </svg>
                <span class="gb-nav-label">Install App</span>
            `;
            btn.addEventListener('click', triggerGreenbarInstall);
        }

        if (btn.parentElement !== targetContainer) {
            targetContainer.insertBefore(btn, insertBeforeEl);
        }
        return btn;
    }

    function syncTopNavInstallButton() {
        const btn = ensureTopNavInstallButton();
        if (!btn) return;
        const show = !isGreenbarStandalone() && Boolean(window._greenbarInstallPrompt);
        btn.classList.toggle('gb-nav-visible', show);
    }

    // 4. Floating Install Banner (Native PC/Mac/Android + iOS Safari Fallback)
    function showInstallBanner(mode) {
        if (isGreenbarStandalone() || isGreenbarDismissedRecently()) return;
        if (mode === 'native' && !window._greenbarInstallPrompt) return;
        if (mode === 'ios' && !isGreenbarIOSSafari()) return;

        const existing = document.getElementById('greenbar-pwa-banner');
        if (existing) existing.remove();

        const isIOS = mode === 'ios';
        const actionMarkup = isIOS
            ? `
                <div class="gb-pwa-ios-bar">
                    <div class="gb-pwa-ios-cue">
                        <span style="white-space:nowrap;">Tap Share <svg class="gb-pwa-ios-share-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg></span>
                        <span>&rarr; <strong style="white-space:nowrap;">&ldquo;Add to Home Screen&rdquo;</strong></span>
                    </div>
                    <button type="button" id="greenbar-pwa-gotit-btn" class="gb-pwa-gotit-btn">Got it</button>
                </div>
            `
            : `
                <div class="gb-pwa-actions">
                    <button type="button" id="greenbar-pwa-install-btn" class="gb-pwa-install-btn">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                            <polyline points="7 10 12 15 17 10"/>
                            <line x1="12" y1="15" x2="12" y2="3"/>
                        </svg>
                        <span>Install</span>
                    </button>
                    <button type="button" id="greenbar-pwa-later-btn" class="gb-pwa-later-btn">Not now</button>
                </div>
            `;

        const banner = document.createElement('aside');
        banner.id = 'greenbar-pwa-banner';
        banner.setAttribute('role', 'region');
        banner.setAttribute('aria-label', 'Install Greenbar');
        banner.setAttribute('data-pwa-mode', mode);
        banner.innerHTML = `
            <div class="gb-pwa-card">
                <button type="button" id="greenbar-pwa-close-btn" class="gb-pwa-close" aria-label="Dismiss install banner">&#10005;</button>
                <div class="gb-pwa-top">
                    <div class="gb-pwa-logo">${GREENBAR_SHIELD_SVG}</div>
                    <div class="gb-pwa-copy">
                        <h2 class="gb-pwa-title">Install Greenbar</h2>
                        <p class="gb-pwa-sub">Track your net worth, budgets &amp; cashflow in one tap</p>
                    </div>
                </div>
                ${actionMarkup}
            </div>
        `;

        document.body.appendChild(banner);

        const closeBtn = banner.querySelector('#greenbar-pwa-close-btn');
        const laterBtn = banner.querySelector('#greenbar-pwa-later-btn');
        const gotItBtn = banner.querySelector('#greenbar-pwa-gotit-btn');
        const installBtn = banner.querySelector('#greenbar-pwa-install-btn');

        if (closeBtn) closeBtn.addEventListener('click', () => hideInstallBanner(true));
        if (laterBtn) laterBtn.addEventListener('click', () => hideInstallBanner(true));
        if (gotItBtn) gotItBtn.addEventListener('click', () => hideInstallBanner(true));
        if (installBtn) installBtn.addEventListener('click', triggerGreenbarInstall);

        requestAnimationFrame(() => {
            banner.classList.add('gb-visible');
        });
    }

    function scheduleInstallBanner(mode) {
        if (isGreenbarStandalone() || isGreenbarDismissedRecently()) return;
        clearBannerTimer();
        bannerTimerId = setTimeout(() => {
            bannerTimerId = null;
            showInstallBanner(mode);
        }, BANNER_DELAY_MS);
    }

    // 5. Event Listeners: beforeinstallprompt & appinstalled
    if (typeof window.addEventListener === 'function' && !window.__greenbarPwaListenersBound) {
        window.__greenbarPwaListenersBound = true;

        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            window._greenbarInstallPrompt = e;
            syncTopNavInstallButton();
            scheduleInstallBanner('native');
        });

        window.addEventListener('appinstalled', () => {
            window._greenbarInstallPrompt = null;
            hideInstallBanner(false);
            syncTopNavInstallButton();
        });
    }

    // 6. Boot: styles, SW, React header observer, and iOS Safari fallback timer
    function bootGreenbarPwa() {
        injectGreenbarPwaStyles();
        registerScopedServiceWorker();
        syncTopNavInstallButton();

        // Keep top-nav Install App pill synced as React switches between Auth and Dashboard views
        const rootEl = document.getElementById('root');
        if (rootEl && typeof MutationObserver === 'function' && !window.__greenbarNavObserver) {
            let rafScheduled = false;
            const observer = new MutationObserver(() => {
                if (rafScheduled) return;
                rafScheduled = true;
                requestAnimationFrame(() => {
                    rafScheduled = false;
                    syncTopNavInstallButton();
                });
            });
            observer.observe(rootEl, { childList: true, subtree: true });
            window.__greenbarNavObserver = observer;
        }

        if (!isGreenbarStandalone()) {
            if (window._greenbarInstallPrompt) {
                scheduleInstallBanner('native');
            } else if (isGreenbarIOSSafari()) {
                scheduleInstallBanner('ios');
            }
        }
    }

    injectGreenbarPwaStyles();
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootGreenbarPwa, { once: true });
    } else {
        bootGreenbarPwa();
    }
})();
