import { useState } from 'react';
import {
  Border,
  ListHeader,
  Paragraph,
  SegmentedControl,
  Spacing,
  TableRow,
  TextField,
  Top,
} from '@toss/tds-mobile';
import {
  CURRENCIES,
  FEE_PRESETS,
  calculate,
  formatKrw,
  validate,
  type CurrencyCode,
  type FeePresetId,
  type FxInput,
} from './lib/fx';

const STORAGE_KEY = 'fx-target:v2';

interface FormState {
  currency: CurrencyCode;
  low: string;
  high: string;
  preset: FeePresetId;
  customFee: string;
  budget: string;
}

const DEFAULT_FORM: FormState = {
  currency: 'USD',
  low: '',
  high: '',
  preset: 'tosssec-day',
  customFee: '',
  budget: '',
};

function loadForm(): FormState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULT_FORM, ...JSON.parse(raw), low: '', high: '' };
  } catch {
    // 저장값이 깨져 있으면 기본값으로 시작해요.
  }
  return DEFAULT_FORM;
}

/** 숫자와 소수점 하나만 남겨요. */
function sanitizeDecimal(v: string): string {
  const cleaned = v.replace(/[^0-9.]/g, '');
  const [int, ...rest] = cleaned.split('.');
  return rest.length ? `${int}.${rest.join('').slice(0, 2)}` : int;
}

function sanitizeInt(v: string): string {
  return v.replace(/[^0-9]/g, '');
}

const toNumber = (s: string) => (s === '' ? NaN : Number(s));

