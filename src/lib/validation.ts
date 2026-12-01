// Client-side validation helpers (the DB also checks these)

/** Luhn check — IMEI 15-digit */
export function luhnValid(s: string): boolean {
  const digits = s.replace(/\D/g, '');
  if (digits.length !== 15) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = digits.charCodeAt(i) - 48;
    if (i % 2 === digits.length % 2) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

export function imeiError(v?: string | null): string | null {
  const s = (v || '').trim();
  if (!s) return null;
  if (s.length !== 15) return 'IMEI must be exactly 15 digits';
  if (!luhnValid(s)) return 'IMEI failed the Luhn check — enter a real IMEI';
  return null;
}

export function patternError(dots: string[]): string | null {
  if (dots.length < 4) return 'The pattern needs at least 4 dots';
  if (dots.length > 9) return 'The pattern cannot have more than 9 dots';
  if (new Set(dots).size !== dots.length) return 'You cannot visit the same dot more than once';
  return null;
}

export function pinError(pin: string): string | null {
  if (!/^\d{4,6}$/.test(pin)) return 'PIN must be 4-6 digits';
  return null;
}

export function mobileError(v: string): string | null {
  const s = v.replace(/\D/g, '');
  if (!s) return 'Enter the mobile number';
  if (s.length < 10 || s.length > 15) return 'The mobile number is not valid';
  return null;
}

export function numError(v: number | string, max?: number): string | null {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  if (isNaN(n)) return 'Enter a number';
  if (n < 0) return 'Negative amounts are not allowed';
  if (max !== undefined && n > max) return `Can be up to ${max}`;
  return null;
}
