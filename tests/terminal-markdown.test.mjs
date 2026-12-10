import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();

function loadTerminalFormatter() {
    const html = fs.readFileSync(path.join(ROOT, 'terminal-ai.html'), 'utf8');

    const escapeMatch = html.match(/function escapeHtml\(raw\) \{[\s\S]*?\n        \}/);
    const inlineMatch = html.match(/function formatInlineMarkdown\(escapedLine\) \{[\s\S]*?\n        \}/);
    const mainMatch = html.match(/function formatTerminalText\(text\) \{[\s\S]*?\n        \}/);

    assert.ok(escapeMatch, 'escapeHtml must exist in terminal-ai.html');
    assert.ok(inlineMatch, 'formatInlineMarkdown must exist in terminal-ai.html');
    assert.ok(mainMatch, 'formatTerminalText must exist in terminal-ai.html');

    const sandbox = { window: {} };
    vm.runInNewContext(
        `${escapeMatch[0]}\n${inlineMatch[0]}\n${mainMatch[0]}\nwindow.formatTerminalText = formatTerminalText;`,
        sandbox
    );
    return sandbox.window.formatTerminalText;
}

test('formatTerminalText escapes raw HTML first to prevent XSS injection', () => {
    const formatTerminalText = loadTerminalFormatter();
    const out = formatTerminalText('<script>alert("xss")</script> & **Safe Team** > 5');
    assert.ok(!out.includes('<script>'), 'raw <script> tag must be escaped');
    assert.ok(out.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'));
    assert.ok(out.includes('&amp;'));
    assert.ok(out.includes('&gt; 5'));
    assert.ok(out.includes('<strong class="text-white font-semibold">Safe Team</strong>'));
});

test('formatTerminalText renders bold and bulleted bold items without >> >> artifacts', () => {
    const formatTerminalText = loadTerminalFormatter();
    const input = [
        '## Matchup Intelligence',
        '### Detroit Pistons Breakdown',
        '**Detroit Pistons** hold a sharp edge tonight.',
        '* **Location:** Little Caesars Arena',
        '- **Market Line:** Pistons -4.5 | Total: 224.5 | Tip: 7:00 PM ET',
        '  * Nested *sharp money* indicator'
    ].join('\n');

    const out = formatTerminalText(input);

    assert.ok(!out.includes('&gt;&gt;'), 'must never render >> chevron artifacts');
    assert.ok(!out.includes('>>'), 'must never contain raw >>');
    assert.match(out, /<h3[^>]*>[\s\S]*Matchup Intelligence[\s\S]*<\/h3>/);
    assert.match(out, /<h4[^>]*>Detroit Pistons Breakdown<\/h4>/);
    assert.ok(out.includes('<strong class="text-white font-semibold">Detroit Pistons</strong>'));
    assert.ok(out.includes('<strong class="text-white font-semibold">Location:</strong> Little Caesars Arena'));
    assert.ok(out.includes('<strong class="text-white font-semibold">Market Line:</strong>'));
    assert.ok(out.includes('&#9656;'), 'bullet items should use crisp chevron marker');
    assert.ok(out.includes('<em class="text-slate-100 italic">sharp money</em>'));
    assert.ok(out.includes('<span class="text-slate-500/80 mx-1.5 select-none">|</span>'));
    assert.ok(out.includes('pl-5'), 'nested bullet should indent cleanly');
});

test('formatTerminalText handles italics strictly around non-space characters and preserves math/mid-word asterisks', () => {
    const formatTerminalText = loadTerminalFormatter();
    const out = formatTerminalText('Check *momentum* and (*sharp flow*), keep 2 * 3 = 6 and foo*bar*baz intact.');
    assert.ok(out.includes('<em class="text-slate-100 italic">momentum</em>'));
    assert.ok(out.includes('(<em class="text-slate-100 italic">sharp flow</em>)'));
    assert.ok(out.includes('2 * 3 = 6'), 'loose arithmetic asterisks must not be converted');
    assert.ok(out.includes('foo*bar*baz'), 'mid-word asterisks must not be converted');
});

test('formatTerminalText converts single/double newlines, compact pipe briefings, and strips stray >> >> artifacts', () => {
    const formatTerminalText = loadTerminalFormatter();
    const fallbackBriefing =
        '[TERMINAL CO-PILOT BRIEFING]: Query "morning" analyzed.| |' +
        '* SPORTS MATRIX LEAD: KC @ BUF (+6.85% EV)|' +
        '* CRYPTO ADX LEAD: BTC > 25 ADX';
    const outBrief = formatTerminalText(fallbackBriefing);
    assert.ok(outBrief.includes('<p class="leading-relaxed">[TERMINAL CO-PILOT BRIEFING]: Query &quot;morning&quot; analyzed.</p>'));
    assert.ok(outBrief.includes('<ul class='));
    assert.ok(outBrief.includes('SPORTS MATRIX LEAD: KC @ BUF (+6.85% EV)'));
    assert.ok(outBrief.includes('BTC &gt; 25 ADX'), 'single > comparison must remain intact');

    const stray = '>> >> **Detroit Pistons** >> >>\nLine 2\n\nParagraph 2';
    const outStray = formatTerminalText(stray);
    assert.ok(!outStray.includes('&gt;&gt;'));
    assert.ok(outStray.includes('<strong class="text-white font-semibold">Detroit Pistons</strong>'));
    assert.ok(outStray.includes('<br>Line 2</p><p class="leading-relaxed">Paragraph 2</p>'));
});
