import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const client = require('../assets/js/ask-terminal-client.js');

const ROOT = path.resolve(import.meta.dirname, '..');

test('buildAskTerminalRequest targets Supabase ask-terminal Edge Function with required POST headers and JSON prompt body', () => {
    const req = client.buildAskTerminalRequest('  Who wins tonight?  ');

    assert.equal(req.url, 'https://mjyjreyewicvzqwwzsns.supabase.co/functions/v1/ask-terminal');
    assert.equal(req.init.method, 'POST');
    assert.equal(req.init.headers['Content-Type'], 'application/json');
    assert.equal(req.init.headers.apikey, 'sb_publishable_wW0KHu1DT6GYtMipDnM1Fg_WZagRYfj');
    assert.deepEqual(JSON.parse(req.init.body), { prompt: 'Who wins tonight?' });
});

test('extractAskTerminalReply extracts data.reply and ignores empty or malformed payloads', () => {
    assert.equal(client.extractAskTerminalReply({ reply: '  Chiefs by 3.  ' }), 'Chiefs by 3.');
    assert.equal(client.extractAskTerminalReply({ reply: '   ' }), null);
    assert.equal(client.extractAskTerminalReply(null), null);
    assert.equal(client.extractAskTerminalReply({}), null);
});

test('requestAskTerminal sends exact POST request, parses data.reply, and handles HTTP errors and 402 quota cleanly', async () => {
    let captured = null;
    const okRes = await client.requestAskTerminal('Analyze BTC momentum', {
        fetchImpl: async (url, init) => {
            captured = { url, init };
            return {
                ok: true,
                status: 200,
                json: async () => ({ reply: 'BTC ADX is trending strongly above 30.' })
            };
        }
    });

    assert.equal(captured.url, 'https://mjyjreyewicvzqwwzsns.supabase.co/functions/v1/ask-terminal');
    assert.equal(captured.init.method, 'POST');
    assert.equal(captured.init.headers['Content-Type'], 'application/json');
    assert.equal(captured.init.headers.apikey, 'sb_publishable_wW0KHu1DT6GYtMipDnM1Fg_WZagRYfj');
    assert.equal(captured.init.body, JSON.stringify({ prompt: 'Analyze BTC momentum' }));
    assert.equal(okRes.ok, true);
    assert.equal(okRes.reply, 'BTC ADX is trending strongly above 30.');

    const quotaRes = await client.requestAskTerminal('Test quota', {
        fetchImpl: async () => ({
            ok: false,
            status: 402,
            json: async () => ({ error: 'QUOTA_EXCEEDED' })
        })
    });
    assert.equal(quotaRes.ok, false);
    assert.equal(quotaRes.isQuotaExceeded, true);

    const errRes = await client.requestAskTerminal('Test failure', {
        fetchImpl: async () => ({
            ok: false,
            status: 500,
            json: async () => ({ error: 'Edge function timeout' })
        })
    });
    assert.equal(errRes.ok, false);
    assert.equal(errRes.status, 500);
    assert.equal(errRes.error, 'Edge function timeout');
});

test('terminal-ai.html wires AskTerminalClient, disables send button while in-flight, and pickem.html links [ ASK AI ] to terminal-ai.html', () => {
    const terminalHtml = fs.readFileSync(path.join(ROOT, 'terminal-ai.html'), 'utf8');
    const pickemHtml = fs.readFileSync(path.join(ROOT, 'pickem.html'), 'utf8');

    assert.ok(terminalHtml.includes('assets/js/ask-terminal-client.js'), 'terminal-ai.html must load ask-terminal-client.js');
    assert.ok(
        terminalHtml.includes('https://mjyjreyewicvzqwwzsns.supabase.co/functions/v1/ask-terminal'),
        'terminal-ai.html must reference the ask-terminal Edge Function endpoint'
    );
    assert.ok(terminalHtml.includes('isRequestInFlight'), 'terminal-ai.html must guard in-flight requests');
    assert.ok(terminalHtml.includes('setSubmitButtonInFlight'), 'terminal-ai.html must toggle submit button disabled state while in-flight');
    assert.ok(terminalHtml.includes('renderTerminalReplyCard'), 'terminal-ai.html must render data.reply cleanly in chat window');

    // Verify pickem.html mobile [ ASK AI ] and desktop [ ASK TERMINAL ANYTHING ] links point to terminal-ai.html
    assert.match(pickemHtml, /<a\s+href="terminal-ai\.html"[^>]*>\[\s*ASK AI\s*\]<\/a>/);
    assert.match(pickemHtml, /<a\s+href="terminal-ai\.html"[^>]*>\[\s*ASK TERMINAL ANYTHING\s*\]<\/a>/);
});
