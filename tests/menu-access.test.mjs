import test from 'node:test';
import assert from 'node:assert/strict';
import { canOpen, landingPage } from '../lib/menu-access.mjs';

test('menu grant protects a direct payment URL and falls back to a granted landing page', () => {
  assert.equal(canOpen(['schedule'], 'payments'), false);
  assert.equal(canOpen(['schedule'], 'schedule'), true);
  assert.equal(landingPage(['schedule'], 'payments'), 'schedule');
  assert.equal(landingPage([], 'home'), null);
  assert.equal(canOpen(['unknown'], 'unknown'), false);
});
