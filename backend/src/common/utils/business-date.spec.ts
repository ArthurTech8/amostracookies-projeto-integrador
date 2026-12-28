import { businessToday } from './business-date';

describe('businessToday', () => {
  it('usa o dia de São Paulo, mesmo quando em UTC já é o dia seguinte', () => {
    expect(businessToday(new Date('2026-12-24T02:59:59Z'))).toBe('2026-12-23');
    expect(businessToday(new Date('2026-12-24T03:00:00Z'))).toBe('2026-12-24');
  });
});
