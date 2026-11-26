import { randomBytes } from 'node:crypto';
import {
  decrypt,
  encrypt,
  generateTotpSecret,
  hashPassword,
  totp,
  verifyPassword,
  verifyTotp,
} from '../src/common/crypto';
import { normalizeAlgerianMobile, whatsappLink } from '../src/common/phone';

describe('Numéros algériens', () => {
  it.each([
    ['0551234567', '+213551234567'],
    ['0661 23 45 67', '+213661234567'],
    ['+213771234567', '+213771234567'],
    ['00213551234567', '+213551234567'],
    ['551234567', '+213551234567'],
    ['055-123-4567', '+213551234567'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeAlgerianMobile(input)).toBe(expected);
  });

  it.each(['0351234567', '012345', '+33612345678', 'abc', '', '05512345678'])('refuse %s', (input) => {
    expect(normalizeAlgerianMobile(input)).toBeNull();
  });

  it('construit un lien WhatsApp avec message prérempli', () => {
    expect(whatsappLink('+213551234567', 'Bonjour')).toBe('https://wa.me/213551234567?text=Bonjour');
  });
});

describe('Cryptographie', () => {
  it('vérifie un mot de passe haché', () => {
    const hash = hashPassword('motdepasse-tres-long');
    expect(verifyPassword('motdepasse-tres-long', hash)).toBe(true);
    expect(verifyPassword('mauvais', hash)).toBe(false);
  });

  it('accepte le code TOTP courant et refuse un code ancien', () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    expect(verifyTotp(secret, totp(secret, now), now)).toBe(true);
    expect(verifyTotp(secret, totp(secret, now - 5 * 60_000), now)).toBe(false);
    expect(verifyTotp(secret, '12ab56', now)).toBe(false);
  });

  it('respecte le vecteur de test RFC 6238', () => {
    // Secret ASCII "12345678901234567890" en base32, t = 59 s → 287082 (6 chiffres).
    expect(totp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 59_000)).toBe('287082');
  });

  it('chiffre et déchiffre, et détecte une modification', () => {
    const key = randomBytes(32);
    const data = Buffer.from('carte identité');
    const enc = encrypt(key, data);
    expect(enc.includes(data)).toBe(false);
    expect(decrypt(key, enc).toString()).toBe('carte identité');
    enc[enc.length - 1] ^= 1;
    expect(() => decrypt(key, enc)).toThrow();
  });
});
