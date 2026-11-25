import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';

@Injectable()
export class PasswordService {
  /** Precomputed so failed logins for unknown emails take as long as real ones. */
  private dummyHash: Promise<string> | undefined;

  hash(password: string): Promise<string> {
    return hash(password); // argon2id with the library's recommended parameters
  }

  async verify(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash, password);
    } catch {
      return false;
    }
  }

  /** Spends the same time as a real verification, then fails. */
  async verifyAgainstDummy(password: string): Promise<false> {
    this.dummyHash ??= hash('wayora-timing-equaliser');
    await this.verify(await this.dummyHash, password);
    return false;
  }
}
