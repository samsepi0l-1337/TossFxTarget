import { describe, expect, it } from 'vitest';
import { calculate, formatKrw, roundRate, validate } from './fx';

describe('calculate', () => {
  it('토스뱅크(수수료 0%)는 예상 최저/최고가 그대로 예약 환율', () => {
    const r = calculate({ currency: 'USD', expectedLow: 1380.5, expectedHigh: 1395.2, feePercent: 0 });
    expect(r.buyOrderRate).toBe(1380.5);
    expect(r.sellOrderRate).toBe(1395.2);
    expect(r.buyFeePerUnit).toBe(0);
    expect(r.roundTripGainPerUnit).toBe(14.7);
    expect(r.breakEvenSpreadPercent).toBe(0);
  });

  it('수수료 0.5%면 살 때는 올리고 팔 때는 내린다', () => {
    const r = calculate({ currency: 'USD', expectedLow: 1400, expectedHigh: 1420, feePercent: 0.5 });
    expect(r.buyOrderRate).toBe(1407);
    expect(r.sellOrderRate).toBe(1412.9);
    expect(r.buyFeePerUnit).toBe(7);
    expect(r.sellFeePerUnit).toBe(7.1);
    expect(r.roundTripGainPerUnit).toBe(5.9);
    expect(r.breakEvenSpreadPercent).toBe(1.01);
  });

  it('변동폭이 수수료보다 작으면 왕복 손해', () => {
    const r = calculate({ currency: 'USD', expectedLow: 1400, expectedHigh: 1405, feePercent: 0.5 });
    expect(r.roundTripGainPerUnit).toBeLessThan(0);
  });

  it('원화 예산으로 외화 수량과 손익을 계산 (USD 센트 버림)', () => {
    const r = calculate({ currency: 'USD', expectedLow: 1400, expectedHigh: 1420, feePercent: 0, budgetKrw: 1_000_000 });
    expect(r.budget?.foreignAmount).toBe(714.28);
    expect(r.budget?.krw).toBe(999_992);
    expect(r.budget?.sellProceedsKrw).toBe(1_014_277);
    expect(r.budget?.profitKrw).toBe(14_285);
  });

  it('엔화는 100엔 단위 환율, 1엔 단위로 버림', () => {
    const r = calculate({ currency: 'JPY', expectedLow: 920, expectedHigh: 930, feePercent: 0, budgetKrw: 100_000 });
    expect(r.budget?.foreignAmount).toBe(10869);
    expect(r.budget?.krw).toBe(99_995);
    expect(r.budget?.sellProceedsKrw).toBe(101_081);
  });
});

describe('validate', () => {
  it('최고 < 최저 거부', () => {
    expect(validate({ currency: 'USD', expectedLow: 1400, expectedHigh: 1390, feePercent: 0 }).ok).toBe(false);
  });
  it('빈 값 거부', () => {
    expect(validate({ currency: 'USD', expectedLow: 0, expectedHigh: 1390, feePercent: 0 }).ok).toBe(false);
  });
});

describe('roundRate', () => {
  it('부동소수 오차 보정', () => {
    expect(roundRate(1.005)).toBe(1.01);
  });
});


describe('formatKrw', () => {
  it.each([0, 2, 3])('preserves original Korean output at %i fraction digits', (digits) => {
    for (const value of [0, -0, -1234.565, 999999.995, 12.4, Infinity, NaN]) {
      const expected = value.toLocaleString('ko-KR', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
      expect(formatKrw(value, digits)).toBe(expected);
    }
  });

  it('keeps the default fraction digits and invalid-precision errors', () => {
    expect(formatKrw(1234.5)).toBe(formatKrw(1234.5, 0));
    expect(() => formatKrw(1, -1)).toThrow(RangeError);
  });
});
