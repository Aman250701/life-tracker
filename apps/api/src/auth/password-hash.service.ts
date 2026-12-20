import { timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  base64UrlToBytes,
  bytesToBase64Url,
  DEFAULT_ARGON2ID_PARAMS,
  randomBytes,
} from '@life-tracker/crypto';
import { argon2id } from 'hash-wasm';

const HASH_PREFIX = '$argon2id$v=19$';

/**
 * Hashes and verifies account *login* passwords using Argon2id (WASM) with
 * constant-time comparison. Completely independent from the client-side
 * Vault Passphrase (which never transits the server).
 */
@Injectable()
export class PasswordHashService {
  private dummyHashPromise: Promise<string> | null = null;

  async hash(
    password: string,
    params = DEFAULT_ARGON2ID_PARAMS,
  ): Promise<string> {
    const salt = randomBytes(16);
    const derived = await argon2id({
      password,
      salt,
      parallelism: params.p,
      iterations: params.t,
      memorySize: params.m,
      hashLength: params.outLen,
      outputType: 'binary',
    });
    try {
      return `${HASH_PREFIX}m=${params.m},t=${params.t},p=${params.p}$${bytesToBase64Url(salt)}$${bytesToBase64Url(derived)}`;
    } finally {
      derived.fill(0);
    }
  }

  async verify(password: string, stored: string): Promise<boolean> {
    if (!stored.startsWith(HASH_PREFIX)) {
      return false;
    }
    const parts = stored.slice(HASH_PREFIX.length).split('$');
    if (parts.length !== 3) {
      return false;
    }
    const [paramSegment, saltB64, expectedB64] = parts;
    if (!paramSegment || !saltB64 || !expectedB64) {
      return false;
    }

    const match = /^m=(\d+),t=(\d+),p=(\d+)$/.exec(paramSegment);
    if (!match) {
      return false;
    }
    const m = Number(match[1]);
    const t = Number(match[2]);
    const p = Number(match[3]);
    if (m < 8192 || m > 262144 || t < 1 || t > 10 || p < 1 || p > 4) {
      return false;
    }

    const salt = base64UrlToBytes(saltB64);
    const expected = base64UrlToBytes(expectedB64);
    const derived = await argon2id({
      password,
      salt,
      parallelism: p,
      iterations: t,
      memorySize: m,
      hashLength: expected.byteLength,
      outputType: 'binary',
    });

    try {
      if (derived.byteLength !== expected.byteLength) {
        return false;
      }
      return timingSafeEqual(derived, expected);
    } finally {
      derived.fill(0);
    }
  }

  async verifyDummy(password: string): Promise<void> {
    if (!this.dummyHashPromise) {
      this.dummyHashPromise = this.hash('__life_tracker_dummy_secret_value__');
    }
    const dummy = await this.dummyHashPromise;
    await this.verify(password, dummy);
  }
}
