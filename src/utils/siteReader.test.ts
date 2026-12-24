import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSiteSearchUrl,
  detectAppShellInfo,
  extractPageContent,
  extractSiteSearchQuery,
  extractUrlFromMessage,
  findRelevantSubpageUrl,
  isPrivateIpAddress,
  mergeUserPastedSiteData,
  normalizeAndValidatePublicUrl,
  wantsDirectWebOpen,
} from './siteReader.ts';

test('normalizeAndValidatePublicUrl accepts public URLs and blocks private/local/unsafe schemes', () => {
  const ok = normalizeAndValidatePublicUrl('example.com/about');
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.url, 'https://example.com/about');
    assert.equal(ok.hostname, 'example.com');
  }

  assert.equal(normalizeAndValidatePublicUrl('javascript:alert(1)').ok, false);
  assert.equal(normalizeAndValidatePublicUrl('file:///etc/passwd').ok, false);
  assert.equal(normalizeAndValidatePublicUrl('http://localhost:3000').ok, false);
  assert.equal(normalizeAndValidatePublicUrl('http://127.0.0.1/admin').ok, false);
  assert.equal(normalizeAndValidatePublicUrl('http://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(normalizeAndValidatePublicUrl('http://[::1]/').ok, false);
  assert.equal(normalizeAndValidatePublicUrl('http://192.168.1.1').ok, false);
  assert.equal(normalizeAndValidatePublicUrl('http://user:pass@example.com').ok, false);
  assert.equal(isPrivateIpAddress('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateIpAddress('10.0.0.5'), true);
  assert.equal(isPrivateIpAddress('93.184.216.34'), false);
});

test('extractUrlFromMessage detects URLs and domains pasted in Gujarati/English chat messages', () => {
  assert.equal(
    extractUrlFromMessage('https://www.wikipedia.org/wiki/Gujarat aa site par kam kro'),
    'https://www.wikipedia.org/wiki/Gujarat'
  );
  assert.equal(
    extractUrlFromMessage('gujaratuniversity.ac.in check kro ane summary aapo'),
    'https://gujaratuniversity.ac.in/'
  );
  assert.equal(extractUrlFromMessage('aaj nu weather su che?'), null);
});

test('extractPageContent strips scripts/styles and extracts contacts, search forms, headings, and safe links', () => {
  const html = `
    <html>
      <head>
        <title>Solanki Demo Store</title>
        <meta name="description" content="Best electronics in Gujarat" />
        <meta property="og:image" content="https://solankistore.com/banner.jpg" />
        <script>alert('xss')</script>
        <style>.hidden{display:none}</style>
      </head>
      <body>
        <h1>Welcome to Solanki Store</h1>
        <form action="/search" method="get">
          <input type="search" name="q" placeholder="Search products..." />
        </form>
        <p>Phones starting at ₹12,999. Call +91 98765 43210 or mail help@solankistore.com.</p>
        <input type="text" name="customer_name" placeholder="Your Name" />
        <a href="/contact">Contact Us</a>
        <a href="/pricing">Pricing Plans</a>
        <a href="javascript:void(0)">Ignore JS</a>
      </body>
    </html>
  `;
  const data = extractPageContent(html, 'https://solankistore.com/');
  assert.equal(data.title, 'Solanki Demo Store');
  assert.equal(data.description, 'Best electronics in Gujarat');
  assert.equal(data.imageUrl, 'https://solankistore.com/banner.jpg');
  assert.ok(data.headings.includes('Welcome to Solanki Store'));
  assert.ok(data.contacts.emails.includes('help@solankistore.com'));
  assert.equal(data.contacts.phones.length, 1);
  assert.equal(data.searchForm?.actionUrl, 'https://solankistore.com/search');
  assert.equal(data.searchForm?.queryParam, 'q');
  assert.ok(data.formFields.some((f) => f.label === 'Your Name'));
  assert.ok(data.textContent.includes('₹12,999'));
  assert.equal(data.textContent.includes('alert'), false);
  assert.equal(data.links.length, 2);
  assert.equal(data.links[0].url, 'https://solankistore.com/contact');

  assert.equal(
    findRelevantSubpageUrl(data.links, 'contact number ane address batao', 'solankistore.com')?.url,
    'https://solankistore.com/contact'
  );
  assert.equal(
    findRelevantSubpageUrl(data.links, 'Pricing Plans kholo', 'solankistore.com')?.url,
    'https://solankistore.com/pricing'
  );
  assert.equal(
    buildSiteSearchUrl(data.searchForm, 'iPhone 16', data.url),
    'https://solankistore.com/search?q=iPhone+16'
  );
  assert.equal(
    extractSiteSearchQuery('wikipedia.org open kri ne Gujarat search kro'),
    'Gujarat'
  );
  assert.equal(wantsDirectWebOpen('example.com open kri ne kam kro'), true);
});

test('detectAppShellInfo detects login-protected JS software shells and mergeUserPastedSiteData extracts contacts', () => {
  const spaHtml = `
    <!doctype html>
    <html>
      <head>
        <title>Bonanza Luxe</title>
        <link rel="manifest" href="/manifest.webmanifest" />
        <script defer src="/assets/bzlogin-1234.js"></script>
      </head>
      <body><div>Opening your software…</div></body>
    </html>
  `;
  const shell = extractPageContent(spaHtml, 'https://live.luxenlook.com/');
  const info = detectAppShellInfo(spaHtml, shell);
  assert.equal(info.isJsShell, true);
  assert.equal(info.isLoginPortal, true);

  const pasted = mergeUserPastedSiteData(
    { ...shell, isFallback: true, isLoginPortal: true, blocksFrames: true, fallbackNote: 'Login needed' },
    'Daily Closing Report\nTotal Sales: ₹42,500\nSupport: +91 96648 09466\nMail: supportluxenlook@gmail.com'
  );
  assert.equal(pasted.isUserPasted, true);
  assert.equal(pasted.isFallback, false);
  assert.equal(pasted.wordCount, 12);
  assert.equal(pasted.contacts.phones.length, 1);
  assert.ok(pasted.contacts.emails.includes('supportluxenlook@gmail.com'));
  assert.equal(pasted.blocksFrames, true);
});
