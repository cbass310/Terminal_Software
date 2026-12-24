// Shared Per-Game Standalone PWA Detection & 1-Tap Install Helper
(function () {
    'use strict';

    const STANDALONE_STYLE_ID = 'terminal-game-pwa-style';
    const INSTALL_BTN_ID = 'btn-game-pwa-install';
    const FLOATING_WRAP_ID = 'game-pwa-floating-wrap';
    const MODAL_ID = 'game-pwa-install-modal';

    function detectStandaloneMode(win) {
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w) return false;
        try {
            if (w.matchMedia && w.matchMedia('(display-mode: standalone)').matches) {
                return true;
            }
        } catch (_e) {}
        return Boolean(w.navigator && w.navigator.standalone === true);
    }

    function resolveGameTitle(doc) {
        const d = doc || (typeof document !== 'undefined' ? document : null);
        if (!d) return 'Terminal Arcade';
        if (typeof d.querySelector === 'function') {
            const meta = d.querySelector('meta[name="apple-mobile-web-app-title"]');
            if (meta) {
                const content = String(meta.getAttribute('content') || '').trim();
                if (content && content.toLowerCase() !== 'terminal' && content.toLowerCase() !== 'terminal arcade') {
                    return content;
                }
                if (content) {
                    return content;
                }
            }
        }
        const rawTitle = String(d.title || 'Terminal Arcade')
            .split('|')[0]
            .replace(/\s+/g, ' ')
            .trim();
        return rawTitle || 'Terminal Arcade';
    }

    function escapeHtml(str) {
        return String(str === null || str === undefined ? '' : str).replace(/[&<"'>]/g, function (m) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m];
        });
    }

    function buildInstallGuideMarkup(gameName) {
        const cleanName = String(gameName || 'Terminal Arcade').trim() || 'Terminal Arcade';
        const safeName = escapeHtml(cleanName);
        const upperTitle = escapeHtml(('INSTALL ' + cleanName).toUpperCase());
        return (
            '<div id="game-pwa-install-panel" class="game-pwa-modal-panel">' +
                '<div class="game-pwa-modal-head">' +
                    '<div class="game-pwa-modal-brand">' +
                        '<div class="game-pwa-modal-icon">' +
                            '<img src="/assets/icons/icon-192.png" alt="' + safeName + '">' +
                        '</div>' +
                        '<div class="game-pwa-modal-title-wrap">' +
                            '<div class="game-pwa-modal-eyebrow">STANDALONE HOME SCREEN APP</div>' +
                            '<h2 id="game-pwa-install-title" class="game-pwa-modal-title">' + upperTitle + '</h2>' +
                        '</div>' +
                    '</div>' +
                    '<button type="button" id="btn-game-pwa-modal-close" class="game-pwa-modal-close" aria-label="Close Install Guide">✕</button>' +
                '</div>' +
                '<p class="game-pwa-modal-subtext">Opens straight into <strong>' + safeName + '</strong> — full-screen, zero ads, no browser bar.</p>' +
                '<ol class="game-pwa-steps">' +
                    '<li class="game-pwa-step">' +
                        '<span class="game-pwa-step-num game-pwa-step-num-cyan">1</span>' +
                        '<span class="game-pwa-step-text">Tap the <strong>Share</strong> button (<span aria-hidden="true">⬆️</span>) at the bottom of Safari</span>' +
                    '</li>' +
                    '<li class="game-pwa-step">' +
                        '<span class="game-pwa-step-num game-pwa-step-num-neon">2</span>' +
                        '<span class="game-pwa-step-text">Tap <strong>"Add to Home Screen"</strong> → <strong>"Add"</strong></span>' +
                    '</li>' +
                '</ol>' +
                '<button type="button" id="btn-game-pwa-modal-done" class="game-pwa-modal-done">GOT IT</button>' +
            '</div>'
        );
    }

    function injectBaseStyles(isStandalone) {
        if (typeof document === 'undefined' || !document.head) return;
        let styleEl = document.getElementById(STANDALONE_STYLE_ID);
        if (!styleEl) {
            styleEl = document.createElement('style');
            styleEl.id = STANDALONE_STYLE_ID;
            document.head.appendChild(styleEl);
        }
        const standaloneCss = isStandalone
            ? 'body.game-standalone #global-nav, body.game-standalone #global-footer { display: none !important; }\n' +
              'body.game-standalone { padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom); overscroll-behavior-y: none; background-color: #020617; }\n'
            : '';

        styleEl.textContent =
            standaloneCss +
            '.game-pwa-install-btn {\n' +
            '  display: inline-flex; align-items: center; justify-content: center; gap: 0.35rem;\n' +
            '  padding: 0.38rem 0.72rem; border-radius: 0.65rem;\n' +
            '  background: linear-gradient(135deg, rgba(6,182,212,0.16), rgba(57,255,20,0.14));\n' +
            '  border: 1px solid rgba(6,182,212,0.55); color: #67e8f9;\n' +
            '  font-family: "Space Mono", ui-monospace, SFMono-Regular, monospace;\n' +
            '  font-size: 10px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase;\n' +
            '  white-space: nowrap; cursor: pointer; flex-shrink: 0;\n' +
            '  box-shadow: 0 0 14px rgba(6,182,212,0.22); transition: all 0.18s ease;\n' +
            '}\n' +
            '.game-pwa-install-btn:hover {\n' +
            '  background: linear-gradient(135deg, #06b6d4, #39ff14); border-color: #39ff14;\n' +
            '  color: #020617; box-shadow: 0 0 18px rgba(57,255,20,0.35);\n' +
            '}\n' +
            '#' + FLOATING_WRAP_ID + ' {\n' +
            '  position: fixed; top: calc(env(safe-area-inset-top, 0px) + 66px); right: 12px; z-index: 880;\n' +
            '}\n' +
            '#' + MODAL_ID + ' {\n' +
            '  position: fixed; inset: 0; z-index: 1200; display: none; align-items: center; justify-content: center;\n' +
            '  padding: 1rem; background: rgba(2,6,23,0.86); backdrop-filter: blur(12px);\n' +
            '  opacity: 0; transition: opacity 0.18s ease;\n' +
            '}\n' +
            '#' + MODAL_ID + '.game-pwa-modal-open { display: flex; opacity: 1; }\n' +
            '.game-pwa-modal-panel {\n' +
            '  width: 100%; max-width: 24rem; border-radius: 1.5rem; padding: 1.4rem;\n' +
            '  background: linear-gradient(155deg, rgba(15,23,42,0.98), rgba(2,6,23,0.99));\n' +
            '  border: 1px solid rgba(6,182,212,0.48);\n' +
            '  box-shadow: 0 24px 70px rgba(0,0,0,0.85), 0 0 36px rgba(6,182,212,0.2);\n' +
            '  color: #e2e8f0; font-family: "Space Mono", ui-monospace, SFMono-Regular, monospace;\n' +
            '}\n' +
            '.game-pwa-modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.9rem; }\n' +
            '.game-pwa-modal-brand { display: flex; align-items: center; gap: 0.75rem; min-width: 0; }\n' +
            '.game-pwa-modal-icon { width: 2.75rem; height: 2.75rem; border-radius: 0.9rem; overflow: hidden; border: 1px solid rgba(6,182,212,0.45); background: #020617; flex-shrink: 0; }\n' +
            '.game-pwa-modal-icon img { width: 100%; height: 100%; object-fit: cover; display: block; }\n' +
            '.game-pwa-modal-title-wrap { min-width: 0; }\n' +
            '.game-pwa-modal-eyebrow { font-size: 9px; font-weight: 700; color: #22d3ee; letter-spacing: 0.14em; text-transform: uppercase; }\n' +
            '.game-pwa-modal-title { margin: 0.15rem 0 0; font-family: "Montserrat", sans-serif; font-size: 1rem; font-weight: 900; color: #ffffff; letter-spacing: 0.04em; line-height: 1.2; }\n' +
            '.game-pwa-modal-close { width: 2rem; height: 2rem; border-radius: 0.7rem; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.16); color: #cbd5e1; font-weight: 700; cursor: pointer; flex-shrink: 0; }\n' +
            '.game-pwa-modal-close:hover { background: rgba(255,255,255,0.15); color: #ffffff; }\n' +
            '.game-pwa-modal-subtext { margin: 0 0 1rem; font-size: 11px; line-height: 1.55; color: #cbd5e1; }\n' +
            '.game-pwa-modal-subtext strong { color: #ffffff; }\n' +
            '.game-pwa-steps { list-style: none; padding: 0; margin: 0 0 1.15rem; display: flex; flex-direction: column; gap: 0.6rem; }\n' +
            '.game-pwa-step { display: flex; align-items: flex-start; gap: 0.7rem; padding: 0.7rem 0.8rem; border-radius: 0.9rem; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1); }\n' +
            '.game-pwa-step-num { width: 1.45rem; height: 1.45rem; border-radius: 0.45rem; font-size: 11px; font-weight: 900; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }\n' +
            '.game-pwa-step-num-cyan { background: rgba(6,182,212,0.16); border: 1px solid rgba(6,182,212,0.45); color: #22d3ee; }\n' +
            '.game-pwa-step-num-neon { background: rgba(57,255,20,0.16); border: 1px solid rgba(57,255,20,0.45); color: #39ff14; }\n' +
            '.game-pwa-step-text { font-size: 11.5px; line-height: 1.45; color: #e2e8f0; }\n' +
            '.game-pwa-step-text strong { color: #ffffff; }\n' +
            '.game-pwa-modal-done { width: 100%; padding: 0.72rem 1rem; border-radius: 0.85rem; border: none; background: linear-gradient(90deg, #06b6d4, #39ff14); color: #020617; font-size: 11px; font-weight: 900; letter-spacing: 0.14em; text-transform: uppercase; cursor: pointer; box-shadow: 0 0 18px rgba(6,182,212,0.28); }\n' +
            '.game-pwa-modal-done:hover { filter: brightness(1.08); }\n';
    }

    function isElementVisible(el) {
        if (!el || typeof window === 'undefined' || !window.getComputedStyle) return false;
        let cur = el;
        while (cur && cur.nodeType === 1) {
            if (window.getComputedStyle(cur).display === 'none') return false;
            cur = cur.parentElement;
        }
        return true;
    }

    function findHeaderMountTarget() {
        const explicit = document.querySelector('[data-pwa-install-slot]');
        if (explicit && isElementVisible(explicit)) {
            return { container: explicit, mode: 'append' };
        }

        const backOrLegacy = document.querySelector('main header #btn-lobby-legacy, main header #btn-back-to-games');
        if (backOrLegacy && backOrLegacy.parentElement && isElementVisible(backOrLegacy.parentElement)) {
            return { container: backOrLegacy.parentElement, mode: 'append' };
        }

        const header = document.querySelector('main header') || document.querySelector('header');
        if (!header) return null;

        const rowCandidates = [];
        if (header.className && /justify-between/.test(header.className)) {
            rowCandidates.push(header);
        }
        header.querySelectorAll('div').forEach(function (div) {
            if (div.className && /justify-between/.test(div.className) && !/mt-|border-t/.test(div.className)) {
                rowCandidates.push(div);
            }
        });

        // Check for explicit compact mobile utility bar (e.g., Shut the Box / Yatzy on mobile) before falling back to tight button rows
        const mobileUtil = header.querySelector('.sm\\:hidden button[onclick*="openThemeStudio"], .sm\\:hidden button[onclick*="openLeaderboardModal"]');
        if (mobileUtil && mobileUtil.parentElement && isElementVisible(mobileUtil.parentElement)) {
            return { container: mobileUtil.parentElement, mode: 'append' };
        }

        for (let i = 0; i < rowCandidates.length; i++) {
            const row = rowCandidates[i];
            if (!isElementVisible(row)) continue;
            const kids = Array.from(row.children || []);
            if (kids.length >= 2) {
                const last = kids[kids.length - 1];
                if (isElementVisible(last) && last.querySelector('button, a')) {
                    return { container: last, mode: 'append' };
                }
            }
            const visibleActionGroup = kids.find(function (k) {
                return isElementVisible(k) && (k.id === 'btn-open-leaderboard' || k.querySelector('#btn-open-theme, #btn-open-leaderboard, button, a[href*="games.html"]'));
            });
            if (visibleActionGroup && visibleActionGroup !== kids[0]) {
                return { container: visibleActionGroup, mode: 'append' };
            }
        }

        // Centered header fallback (e.g., Offshore Tycoon): mount centered below subtitle inside header with zero overlap
        if (isElementVisible(header)) {
            return { container: header, mode: 'centered-block' };
        }

        return null;
    }

    function openInstallModal(gameName) {
        let modal = document.getElementById(MODAL_ID);
        if (!modal) {
            modal = document.createElement('div');
            modal.id = MODAL_ID;
            modal.setAttribute('role', 'dialog');
            modal.setAttribute('aria-modal', 'true');
            modal.setAttribute('aria-labelledby', 'game-pwa-install-title');
            modal.addEventListener('click', function (e) {
                if (e.target === modal) closeInstallModal();
            });
            document.body.appendChild(modal);
        }
        modal.innerHTML = buildInstallGuideMarkup(gameName);

        const closeBtn = modal.querySelector('#btn-game-pwa-modal-close');
        const doneBtn = modal.querySelector('#btn-game-pwa-modal-done');
        if (closeBtn) closeBtn.addEventListener('click', closeInstallModal);
        if (doneBtn) doneBtn.addEventListener('click', closeInstallModal);

        modal.setAttribute('aria-hidden', 'false');
        modal.classList.add('game-pwa-modal-open');
    }

    function closeInstallModal() {
        const modal = document.getElementById(MODAL_ID);
        if (!modal) return;
        modal.classList.remove('game-pwa-modal-open');
        modal.setAttribute('aria-hidden', 'true');
    }

    function hideInstallButton() {
        const btn = document.getElementById(INSTALL_BTN_ID);
        if (btn && btn.parentElement) {
            const p = btn.parentElement;
            btn.remove();
            if (p.id === FLOATING_WRAP_ID || p.id === 'game-pwa-centered-wrap') p.remove();
        }
        const wrap = document.getElementById(FLOATING_WRAP_ID);
        if (wrap && wrap.parentElement) wrap.remove();
    }

    function mountInstallButton(gameName, getPromptEvent, clearPromptEvent) {
        if (detectStandaloneMode()) {
            hideInstallButton();
            return;
        }
        const existing = document.getElementById(INSTALL_BTN_ID);
        if (existing) return;

        const btn = document.createElement('button');
        btn.id = INSTALL_BTN_ID;
        btn.type = 'button';
        btn.className = 'game-pwa-install-btn';
        btn.setAttribute('aria-label', 'Install ' + gameName);
        btn.title = 'Install ' + gameName + ' to Home Screen';
        btn.innerHTML = '<span aria-hidden="true">📲</span><span>INSTALL</span>';

        btn.addEventListener('click', async function () {
            const promptEvent = getPromptEvent();
            if (promptEvent && typeof promptEvent.prompt === 'function') {
                try {
                    await promptEvent.prompt();
                    const choice = await promptEvent.userChoice;
                    clearPromptEvent();
                    if (choice && choice.outcome === 'accepted') {
                        hideInstallButton();
                    }
                    return;
                } catch (_err) {
                    // Fall through to iOS / manual install instructions
                }
            }
            openInstallModal(gameName);
        });

        const target = findHeaderMountTarget();
        if (target && target.container) {
            if (target.mode === 'centered-block') {
                const centered = document.createElement('div');
                centered.id = 'game-pwa-centered-wrap';
                centered.style.cssText = 'display:flex;justify-content:center;margin-top:0.5rem;';
                centered.appendChild(btn);
                target.container.appendChild(centered);
                return;
            }
            if (typeof window !== 'undefined' && window.getComputedStyle && window.getComputedStyle(target.container).display === 'flex') {
                target.container.style.flexWrap = 'wrap';
            }
            target.container.appendChild(btn);
            return;
        }

        const wrap = document.createElement('div');
        wrap.id = FLOATING_WRAP_ID;
        wrap.appendChild(btn);
        document.body.appendChild(wrap);
    }

    function initGamePwa() {
        if (typeof window === 'undefined' || typeof document === 'undefined') return;

        const isStandalone = detectStandaloneMode(window);
        injectBaseStyles(isStandalone);

        if (document.body) {
            if (isStandalone) {
                document.body.classList.add('game-standalone');
            } else {
                document.body.classList.remove('game-standalone');
            }
        }

        if ('serviceWorker' in navigator && typeof navigator.serviceWorker.register === 'function') {
            navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(function () {});
        }

        let localDeferredPrompt = window._deferredInstallPrompt || null;

        if (!window.__gamePwaListenersBound) {
            window.__gamePwaListenersBound = true;
            window.addEventListener('beforeinstallprompt', function (e) {
                e.preventDefault();
                localDeferredPrompt = e;
                window._deferredInstallPrompt = e;
            });
            window.addEventListener('appinstalled', function () {
                localDeferredPrompt = null;
                window._deferredInstallPrompt = null;
                hideInstallButton();
                closeInstallModal();
            });
            document.addEventListener('keydown', function (e) {
                if (e.key === 'Escape') {
                    closeInstallModal();
                }
            });
        }

        const gameName = resolveGameTitle(document);
        if (!isStandalone) {
            mountInstallButton(
                gameName,
                function () { return localDeferredPrompt || window._deferredInstallPrompt || null; },
                function () { localDeferredPrompt = null; window._deferredInstallPrompt = null; }
            );
        }
    }

    const exported = {
        detectStandaloneMode: detectStandaloneMode,
        resolveGameTitle: resolveGameTitle,
        buildInstallGuideMarkup: buildInstallGuideMarkup,
        openInstallModal: openInstallModal,
        closeInstallModal: closeInstallModal,
        initGamePwa: initGamePwa
    };

    if (typeof window !== 'undefined') {
        window.TerminalGamePWA = exported;
        if (typeof document !== 'undefined') {
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', initGamePwa);
            } else {
                initGamePwa();
            }
        }
    }

    if (typeof module === 'object' && module.exports) {
        module.exports = exported;
    }
})();
