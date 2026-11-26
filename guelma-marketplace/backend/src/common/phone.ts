// Normalise un numéro mobile algérien au format international +213XXXXXXXXX.
// Acceptés : 0551234567, 551234567, +213551234567, 00213551234567 (espaces et tirets ignorés).
// Préfixes mobiles valides : 5, 6, 7.
export function normalizeAlgerianMobile(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  let digits = input.replace(/[\s.\-()]/g, '');
  if (digits.startsWith('+213')) digits = digits.slice(4);
  else if (digits.startsWith('00213')) digits = digits.slice(5);
  else if (digits.startsWith('213') && digits.length === 12) digits = digits.slice(3);
  else if (digits.startsWith('0')) digits = digits.slice(1);
  if (!/^[567]\d{8}$/.test(digits)) return null;
  return `+213${digits}`;
}

export function whatsappLink(phone: string, text?: string): string {
  const base = `https://wa.me/${phone.replace(/^\+/, '')}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
