// One-off HTTPS certificate for this computer's address in the home network, for an iPhone that has to install the game.
// The signing key exists only inside makeCert() and is never written, so the authority the phone is asked to trust can sign nothing else.
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { isIPv4 } from 'node:net';

const DAYS = 7;
const der = (tag, ...parts) => { const body = Buffer.concat(parts.map(p => Buffer.from(p))), n = body.length; return Buffer.concat([Buffer.from(n < 128 ? [tag, n] : n < 256 ? [tag, 0x81, n] : [tag, 0x82, n >> 8, n & 255]), body]); };
const seq = (...p) => der(0x30, ...p), bits = b => der(0x03, [0], b), octets = b => der(0x04, b), yes = der(0x01, [255]);
const oid = text => { const [a, b, ...rest] = text.split('.').map(Number); return der(0x06, [a * 40 + b, ...rest.flatMap(n => { const out = [n & 127]; while (n >>= 7) out.unshift(n & 127 | 128); return out; })]); };
const name = text => seq(der(0x31, seq(oid('2.5.4.3'), der(0x0c, text)))), time = date => der(0x17, date.toISOString().replace(/^..|[-:T]|\.\d+/g, ''));
const extension = (id, critical, value) => seq(oid(id), ...critical ? [yes] : [], octets(value)), ECDSA = seq(oid('1.2.840.10045.4.3.2'));
const pem = b => `-----BEGIN CERTIFICATE-----\n${b.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`;
function certificate({ subject, issuer, publicKey, signer, from, until, extensions }) {
  const serial = randomBytes(12); serial[0] = serial[0] & 0x7f | 1;
  const body = seq(der(0xa0, der(0x02, [2])), der(0x02, serial), ECDSA, name(issuer), seq(time(from), time(until)), name(subject), publicKey.export({ type: 'spki', format: 'der' }), der(0xa3, seq(...extensions)));
  return seq(body, ECDSA, bits(sign('sha256', body, signer)));
}

/** `{ ip, until, key, cert, ca }`: key and certificate for the server (PEM), and the authority to install on the phone. */
export function makeCert(ip, now = new Date()) {
  if (!isIPv4(ip)) throw new Error(`cần địa chỉ IPv4, không phải "${ip}"`);
  const authority = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }), own = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const from = new Date(now.getTime() - 3600_000), until = new Date(now.getTime() + DAYS * 86_400_000), title = `Jerry Badminton thu nghiem ${now.toISOString().slice(0, 10)}`, address = der(0x87, ip.split('.').map(Number)), dates = { from, until, issuer: title, signer: authority.privateKey };
  const ca = certificate({ ...dates, subject: title, publicKey: authority.publicKey, extensions: [
    extension('2.5.29.19', true, seq(yes, der(0x02, [0]))), extension('2.5.29.15', true, der(0x03, [2, 0x04])),
    // Even with its key it could only vouch for this one address. Not critical: older Apple systems refuse the whole certificate otherwise.
    extension('2.5.29.30', false, seq(der(0xa0, seq(der(0x87, [...ip.split('.').map(Number), 255, 255, 255, 255])))))] });
  const cert = certificate({ ...dates, subject: ip, publicKey: own.publicKey, extensions: [
    extension('2.5.29.19', true, seq()), extension('2.5.29.15', true, der(0x03, [7, 0x80])), extension('2.5.29.37', false, seq(oid('1.3.6.1.5.5.7.3.1'))), extension('2.5.29.17', false, seq(address))] });
  return { ip, until: until.toISOString(), key: own.privateKey.export({ type: 'pkcs8', format: 'pem' }), cert: pem(cert), ca: pem(ca) };
}
