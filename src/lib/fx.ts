export type CurrencyCode = 'USD' | 'JPY' | 'EUR';

export interface Currency {
  code: CurrencyCode;
  label: string;
  /** 환율 표기 단위. 엔화는 100엔당 원화로 고시돼요. */
  unit: number;
  /** 외화 금액 최소 단위 (소수 자릿수) */
  decimals: number;
}

export const CURRENCIES: Record<CurrencyCode, Currency> = {
  USD: { code: 'USD', label: '미국 달러', unit: 1, decimals: 2 },
  JPY: { code: 'JPY', label: '일본 엔 (100엔)', unit: 100, decimals: 0 },
  EUR: { code: 'EUR', label: '유로', unit: 1, decimals: 2 },
};

export type FeePresetId = 'tossbank' | 'tosssec-day' | 'tosssec-night' | 'custom';

export interface FeePreset {
  id: FeePresetId;
  label: string;
  /** 매매기준율 대비 편도 수수료율 (%) */
  ratePercent: number;
  note: string;
}

/**
 * 2026-12 기준 공개 정보.
 * - 토스뱅크 외화통장: 살 때·팔 때 환전 수수료 없음 (tossbank.com/articles/currency-exchange)
 * - 토스증권: 기본 스프레드 1%, 정규시간 95% 우대(0.05%) / 그 외 50% 우대(0.5%) — 공식 공지로 재확인 필요
 */
export const FEE_PRESETS: FeePreset[] = [
  { id: 'tosssec-day', label: '증권 주간', ratePercent: 0.05, note: '토스증권 정규시간 95% 우대' },
  { id: 'tosssec-night', label: '증권 야간', ratePercent: 0.5, note: '토스증권 야간·주말 50% 우대' },
  { id: 'tossbank', label: '토스뱅크', ratePercent: 0, note: '외화통장 환전 수수료 무료' },
  { id: 'custom', label: '직접 입력', ratePercent: 0, note: '수수료율을 직접 입력해요' },
];

export interface FxInput {
  currency: CurrencyCode;
  /** 오늘 예상 최저 매매기준율 (원) */
  expectedLow: number;
  /** 오늘 예상 최고 매매기준율 (원) */
  expectedHigh: number;
  /** 편도 수수료율 (%) */
  feePercent: number;
  /** 환전에 쓸 원화 (선택) */
  budgetKrw?: number;
}

export interface FxResult {
  /** 살 때 예약할 환율: 예상 최저 기준율에 수수료를 더한 실제 적용 환율 */
  buyOrderRate: number;
  /** 팔 때 예약할 환율: 예상 최고 기준율에서 수수료를 뺀 실제 적용 환율 */
  sellOrderRate: number;
  /** 단위당 수수료 (원) */
  buyFeePerUnit: number;
  sellFeePerUnit: number;
  /** 왕복(최저에 사서 최고에 팔기) 단위당 차익 (원) */
  roundTripGainPerUnit: number;
  /** 왕복 수익률 (%) */
  roundTripReturnPercent: number;
  /** 수수료를 감안해 손익분기가 되는 최고/최저 환율 비율 하한 (%) — 이만큼 벌어져야 이득 */
  breakEvenSpreadPercent: number;
  budget?: {
    krw: number;
    foreignAmount: number;
    sellProceedsKrw: number;
    profitKrw: number;
  };
}

export type FxValidation = { ok: true } | { ok: false; message: string };

export function validate(input: FxInput): FxValidation {
  const { expectedLow, expectedHigh, feePercent, budgetKrw } = input;
  if (!(expectedLow > 0) || !(expectedHigh > 0)) {
    return { ok: false, message: '예상 최저·최고 환율을 입력해 주세요.' };
  }
  if (expectedHigh < expectedLow) {
    return { ok: false, message: '최고 환율이 최저 환율보다 낮아요.' };
  }
  if (!(feePercent >= 0) || feePercent >= 100) {
    return { ok: false, message: '수수료율은 0% 이상 100% 미만이어야 해요.' };
  }
  if (budgetKrw !== undefined && !(budgetKrw >= 0)) {
    return { ok: false, message: '환전 금액이 올바르지 않아요.' };
  }
  return { ok: true };
}

/** 소수 둘째 자리(전신환 고시 단위)로 반올림. 부동소수 오차를 피하려고 EPSILON 보정. */
export function roundRate(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function floorTo(n: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.floor(n * f + 1e-9) / f;
}

export function calculate(input: FxInput): FxResult {
  const v = validate(input);
  if (!v.ok) throw new Error(v.message);

  const { expectedLow: low, expectedHigh: high } = input;
  const fee = input.feePercent / 100;
  const currency = CURRENCIES[input.currency];

  // 살 때 적용 환율 = 기준율 × (1 + 수수료), 팔 때 = 기준율 × (1 − 수수료)
  // 예상 최저에서 체결되게 하려면 "이 환율 이하일 때 구매"를 최저 기준의 적용 환율로 등록해요.
  const buyOrderRate = roundRate(low * (1 + fee));
  const sellOrderRate = roundRate(high * (1 - fee));

  const gain = roundRate(sellOrderRate - buyOrderRate);
  const result: FxResult = {
    buyOrderRate,
    sellOrderRate,
    buyFeePerUnit: roundRate(buyOrderRate - low),
    sellFeePerUnit: roundRate(high - sellOrderRate),
    roundTripGainPerUnit: gain,
    roundTripReturnPercent: roundRate((gain / buyOrderRate) * 100),
    breakEvenSpreadPercent: roundRate(((1 + fee) / (1 - fee) - 1) * 100),
  };

  if (input.budgetKrw && input.budgetKrw > 0) {
    const krw = input.budgetKrw;
    const foreignAmount = floorTo((krw / buyOrderRate) * currency.unit, currency.decimals);
    const sellProceedsKrw = Math.floor((foreignAmount / currency.unit) * sellOrderRate + 1e-9);
    const spentKrw = Math.ceil((foreignAmount / currency.unit) * buyOrderRate - 1e-9);
    result.budget = {
      krw: spentKrw,
      foreignAmount,
      sellProceedsKrw,
      profitKrw: sellProceedsKrw - spentKrw,
    };
  }

  return result;
}

// The UI repeatedly uses 0 or 2 digits; keep just those two formatters.
const krwFormatters = new Map<number, Intl.NumberFormat>();

export function formatKrw(n: number, fractionDigits = 0): string {
  let formatter = krwFormatters.get(fractionDigits);
  if (!formatter) {
    formatter = new Intl.NumberFormat('ko-KR', {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    });
    if (fractionDigits === 0 || fractionDigits === 2) krwFormatters.set(fractionDigits, formatter);
  }
  return formatter.format(n);
}
