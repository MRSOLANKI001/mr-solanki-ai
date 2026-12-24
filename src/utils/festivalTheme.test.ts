import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFestivalFaviconDataUrl,
  detectActiveFestivalId,
  resolveFestivalTheme,
} from './festivalTheme.ts';

test('detectActiveFestivalId matches fixed and lunar festivals accurately', () => {
  assert.equal(detectActiveFestivalId(new Date(2026, 11, 24)), 'christmas');
  assert.equal(detectActiveFestivalId(new Date(2026, 0, 1)), 'newyear');
  assert.equal(detectActiveFestivalId(new Date(2026, 0, 14)), 'uttarayan');
  assert.equal(detectActiveFestivalId(new Date(2026, 0, 26)), 'republic');
  assert.equal(detectActiveFestivalId(new Date(2026, 2, 4)), 'holi');
  assert.equal(detectActiveFestivalId(new Date(2026, 7, 15)), 'independence');
  assert.equal(detectActiveFestivalId(new Date(2026, 9, 15)), 'navratri');
  assert.equal(detectActiveFestivalId(new Date(2026, 10, 8)), 'diwali');
  assert.equal(detectActiveFestivalId(new Date(2026, 5, 10)), 'default');
});

test('resolveFestivalTheme honors manual preview overrides and auto mode', () => {
  const auto = resolveFestivalTheme('auto', new Date(2026, 11, 24));
  assert.equal(auto.id, 'christmas');

  const forced = resolveFestivalTheme('diwali', new Date(2026, 5, 10));
  assert.equal(forced.id, 'diwali');
  assert.equal(forced.androidAliasName, 'DiwaliAlias');

  const classic = resolveFestivalTheme('default', new Date(2026, 11, 24));
  assert.equal(classic.id, 'default');
});

test('buildFestivalFaviconDataUrl generates valid SVG data URLs per festival', () => {
  const diwali = resolveFestivalTheme('diwali');
  const url = buildFestivalFaviconDataUrl(diwali);
  assert.ok(url.startsWith('data:image/svg+xml;charset=utf-8,'));
  assert.ok(decodeURIComponent(url).includes(diwali.accent));
});
