import { describe, expect, it } from 'vitest';
import { anchoredPan, ignoreKey } from './canvasInteraction';

describe('Tuval koordinatları', () => {
  it.each([0.4, 1, 1.12, 3.5, 6])('yakınlaştırma %s iken imlecin altındaki mm noktasını korur', (next) => {
    const pan = { x: 7.4, y: -9.6 },
      offset = { x: -113.7, y: 72.9 };
    const scale = 3.1,
      zoom = 1.6;
    const result = anchoredPan(pan, offset, scale, zoom, next);
    for (const axis of ['x', 'y'] as const) {
      const before = offset[axis] / scale - pan[axis];
      const after = offset[axis] / ((scale * next) / zoom) - result[axis];
      expect(after).toBeCloseTo(before, 10);
    }
  });
  it.each(['input', 'select', 'textarea', 'div'])('%s içinde kısayolları devre dışı bırakır', (tag) => {
    const node = document.createElement(tag);
    if (tag === 'div') node.setAttribute('contenteditable', 'true');
    const event = new KeyboardEvent('keydown', { key: 'e' });
    node.dispatchEvent(event);
    expect(ignoreKey(event)).toBeTruthy();
  });
});
