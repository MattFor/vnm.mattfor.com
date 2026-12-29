// node --test test/site.test.mjs   Checks the files that go online: links, metadata, sitemap, robots.txt and llms.txt.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const HOST = 'vnm.mattfor.com';
const ROOT = join(import.meta.dirname, '..', 'site');
// Paths that another build puts on the server
const ELSEWHERE = ['/run'];

const read = (file) => readFileSync(join(ROOT, file), 'utf8');
const files = readdirSync(ROOT, { recursive: true }).filter((file) => statSync(join(ROOT, file)).isFile());
const html = files.filter((file) => file.endsWith('.html') && !/^google\w+\.html$/.test(file));
const pages = html.filter((file) => file !== '404.html' && !/http-equiv="refresh"/i.test(read(file)));
const urlOf = (file) => `https://${HOST}/${file.replace(/(?:^|\/)index\.html$/, '')}`;
const all = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1]);
const plain = (text) => text.replaceAll('&amp;', '&');
const meta = (text, name) =>
    text.match(new RegExp(`<meta\\s[^>]*(?:name|property)="${name}"[^>]*?\\scontent="([^"]*)"`, 's'))?.[1];

function found(path) {
    if (ELSEWHERE.some((start) => path.startsWith(start))) return true;
    const file = decodeURIComponent(path).slice(1);
    return [file, `${file}.html`, join(file, 'index.html')].some(
        (name) => existsSync(join(ROOT, name)) && statSync(join(ROOT, name)).isFile()
    );
}

function faults(check) {
    const list = html.flatMap((file) => check(read(file), file).map((fault) => `${file}: ${fault}`));
    assert.deepEqual(list, []);
}

test('each address in a page leads to a file', () =>
    faults((text, file) => {
        const sets = all(text, /\s(?:srcset|imagesrcset)="([^"]+)"/g).flatMap((set) =>
            set.split(',').map((part) => part.trim().split(/\s+/)[0])
        );
        return [...all(text, /\s(?:href|src|poster)="([^"]+)"/g), ...sets]
            .map((link) => new URL(plain(link), urlOf(file)))
            .filter((url) => url.host === HOST && !found(url.pathname))
            .map((url) => `no file for ${url.pathname}`);
    }));

test('each part of a page that a link names is there', () =>
    faults((text, file) =>
        all(text, /\shref="([^"]+)"/g)
            .map((link) => new URL(plain(link), urlOf(file)))
            .filter((url) => url.href.startsWith(`${urlOf(file)}#`) && url.hash.length > 1)
            .map((url) => decodeURIComponent(url.hash.slice(1)))
            .filter((id) => !text.includes(`id="${id}"`))
            .map((id) => `no part #${id}`)
    ));

test('each page has the data that search engines and chat apps read', () =>
    faults((text, file) => {
        const list = [];
        const need = (good, fault) => good || list.push(fault);
        need(/<html[^>]*\slang="/.test(text), 'no lang');
        need(/<title>[^<]{5,70}<\/title>/.test(text), 'title: 5 to 70 characters');
        need(/<h1[\s>]/.test(text), 'no h1');
        if (!pages.includes(file)) return list;
        const about = plain(meta(text, 'description') ?? '');
        need(about.length >= 50 && about.length <= 200, `description: ${about.length} characters, not 50 to 200`);
        const canonical = text.match(/<link\s[^>]*rel="canonical"[^>]*\shref="([^"]+)"/)?.[1];
        need(canonical?.startsWith(`https://${HOST}/`), 'no canonical address');
        need(canonical === meta(text, 'og:url'), 'og:url is not the canonical address');
        for (const name of ['og:title', 'og:description', 'og:image', 'og:image:alt', 'twitter:card'])
            need(meta(text, name), `no ${name}`);
        need(found(new URL(meta(text, 'og:image') ?? '/none', urlOf(file)).pathname), 'no file for og:image');
        need(/max-image-preview:large/.test(meta(text, 'robots') ?? ''), 'robots: no max-image-preview:large');
        const data = all(text, /<script type="application\/ld\+json">(.*?)<\/script>/gs);
        need(data.length, 'no JSON-LD');
        for (const part of data) JSON.parse(part);
        return list;
    }));

test('each page has a full preview for Discord and other chat apps', () =>
    faults((text, file) => {
        if (!pages.includes(file)) return [];
        const list = [];
        const need = (good, fault) => good || list.push(fault);
        for (const name of [
            'og:type',
            'og:site_name',
            'og:locale',
            'og:image:type',
            'twitter:title',
            'twitter:description',
            'twitter:image',
            'twitter:image:alt'
        ])
            need(meta(text, name), `no ${name}`);
        // Discord paints the bar beside the preview in this colour, so a dark or grey one is no colour
        const colour = meta(text, 'theme-color') ?? '#000000';
        const parts = [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
        need(text.match(/name="theme-color"/g)?.length === 1, 'not one theme-color');
        need(
            Math.max(...parts) >= 110 && Math.max(...parts) - Math.min(...parts) >= 50,
            `theme-color ${colour} is not a visible colour`
        );
        const card = text.match(/<link\s[^>]*type="application\/json\+oembed"[^>]*\shref="([^"]+)"/)?.[1];
        need(card && found(new URL(card, urlOf(file)).pathname), 'no oEmbed file');
        const image = new URL(meta(text, 'og:image') ?? '/none', urlOf(file)).pathname;
        need(meta(text, 'twitter:image') === meta(text, 'og:image'), 'twitter:image is not og:image');
        if (!found(image)) return list;
        const bytes = readFileSync(join(ROOT, image));
        if (image.endsWith('.gif')) {
            const [width, height] = [bytes.readUInt16LE(6), bytes.readUInt16LE(8)];
            need(width === 1200 && height === 630, `the GIF is ${width}x${height}, not 1200x630`);
            need(bytes.includes('NETSCAPE2.0'), 'the GIF does not repeat');
            need(
                meta(text, 'og:image:width') === '1200' && meta(text, 'og:image:height') === '630',
                'og:image:width or height is wrong'
            );
        } else need(file !== 'index.html', 'the picture of the start page is no GIF');
        need(bytes.length < 8 * 1024 * 1024, `the picture has ${(bytes.length / 1048576).toFixed(1)} MB, more than 8`);
        return list;
    }));

