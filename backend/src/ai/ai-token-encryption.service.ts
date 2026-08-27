import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

export interface EncryptedToken { ciphertext: string; algorithm: string; createdAt: Date; }

@Injectable()
export class AiTokenEncryptionService {
  private readonly logger = new Logger(AiTokenEncryptionService.name);
  private readonly masterKey: Buffer;
  private readonly algorithm = 'aes-256-gcm';
  private readonly ivLength = 12;

  constructor(private configService: ConfigService) {
    const key = configService.get<string>('AI_ENCRYPTION_KEY');
    if (!key) throw new Error('AI_ENCRYPTION_KEY environment variable not set');
    this.masterKey = key.length === 64 ? Buffer.from(key, 'hex') : crypto.createHash('sha256').update(key).digest();
    this.logger.log('Token encryption service initialized');
  }

  encrypt(apiKey: string): EncryptedToken {
    const iv = crypto.randomBytes(this.ivLength);
    const cipher = crypto.createCipheriv(this.algorithm, this.masterKey, iv);
    let encrypted = cipher.update(apiKey, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    const tag = cipher.getAuthTag();
    const combined = Buffer.concat([iv, Buffer.from(encrypted, 'base64'), tag]);
    return { ciphertext: combined.toString('base64'), algorithm: this.algorithm, createdAt: new Date() };
  }

  decrypt(encrypted: EncryptedToken): string {
    try {
      const combined = Buffer.from(encrypted.ciphertext, 'base64');
      const iv = combined.slice(0, this.ivLength);
      const ctAndTag = combined.slice(this.ivLength);
      const ct = ctAndTag.slice(0, -16);
      const tag = ctAndTag.slice(-16);
      const decipher = crypto.createDecipheriv(this.algorithm, this.masterKey, iv);
      decipher.setAuthTag(tag);
      let decrypted = decipher.update(ct);
      decrypted = Buffer.concat([decrypted, decipher.final()]);
      return decrypted.toString('utf8');
    } catch (err) {
      this.logger.error(`Decryption failed: ${err.message}`);
      throw new BadRequestException('Token decryption failed, please reconfigure');
    }
  }

  formatForStorage(apiKey: string): EncryptedToken { return this.encrypt(apiKey); }
  decryptFromDb(ciphertext: string): string { return this.decrypt({ ciphertext, algorithm: this.algorithm, createdAt: new Date() }); }
}
