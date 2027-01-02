import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const BASE_URL = 'https://terminalsoftware.online';

const NON_PUBLIC_FILES = new Set([
    '404.html',
    'account.html',
    'arb-calculator.html',
    'brand-portal.html',
    'demo/index.html',
    'google92fb6e053c3e37e0.html',
    'greenbar/404.html',
    'tracker.html',
    'tutorials/tutorial-base.html',
    'tutorials/ev-calculator-template.html'
]);

function walkHtml(dir, results = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (['node_modules', '.git', '.github', 'greenbar-app-main', 'playwright-report', 'test-results'].includes(entry.name)) {
            continue;
        }
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            walkHtml(full, results);
        } else if (entry.name.endsWith('.html')) {
            results.push(path.relative(ROOT, full).replace(/\\/g, '/'));
        }
    }
    return results.sort();
}

function resolveLocalUrlToFile(urlStr) {
    assert.ok(urlStr.startsWith(BASE_URL), `Expected absolute terminalsoftware.online URL, got: ${urlStr}`);
    const clean = urlStr.slice(BASE_URL.length).split('?')[0].split('#')[0];
    if (clean === '' || clean === '/') {
        return path.join(ROOT, 'index.html');
    }
    if (clean.endsWith('/')) {
        return path.join(ROOT, clean.slice(1), 'index.html');
    }
    const direct = path.join(ROOT, clean.slice(1));
    if (fs.existsSync(direct) && fs.statSync(direct).isFile()) {
        return direct;
    }
    return path.join(ROOT, clean.slice(1), 'index.html');
}

test('General SEO: all public HTML pages have unique titles/descriptions, valid canonicals, OG/Twitter tags, and clean UTF-8 JSON-LD', () => {
    const allHtml = walkHtml(ROOT);
    const seenTitles = new Map();
    const seenDescriptions = new Map();

    for (const rel of allHtml) {
        const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        if (NON_PUBLIC_FILES.has(rel)) {
            assert.doesNotMatch(
                fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8'),
                new RegExp(rel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
                `Non-public file ${rel} must not appear in sitemap.xml`
            );
            continue;
        }

        assert.doesNotMatch(html, /teminal-logo\.jpg/i, `${rel} still references teminal-logo.jpg`);
        assert.doesNotMatch(html, /reddit\.com\/user\/Terminal-Software/i, `${rel} still references dead Reddit account`);
        assert.doesNotMatch(html, /<meta[^>]+name=["']robots["'][^>]+noindex/i, `Public page ${rel} must be indexable`);

        const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.trim();
        assert.ok(title && title.length > 5, `${rel} missing <title>`);
        assert.ok(!seenTitles.has(title), `Duplicate title "${title}" in ${rel} and ${seenTitles.get(title)}`);
        seenTitles.set(title, rel);

        const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)
            || html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
        const desc = descMatch?.[1]?.trim();
        assert.ok(desc && desc.length >= 40, `${rel} missing or thin meta description`);
        assert.ok(!seenDescriptions.has(desc), `Duplicate description in ${rel} and ${seenDescriptions.get(desc)}`);
        seenDescriptions.set(desc, rel);

        const canon = (html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i) || [])[1];
        assert.ok(canon, `${rel} missing canonical link`);
        assert.ok(fs.existsSync(resolveLocalUrlToFile(canon)), `Broken canonical target ${canon} in ${rel}`);

        const ogImg = (html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']*)["']/i) || [])[1];
        const twImg = (html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']*)["']/i) || [])[1];
        assert.ok(ogImg, `${rel} missing og:image`);
        assert.ok(twImg, `${rel} missing twitter:image`);
        assert.ok(fs.existsSync(resolveLocalUrlToFile(ogImg)), `Missing og:image file ${ogImg} referenced in ${rel}`);
        assert.ok(fs.existsSync(resolveLocalUrlToFile(twImg)), `Missing twitter:image file ${twImg} referenced in ${rel}`);

        if (rel !== 'greenbar/index.html') {
            assert.ok(/<h1\b/i.test(html), `${rel} missing semantic <h1>`);
        } else {
            assert.ok(/id="root"/.test(html), 'greenbar/index.html missing React root mount');
        }

        const ldMatches = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
        assert.ok(ldMatches.length >= 1, `${rel} missing JSON-LD structured data`);
        for (const m of ldMatches) {
            const rawJson = m[1];
            assert.doesNotMatch(rawJson, /&(amp|quot|lt|gt|#\d+);/, `${rel} JSON-LD contains HTML entity`);
            assert.doesNotMatch(rawJson, /"FAQPage"/, `${rel} JSON-LD contains disallowed FAQPage type`);
            const parsed = JSON.parse(rawJson);

            // Check any terminalsoftware.online image URLs inside JSON-LD resolve to real files
            const imgMatches = [...rawJson.matchAll(/"https:\/\/terminalsoftware\.online\/[^"\s]+\.(?:png|jpg|jpeg|svg|webp)(?:\?[^"]*)?"/gi)];
            for (const im of imgMatches) {
                const urlVal = im[0].slice(1, -1);
                assert.ok(fs.existsSync(resolveLocalUrlToFile(urlVal)), `Broken JSON-LD image ${urlVal} in ${rel}`);
            }
            assert.ok(parsed['@context'] === 'https://schema.org');
        }
    }
});

