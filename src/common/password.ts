import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const derive = promisify(scrypt);
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const key = (await derive(password, salt, 64)) as Buffer;
  return 'scrypt$' + salt + '$' + key.toString('hex');
}
export async function matches(password: string, hash: string) {
  const [algorithm, salt, key] = hash.split('$');
  const input = (await derive(password, salt || 'missing-account', 64)) as Buffer;
  return (
    algorithm === 'scrypt' &&
    !!key &&
    /^[a-f0-9]{128}$/.test(key) &&
    timingSafeEqual(input, Buffer.from(key, 'hex'))
  );
}
