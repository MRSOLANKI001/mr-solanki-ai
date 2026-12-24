import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSearchQuery,
  decodeHtmlEntities,
  detectLiveCategories,
  extractWeatherCity,
  getLiveTimeContext,
  parseDuckDuckGoLiteHtml,
  parseGoogleNewsRss,
} from './liveData.ts';

test('buildSearchQuery strips Gujarati filler words and deduplicates live search keywords', () => {
  assert.equal(
    buildSearchQuery('Aaj nu sonu no bhav su che Ahmedabad ma?'),
    'today 24k gold rate Ahmedabad'
  );
  assert.equal(buildSearchQuery('aaj nu petrol no bhav?'), 'today petrol price rate');
});

test('detectLiveCategories identifies weather, gold/news, currency, crypto, time, and general live questions', () => {
  assert.ok(detectLiveCategories('Ahmedabad nu weather su che?').includes('weather'));
  assert.ok(detectLiveCategories('આજે અમદાવાદમાં વરસાદ થશે?').includes('weather'));
  assert.ok(detectLiveCategories('aaj nu sonu no bhav su che?').includes('news'));
  assert.ok(detectLiveCategories('aaj nu sonu no bhav su che?').includes('web'));
  assert.ok(detectLiveCategories('1 dollar ketla rupiya che?').includes('currency'));
  assert.ok(detectLiveCategories('bitcoin price in india').includes('crypto'));
  assert.ok(detectLiveCategories('aaje ketla vagya?').includes('time'));
  assert.ok(detectLiveCategories('India cricket live score').includes('news'));
});

test('extractWeatherCity matches Gujarati, Hindi, English cities and falls back to Ahmedabad', () => {
  assert.equal(extractWeatherCity('સુરતમાં હવામાન કેવું છે?'), 'Surat');
  assert.equal(extractWeatherCity('rajkot weather today'), 'Rajkot');
  assert.equal(extractWeatherCity('weather in Pune tomorrow'), 'Pune');
  assert.equal(extractWeatherCity('aaje garmi ketli che?'), 'Ahmedabad');
});

test('parseDuckDuckGoLiteHtml extracts decoded titles, snippets, and unwraps redirect URLs', () => {
  const sampleHtml = `
    <table>
      <tr><td>1. <a rel="nofollow" href='https://duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fgold' class='result-link'>24K Gold Rate &amp; Price</a></td></tr>
      <tr><td class='result-snippet'>Today&#x27;s 24K gold rate is <b>₹1,26,470</b> per 10g.</td></tr>
    </table>
  `;
  const parsed = parseDuckDuckGoLiteHtml(sampleHtml, 5);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].title, '24K Gold Rate & Price');
  assert.equal(parsed[0].url, 'https://example.com/gold');
  assert.equal(parsed[0].snippet, "Today's 24K gold rate is ₹1,26,470 per 10g.");
});

test('parseGoogleNewsRss extracts headlines, links, and source names cleanly', () => {
  const sampleXml = `
    <rss><channel>
      <item>
        <title><![CDATA[Gold rate hits fresh level - Livemint]]></title>
        <link>https://news.google.com/rss/articles/abc123</link>
        <pubDate>Sat, 19 Dec 2026 09:00:00 GMT</pubDate>
        <source url="https://livemint.com">Livemint</source>
      </item>
    </channel></rss>
  `;
  const items = parseGoogleNewsRss(sampleXml, 5);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'Gold rate hits fresh level - Livemint');
  assert.equal(items[0].source, 'Livemint');
  assert.equal(decodeHtmlEntities('A &amp; B &#39;C&#39;'), "A & B 'C'");
  assert.ok(getLiveTimeContext().includes('Current Live Date & Time'));
});