test('GEO Configuration: robots.txt, llms.txt, and sitemap.xml are valid and free of dead links', () => {
    const robots = fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8');
    for (const bot of ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Perplexity-User', 'Claude-SearchBot', 'Claude-User']) {
        assert.match(robots, new RegExp(`User-agent:\\s*${bot}`), `robots.txt missing ${bot}`);
    }
    assert.match(robots, /Sitemap:\s*https:\/\/terminalsoftware\.online\/sitemap\.xml/);

    const llms = fs.readFileSync(path.join(ROOT, 'llms.txt'), 'utf8');
    assert.match(llms, /^# Terminal Software/m);
    assert.match(llms, /Gridiron Mogul.*January 22, 2027.*\$9\.99/);
    assert.match(llms, /\/tools\/arbitrage-calculator\.html/);
    assert.match(llms, /\/tools\/kelly-criterion-calculator\.html/);
    assert.match(llms, /\/tools\/promo-converter\.html/);
    assert.match(llms, /\/tools\/odds-converter\.html/);

    const llmsUrls = [...llms.matchAll(/https:\/\/terminalsoftware\.online[^\s)]+/g)].map((m) => m[0]);
    for (const u of llmsUrls) {
        assert.ok(fs.existsSync(resolveLocalUrlToFile(u)), `Broken URL in llms.txt: ${u}`);
    }

    const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
    const locs = [...sitemap.matchAll(/<loc>(https:\/\/terminalsoftware\.online[^<]*)<\/loc>/g)].map((m) => m[1]);
    assert.ok(locs.length >= 60, 'sitemap.xml should list all public URLs');
    const lastmods = [...sitemap.matchAll(/<lastmod>2027-01-02<\/lastmod>/g)];
    assert.equal(lastmods.length, locs.length, 'Every sitemap <url> must have <lastmod>2027-01-02</lastmod>');
    for (const loc of locs) {
        const target = resolveLocalUrlToFile(loc);
        assert.ok(fs.existsSync(target), `Dead sitemap link: ${loc}`);
    }
});

test('PSEO Builder: deterministic build, Quality Gate enforcement, and component guardrails', () => {
    const output = execFileSync('node', ['scripts/build-pseo.mjs'], { cwd: ROOT, encoding: 'utf8' });
    assert.match(output, /Built 4 PSEO tool pages in \/tools\//);

    for (const slug of ['arbitrage-calculator', 'kelly-criterion-calculator', 'promo-converter', 'odds-converter']) {
        const html = fs.readFileSync(path.join(ROOT, 'tools', `${slug}.html`), 'utf8');
        assert.match(html, /SoftwareApplication/);
        assert.match(html, /BreadcrumbList/);
        assert.match(html, /Ask AI to Explain This Calculation/);
        assert.match(html, /Worked Example/i);
    }

    const componentsSrc = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'components.js'), 'utf8');
    assert.match(componentsSrc, /document\.querySelector\('script\[type="application\/ld\+json"\]'\)\) return;/);
    assert.match(componentsSrc, /'\/tools\/'/);
});