test('apps that show a still picture have a small one', () => {
    // The web server gives share.jpg to WhatsApp and others in place of share.gif: WhatsApp takes no more than 600 KB
    const gif = new URL(meta(read('index.html'), 'og:image')).pathname;
    const still = readFileSync(join(ROOT, gif.replace(/\.gif$/, '.jpg')));
    assert.ok(still.length < 300 * 1024, `the still picture has ${still.length >> 10} KB`);
});

test('the oEmbed file names the author', () => {
    const card = JSON.parse(read('oembed.json'));
    assert.deepEqual(
        [card.version, card.type, card.author_name, card.author_url, card.provider_url],
        ['1.0', 'link', 'MattFor', 'https://mattfor.com/', `https://${HOST}/`]
    );
    assert.ok(card.provider_name);
});

test('no page turns a crawler away', () => {
    const robots = read('robots.txt');
    assert.doesNotMatch(robots, /^Disallow:\s*\S/im);
    for (const name of [
        '\\*',
        'Googlebot',
        'bingbot',
        'GPTBot',
        'ClaudeBot',
        'PerplexityBot',
        'CCBot',
        'Google-Extended',
        'archive.org_bot'
    ])
        assert.match(robots, new RegExp(`^User-agent: ${name}$`, 'm'));
    assert.match(robots, /^Content-Signal: search=yes, ai-input=yes, ai-train=yes$/m);
    assert.match(robots, /^Allow: \/$/m);
    assert.ok(robots.includes(`Sitemap: https://${HOST}/sitemap.xml`));
    faults((text, file) =>
        file !== '404.html' && /noindex|nofollow"|noai/i.test(meta(text, 'robots') ?? '') ? ['noindex'] : []
    );
});

test('the sitemap has each page once', () => {
    const canonical = pages.map((file) => read(file).match(/rel="canonical"[^>]*\shref="([^"]+)"/)?.[1] ?? urlOf(file));
    const listed = all(read('sitemap.xml'), /<loc>([^<]+)<\/loc>/g).filter(
        (url) => !ELSEWHERE.some((start) => new URL(url).pathname.startsWith(start))
    );
    assert.deepEqual(listed.toSorted(), [...new Set(canonical)].toSorted());
});

test('llms.txt names the pages', () => {
    const text = read('llms.txt');
    assert.match(text, /^# .+\n\n> .+/);
    const links = all(text, /\]\((https:\/\/[^)]+)\)/g).filter((url) => new URL(url).host === HOST);
    assert.ok(links.length);
    assert.deepEqual(
        links.filter((url) => !found(new URL(url).pathname)),
        []
    );
});

test('the text never addresses the reader', () =>
    faults((text) => {
        const words = text.replace(/<(script|style|pre|code)[\s>].*?<\/\1>/gs, ' ').replace(/<[^>]+>/g, ' ');
        return all(words, /((?:\S+\s+){0,3}\b(?:you|your|yours|yourself)\b(?:\s+\S+){0,3})/gi).map((part) =>
            part.replace(/\s+/g, ' ')
        );
    }));

test('the usual files of a site are there', () =>
    assert.deepEqual(
        ['favicon.ico', '404.html', 'google51cd551df52b5546.html'].filter((file) => !files.includes(file)),
        []
    ));

test('no public address ends with .html or a trailing slash', () => {
    const dirty = (pathname) => pathname.endsWith('.html') || (pathname.length > 1 && pathname.endsWith('/'));
    faults((text, file) => {
        const bad = [];
        const canonical = text.match(/<link\s[^>]*rel="canonical"[^>]*\shref="([^"]+)"/)?.[1];
        if (canonical && dirty(new URL(canonical).pathname)) bad.push(`canonical is not clean: ${canonical}`);
        for (const link of all(text, /\shref="([^"]+)"/g)) {
            if (link.startsWith('#')) continue;
            const url = new URL(plain(link), urlOf(file));
            if (url.host === HOST && dirty(url.pathname)) bad.push(`link is not clean: ${url.pathname}`);
        }
        return bad;
    });
    assert.deepEqual(
        all(read('sitemap.xml'), /<loc>([^<]+)<\/loc>/g).filter((url) => dirty(new URL(url).pathname)),
        []
    );
    assert.deepEqual(
        all(read('llms.txt'), /\]\((https:\/\/[^)]+)\)/g).filter((url) => {
            const parsed = new URL(url);
            return parsed.host === HOST && dirty(parsed.pathname);
        }),
        []
    );
});
