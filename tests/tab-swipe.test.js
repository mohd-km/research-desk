import test from 'node:test';
import assert from 'node:assert/strict';
import { swipeDirection } from '../frontend/tab-swipe.js';

test('swipeDirection detects horizontal tab swipes and ignores short, slow, or vertical gestures', () => {
  assert.equal(swipeDirection({ dx: -90, dy: 10, durationMs: 220 }), 1);
  assert.equal(swipeDirection({ dx: 90, dy: -12, durationMs: 240 }), -1);
  assert.equal(swipeDirection({ dx: -50, dy: 0, durationMs: 180 }), 0);
  assert.equal(swipeDirection({ dx: -90, dy: 70, durationMs: 200 }), 0);
  assert.equal(swipeDirection({ dx: -100, dy: 5, durationMs: 650 }), 0);
});
