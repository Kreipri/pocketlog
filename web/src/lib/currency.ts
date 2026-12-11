/** Display currency. Amounts are not converted when this changes. */
export const CURRENCIES = [
  { code: 'USD', name: 'US dollar' },
  { code: 'EUR', name: 'Euro' },
  { code: 'GBP', name: 'British pound' },
  { code: 'CAD', name: 'Canadian dollar' },
  { code: 'AUD', name: 'Australian dollar' },
  { code: 'NZD', name: 'New Zealand dollar' },
  { code: 'SGD', name: 'Singapore dollar' },
  { code: 'HKD', name: 'Hong Kong dollar' },
  { code: 'JPY', name: 'Japanese yen' },
  { code: 'KRW', name: 'South Korean won' },
  { code: 'PHP', name: 'Philippine peso' },
  { code: 'THB', name: 'Thai baht' },
  { code: 'INR', name: 'Indian rupee' },
  { code: 'MXN', name: 'Mexican peso' },
  { code: 'BRL', name: 'Brazilian real' },
  { code: 'CHF', name: 'Swiss franc' },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]['code'];

let current: CurrencyCode = 'USD';

export function knownCurrency(code: string | undefined | null): CurrencyCode {
  return CURRENCIES.some(c => c.code === code) ? code as CurrencyCode : 'USD';
}

export function setCurrency(code: string | undefined) { current = knownCurrency(code); }
export function currencyCode(): CurrencyCode { return current; }

export function currencySymbol(): string {
  const parts = new Intl.NumberFormat('en', { style: 'currency', currency: current, currencyDisplay: 'narrowSymbol' }).formatToParts(1);
  return parts.find(p => p.type === 'currency')?.value ?? current;
}
