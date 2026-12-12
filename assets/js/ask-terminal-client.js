// /assets/js/ask-terminal-client.js
// Decoupled Supabase Edge Function client for "Ask Terminal Anything"

(function (global) {
    'use strict';

    const ASK_TERMINAL_ENDPOINT = 'https://mjyjreyewicvzqwwzsns.supabase.co/functions/v1/ask-terminal';
    const TERMINAL_GAMES_ANON_KEY = 'sb_publishable_wW0KHu1DT6GYtMipDnM1Fg_WZagRYfj';

    function buildAskTerminalRequest(userInput, options) {
        const prompt = String(userInput || '').trim();
        const opts = options || {};
        const endpoint = opts.endpoint || ASK_TERMINAL_ENDPOINT;
        const apiKey = opts.apiKey || TERMINAL_GAMES_ANON_KEY;

        return {
            url: endpoint,
            init: {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    apikey: apiKey
                },
                body: JSON.stringify({ prompt: prompt })
            }
        };
    }

    function extractAskTerminalReply(data) {
        if (!data) return null;
        if (typeof data === 'string') {
            const clean = data.trim();
            return clean || null;
        }
        if (typeof data.reply === 'string' && data.reply.trim()) {
            return data.reply.trim();
        }
        if (typeof data.response === 'string' && data.response.trim()) {
            return data.response.trim();
        }
        if (data.node_response && typeof data.node_response.response === 'string' && data.node_response.response.trim()) {
            return data.node_response.response.trim();
        }
        return null;
    }

    async function requestAskTerminal(userInput, options) {
        const prompt = String(userInput || '').trim();
        if (!prompt) {
            return {
                ok: false,
                status: 0,
                reply: null,
                data: null,
                isQuotaExceeded: false,
                error: 'Prompt cannot be empty.'
            };
        }

        const opts = options || {};
        const fetchFn = opts.fetchImpl || (typeof global.fetch === 'function' ? global.fetch.bind(global) : null);
        if (!fetchFn) {
            return {
                ok: false,
                status: 0,
                reply: null,
                data: null,
                isQuotaExceeded: false,
                error: 'Fetch API is unavailable in this environment.'
            };
        }

        const req = buildAskTerminalRequest(prompt, opts);
        const response = await fetchFn(req.url, req.init);
        const data = await response.json().catch(function () { return null; });

        const isQuotaExceeded =
            response.status === 402 ||
            Boolean(data && (data.error === 'QUOTA_EXCEEDED' || data.code === 'QUOTA_EXCEEDED' || data.status === 'blocked'));

        if (isQuotaExceeded) {
            return {
                ok: false,
                status: response.status,
                reply: null,
                data: data,
                isQuotaExceeded: true,
                error: 'QUOTA_EXCEEDED'
            };
        }

        const reply = extractAskTerminalReply(data);
        if (!response.ok) {
            return {
                ok: false,
                status: response.status,
                reply: reply,
                data: data,
                isQuotaExceeded: false,
                error: (data && (data.error || data.message)) || ('HTTP ' + response.status)
            };
        }

        if (!reply) {
            return {
                ok: false,
                status: response.status,
                reply: null,
                data: data,
                isQuotaExceeded: false,
                error: 'No reply returned from Terminal AI.'
            };
        }

        return {
            ok: true,
            status: response.status,
            reply: reply,
            data: data,
            isQuotaExceeded: false,
            error: null
        };
    }

    const api = {
        ASK_TERMINAL_ENDPOINT: ASK_TERMINAL_ENDPOINT,
        TERMINAL_GAMES_ANON_KEY: TERMINAL_GAMES_ANON_KEY,
        buildAskTerminalRequest: buildAskTerminalRequest,
        extractAskTerminalReply: extractAskTerminalReply,
        requestAskTerminal: requestAskTerminal
    };

    if (typeof global !== 'undefined') {
        global.AskTerminalClient = api;
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
