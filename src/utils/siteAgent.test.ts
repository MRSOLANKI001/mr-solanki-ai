import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDuckDuckGoSiteQuery,
  extractStructuredHighlights,
  resolveLinkFromPage,
  sanitizeFormDraftFields,
  shouldRouteToSiteAgent,
} from './siteAgent.ts';
import type { SitePageData } from './siteReader.ts';

test('sanitizeFormDraftFields strips passwords, OTPs, cards, hidden, and file fields', () => {
  const result = sanitizeFormDraftFields(
    [
      { name: 'full_name', label: 'Full Name', value: 'Raj Solanki', type: 'text' },
      { name: 'city', label: 'City', value: 'Surat', type: 'text' },
      { name: 'password', label: 'Password', value: 'secret123', type: 'text' },
      { name: 'user_otp', label: 'Enter OTP', value: '456789', type: 'number' },
      { name: 'card_number', label: 'Card Number', value: '4111222233334444', type: 'text' },
      { name: 'upi_pin', label: 'UPI PIN', value: '1234', type: 'text' },
      { name: 'csrf', label: 'Token', value: 'abc', type: 'hidden' },
      { name: 'resume', label: 'Upload Resume', value: 'a.pdf', type: 'file' },
      { name: 'email', label: 'Email', value: 'raj@example.com', type: 'email' },
    ],
    [
      { name: 'full_name', type: 'text', label: 'Full Name' },
      { name: 'email', type: 'email', label: 'Email' },
      { name: 'secret_pass', type: 'password', label: 'Code' },
    ]
  );

  assert.equal(result.length, 3);
  assert.deepEqual(
    result.map((f) => f.name),
    ['full_name', 'city', 'email']
  );
});

test('extractStructuredHighlights extracts prices, dates, contacts, and key lines', () => {
  const page: SitePageData = {
    url: 'https://example.com/shop',
    hostname: 'example.com',
    title: 'Shop',
    description: 'Shop deals',
    headings: ['Phones'],
    contacts: { phones: ['+91 9876543210'], emails: ['support@example.com'] },
    formFields: [],
    textContent: [
      'Special offer valid till 25 Dec 2026 on smartphones.',
      'Moto G85 5G price ₹16,999 with 15% discount today.',
      'Charger adapter available at Rs. 899 in Surat store.',
      'Call +91 9876543210 or email support@example.com for order help.',
    ].join('\n'),
    wordCount: 38,
    links: [],
    fetchedAt: Date.now(),
  };

  const highlights = extractStructuredHighlights(page);
  assert.ok(highlights.prices.some((p) => p.includes('16,999')));
  assert.ok(highlights.prices.some((p) => p.includes('899')));
  assert.deepEqual(highlights.dates, ['25 Dec 2026']);
  assert.deepEqual(highlights.phones, ['+91 9876543210']);
  assert.deepEqual(highlights.emails, ['support@example.com']);
  assert.ok(highlights.keyLines.length >= 2);
});

test('resolveLinkFromPage matches exact URL, exact label, and partial tokens', () => {
  const links = [
    { text: 'Breaking News', url: 'https://bbc.com/news' },
    { text: 'Technology Stories', url: 'https://bbc.com/technology' },
    { text: 'Contact Support', url: 'https://bbc.com/contact' },
  ];

  assert.equal(resolveLinkFromPage(links, 'https://bbc.com/news')?.text, 'Breaking News');
  assert.equal(resolveLinkFromPage(links, 'Contact Support')?.url, 'https://bbc.com/contact');
  assert.equal(resolveLinkFromPage(links, 'technology')?.url, 'https://bbc.com/technology');
  assert.equal(resolveLinkFromPage(links, 'xyzunknownpage'), null);
});

test('buildDuckDuckGoSiteQuery scopes search to hostname cleanly', () => {
  assert.equal(
    buildDuckDuckGoSiteQuery('www.amazon.in', 'mobile under 15000'),
    'site:amazon.in mobile under 15000'
  );
  assert.equal(buildDuckDuckGoSiteQuery('gujarat.gov.in', ''), 'site:gujarat.gov.in');
});

test('shouldRouteToSiteAgent routes active-site tasks to agent and keeps pure device actions separate', () => {
  assert.equal(shouldRouteToSiteAgent('check bbc.com news', null, true), true);
  assert.equal(shouldRouteToSiteAgent('flipkart.com open kri ne iphone 15 price batao', null, true), true);
  assert.equal(shouldRouteToSiteAgent('youtube.com open kri ne garba search kro', null, true), true);
  assert.equal(shouldRouteToSiteAgent('contact page open kro', 'https://openai.com', false), true);
  assert.equal(shouldRouteToSiteAgent('Technology section open kro', 'https://bbc.com', false), true);
  assert.equal(shouldRouteToSiteAgent('top 3 news vachho', 'https://bbc.com', false), true);
  assert.equal(shouldRouteToSiteAgent('set 2 minute timer', 'https://bbc.com', false), false);
  assert.equal(shouldRouteToSiteAgent('Call 9876543210', 'https://bbc.com', false), false);
  assert.equal(shouldRouteToSiteAgent('hello how are you', null, false), false);
  assert.equal(shouldRouteToSiteAgent('open timer on this site', 'https://bbc.com', false), true);
});
