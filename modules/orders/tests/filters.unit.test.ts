import { describe, expect, it } from 'vitest';
import { zonedDayStart } from '../web/format';

describe('order date filters', () => {
  it('starts a day where the viewer’s day starts', () => {
    expect(zonedDayStart('2026-12-02', 'Asia/Jerusalem')).toBe('2026-12-01T22:00:00.000Z');
    expect(zonedDayStart('2026-07-02', 'Asia/Jerusalem')).toBe('2026-07-01T21:00:00.000Z');
    expect(zonedDayStart('2026-12-02', 'Asia/Jerusalem', 1)).toBe('2026-12-02T22:00:00.000Z');
    expect(zonedDayStart('2026-12-02', 'America/New_York')).toBe('2026-12-02T05:00:00.000Z');
  });
  it('falls back to UTC for a missing or unknown zone', () => {
    expect(zonedDayStart('2026-12-02', undefined)).toBe('2026-12-02T00:00:00.000Z');
    expect(zonedDayStart('2026-12-02', 'Not/AZone')).toBe('2026-12-02T00:00:00.000Z');
  });
  it('handles a daylight-saving change on the day', () => {
    // Israel moves clocks forward on Friday 27 March 2026 at 02:00.
    expect(zonedDayStart('2026-03-27', 'Asia/Jerusalem')).toBe('2026-03-26T22:00:00.000Z');
    expect(zonedDayStart('2026-03-28', 'Asia/Jerusalem')).toBe('2026-03-27T21:00:00.000Z');
  });
});
