import { createHmac } from 'node:crypto';

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const totpFieldNames = ['totpEnabled', 'totpSecret', 'totpAlgorithm', 'totpDigits', 'totpPeriod'];
export function decodeSecret(input: string): Buffer {
  const secret = input.replace(/\s/g, '').toUpperCase().replace(/=+$/, '');
  if (!/^[A-Z2-7]{16,208}$/.test(secret) || ![0,2,4,5,7].includes(secret.length % 8))
    throw new Error('Bitte einen gültigen Base32-Einrichtungsschlüssel eingeben.');
  let bits = 0, value = 0;
  const bytes: number[] = [];
  for (const char of secret) {
    value = (value << 5) | alphabet.indexOf(char); bits += 5;
    if (bits >= 8) { bits -= 8; bytes.push((value >>> bits) & 255); value &= (1 << bits) - 1; }
  }
  if (value !== 0 || bytes.length > 128) throw new Error('Der Einrichtungsschlüssel ist unvollständig.');
  return Buffer.from(bytes);
}

/** URI imports stay on this server; never fetch the supplied URI. */
export function normalizeTotp(fields: Record<string,string>): {totpEnabled:'false'} | {totpEnabled:'true';totpSecret:string;totpAlgorithm:string;totpDigits:string;totpPeriod:string} {
  if (!fields.totpEnabled || fields.totpEnabled === 'false') return { totpEnabled: 'false' };
  if (fields.totpEnabled !== 'true') throw new Error('Ungültige 2FA-Einstellung.');
  let secret = (fields.totpSecret || '').trim();
  let algorithm = fields.totpAlgorithm || 'SHA1', digits = fields.totpDigits || '6', period = fields.totpPeriod || '30';
  if (/^otpauth:/i.test(secret)) {
    let uri: URL;
    try { uri = new URL(secret); } catch { throw new Error('Ungültiger Authenticator-Link.'); }
    if (uri.protocol !== 'otpauth:' || uri.hostname !== 'totp' || uri.username || uri.password || uri.port || uri.hash)
      throw new Error('Unterstützt werden zeitbasierte TOTP-Codes; HOTP und andere Verfahren benötigen eine eigene Bestätigung.');
    for (const key of ['secret','algorithm','digits','period']) if (uri.searchParams.getAll(key).length > 1) throw new Error('Der Authenticator-Link enthält doppelte Parameter.');
    secret = uri.searchParams.get('secret') || '';
    algorithm = uri.searchParams.get('algorithm') || 'SHA1'; digits = uri.searchParams.get('digits') || '6'; period = uri.searchParams.get('period') || '30';
  }
  secret = secret.replace(/\s/g, '').toUpperCase().replace(/=+$/, '');
  decodeSecret(secret);
  algorithm = algorithm.toUpperCase();
  if (!['SHA1','SHA256','SHA512'].includes(algorithm)) throw new Error('Unterstützte Verfahren: SHA1, SHA256 und SHA512.');
  if (!['6','8'].includes(digits)) throw new Error('TOTP-Codes müssen 6 oder 8 Stellen haben.');
  if (!/^\d+$/.test(period) || Number(period) < 15 || Number(period) > 120) throw new Error('Das Code-Intervall muss zwischen 15 und 120 Sekunden liegen.');
  return { totpEnabled:'true', totpSecret:secret, totpAlgorithm:algorithm, totpDigits:digits, totpPeriod:String(Number(period)) };
}

export function generateTotp(fields: Record<string,string>, now = Date.now()) {
  const settings = normalizeTotp(fields);
  if (settings.totpEnabled !== 'true') throw new Error('Für diesen Zugang ist kein Authenticator eingerichtet.');
  if (!Number.isSafeInteger(now) || now < 0) throw new Error('Ungültige Serverzeit.');
  const period = Number(settings.totpPeriod), digits = Number(settings.totpDigits);
  const step = Math.floor(now / (period * 1000)), counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac(settings.totpAlgorithm.toLowerCase(), decodeSecret(settings.totpSecret)).update(counter).digest();
  const offset = digest.readUInt8(digest.length - 1) & 15;
  const code = String((digest.readUInt32BE(offset) & 0x7fffffff) % (10 ** digits)).padStart(digits,'0');
  return { code, period, serverTime:now, expiresAt:(step + 1) * period * 1000 };
}