export default function App() {
  const [form, setForm] = useState<FormState>(loadForm);

  const update = (patch: Partial<FormState>) => {
    setForm((prev) => {
      const next = { ...prev, ...patch };
      const { currency, preset, customFee, budget } = next;
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ currency, preset, customFee, budget }));
      return next;
    });
  };

  const preset = FEE_PRESETS.find((p) => p.id === form.preset) ?? FEE_PRESETS[0];
  const feePercent = form.preset === 'custom' ? toNumber(form.customFee || '0') : preset.ratePercent;
  const currency = CURRENCIES[form.currency];

  const input: FxInput = {
    currency: form.currency,
    expectedLow: toNumber(form.low),
    expectedHigh: toNumber(form.high),
    feePercent,
    budgetKrw: form.budget ? toNumber(form.budget) : undefined,
  };

  const validation = validate(input);
  const result = validation.ok ? calculate(input) : null;
  const showError = form.low !== '' && form.high !== '' && !validation.ok;
  const rateSuffix = currency.unit === 1 ? '원' : `원 / ${currency.unit}${form.currency}`;

  return (
    <main style={{ paddingBottom: 40 }}>
      <Top
        title={<Top.TitleParagraph size={22}>오늘 얼마에 환전 예약할까요?</Top.TitleParagraph>}
        subtitleBottom={
          <Top.SubtitleParagraph size={15}>
            예상 최저·최고 환율을 넣으면 수수료를 반영한 예약 환율을 알려드려요
          </Top.SubtitleParagraph>
        }
      />

      <div style={{ padding: '0 24px' }}>
        <SegmentedControl
          value={form.currency}
          onChange={(v) => update({ currency: v as CurrencyCode })}
          alignment="fluid"
        >
          {Object.values(CURRENCIES).map((c) => (
            <SegmentedControl.Item key={c.code} value={c.code}>
              {c.code}
            </SegmentedControl.Item>
          ))}
        </SegmentedControl>
      </div>

      <Spacing size={8} />
      <TextField
        variant="line"
        label={`예상 최저 환율 (${currency.label})`}
        labelOption="sustain"
        inputMode="decimal"
        placeholder="예) 1380.50"
        suffix={rateSuffix}
        value={form.low}
        onChange={(e) => update({ low: sanitizeDecimal(e.target.value) })}
      />
      <TextField
        variant="line"
        label={`예상 최고 환율 (${currency.label})`}
        labelOption="sustain"
        inputMode="decimal"
        placeholder="예) 1395.20"
        suffix={rateSuffix}
        value={form.high}
        hasError={showError}
        help={showError && !validation.ok ? validation.message : undefined}
        onChange={(e) => update({ high: sanitizeDecimal(e.target.value) })}
      />

      <ListHeader title={<ListHeader.TitleParagraph>환전 수수료</ListHeader.TitleParagraph>} />
      <div style={{ padding: '0 24px' }}>
        <SegmentedControl
          size="small"
          value={form.preset}
          onChange={(v) => update({ preset: v as FeePresetId })}
          alignment="fluid"
        >
          {FEE_PRESETS.map((p) => (
            <SegmentedControl.Item key={p.id} value={p.id}>
              {p.label}
            </SegmentedControl.Item>
          ))}
        </SegmentedControl>
        <Spacing size={8} />
        <Paragraph typography="t7" color="#8B95A1">
          <Paragraph.Text>
            {preset.note}
            {form.preset !== 'custom' && ` · 편도 ${preset.ratePercent}%`}
          </Paragraph.Text>
        </Paragraph>
      </div>
      {form.preset === 'custom' && (
        <TextField
          variant="line"
          label="수수료율 (편도, 매매기준율 대비)"
          labelOption="sustain"
          inputMode="decimal"
          placeholder="예) 0.25"
          suffix="%"
          value={form.customFee}
          onChange={(e) => update({ customFee: sanitizeDecimal(e.target.value) })}
        />
      )}

      <TextField
        variant="line"
        label="환전할 원화 (선택)"
        labelOption="sustain"
        inputMode="numeric"
        placeholder="예) 1,000,000"
        suffix="원"
        value={form.budget ? formatKrw(Number(form.budget)) : ''}
        onChange={(e) => update({ budget: sanitizeInt(e.target.value) })}
      />

      <Spacing size={16} />
      <Border variant="height16" />

      {result ? (
        <>
          <ListHeader title={<ListHeader.TitleParagraph>이렇게 예약하세요</ListHeader.TitleParagraph>} />
          <ResultCard
            tone="buy"
            title="살 때 (이 환율 이하일 때 구매)"
            rate={result.buyOrderRate}
            suffix={rateSuffix}
            detail={`기준율 ${formatKrw(input.expectedLow, 2)} + 수수료 ${formatKrw(result.buyFeePerUnit, 2)}`}
          />
          <ResultCard
            tone="sell"
            title="팔 때 (이 환율 이상일 때 판매)"
            rate={result.sellOrderRate}
            suffix={rateSuffix}
            detail={`기준율 ${formatKrw(input.expectedHigh, 2)} − 수수료 ${formatKrw(result.sellFeePerUnit, 2)}`}
          />

          <ListHeader title={<ListHeader.TitleParagraph>최저에 사서 최고에 팔면</ListHeader.TitleParagraph>} />
          <TableRow
            align="space-between"
            left="단위당 차익"
            right={`${signed(result.roundTripGainPerUnit, 2)}원`}
          />
          <TableRow
            align="space-between"
            left="수익률"
            right={`${signed(result.roundTripReturnPercent, 2)}%`}
          />
          <TableRow
            align="space-between"
            left="손익분기 변동폭"
            right={`${formatKrw(result.breakEvenSpreadPercent, 2)}% 이상`}
          />
          {result.budget && (
            <>
              <TableRow
                align="space-between"
                left="살 수 있는 외화"
                right={`${result.budget.foreignAmount.toLocaleString('ko-KR', {
                  maximumFractionDigits: currency.decimals,
                })} ${form.currency}`}
              />
              <TableRow align="space-between" left="실제 쓰는 원화" right={`${formatKrw(result.budget.krw)}원`} />
              <TableRow
                align="space-between"
                left="되팔면 받는 원화"
                right={`${formatKrw(result.budget.sellProceedsKrw)}원`}
              />
              <TableRow
                align="space-between"
                left="예상 손익"
                rightFontWeight="bold"
                right={`${signed(result.budget.profitKrw, 0)}원`}
              />
            </>
          )}
          {result.roundTripGainPerUnit <= 0 && (
            <div style={{ padding: '12px 24px' }}>
              <Paragraph typography="t6" color="#F04452">
                <Paragraph.Text>
                  예상 변동폭이 수수료보다 작아서 왕복 환전하면 손해예요.
                </Paragraph.Text>
              </Paragraph>
            </div>
          )}
        </>
      ) : (
        <div style={{ padding: '24px' }}>
          <Paragraph typography="t6" color="#8B95A1">
            <Paragraph.Text>예상 최저·최고 환율을 입력하면 예약할 환율이 나와요.</Paragraph.Text>
          </Paragraph>
        </div>
      )}

      <div style={{ padding: '16px 24px 0' }}>
        <Paragraph typography="t7" color="#B0B8C1">
          <Paragraph.Text>
            환율은 매매기준율 기준이며, 예약 환율은 소수 둘째 자리에서 반올림했어요. 수수료 우대율은
            바뀔 수 있으니 토스 앱에서 실제 적용 환율을 꼭 확인하세요.
          </Paragraph.Text>
        </Paragraph>
      </div>
    </main>
  );
}

function signed(n: number, digits: number) {
  return `${n > 0 ? '+' : ''}${formatKrw(n, digits)}`;
}

function ResultCard(props: {
  tone: 'buy' | 'sell';
  title: string;
  rate: number;
  suffix: string;
  detail: string;
}) {
  const color = props.tone === 'buy' ? '#F04452' : '#3182F6';
  return (
    <div
      style={{
        margin: '0 24px 12px',
        padding: '16px 20px',
        borderRadius: 16,
        background: '#F9FAFB',
      }}
    >
      <Paragraph typography="t6" color="#6B7684">
        <Paragraph.Text>{props.title}</Paragraph.Text>
      </Paragraph>
      <Spacing size={4} />
      <Paragraph typography="t2" fontWeight="bold" color={color}>
        <Paragraph.Text>
          {formatKrw(props.rate, 2)}
          <span style={{ fontSize: 15, marginLeft: 4, color: '#6B7684' }}>{props.suffix}</span>
        </Paragraph.Text>
      </Paragraph>
      <Spacing size={4} />
      <Paragraph typography="t7" color="#8B95A1">
        <Paragraph.Text>{props.detail}</Paragraph.Text>
      </Paragraph>
    </div>
  );
}
