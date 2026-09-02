import {
  Controller,
  Get,
  Post,
  Delete,
  Patch,
  Param,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { LockService } from './lock.service';
import { DocumentService } from '../documents/document.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

@UseGuards(JwtAuthGuard)
@Controller('documents/:id/lock')
export class LockController {
  constructor(
    private readonly lockService: LockService,
    private readonly documentService: DocumentService,
    private readonly realtime: RealtimeGateway,
  ) {}

  /** GET /api/documents/:id/lock — 查询锁状态 */
  @Get()
  async getStatus(@Param('id') id: string, @Request() req) {
    // 检查文档是否存在
    const doc = await this.documentService.findById(id);
    if (!doc) {
      throw new BadRequestException('Document not found');
    }
    const lock = await this.lockService.getStatus(id);
    return {
      locked: !!lock,
      ...(lock ? {
        userId: lock.userId,
        username: lock.username,
        lockedAt: lock.lockedAt.toISOString(),
        expiresAt: lock.expiresAt.toISOString(),
        ttlSeconds: lock.ttl,
      } : {}),
    };
  }

  /** POST /api/documents/:id/lock — 尝试获取锁 */
  @Post()
  @HttpCode(HttpStatus.OK)
  async acquire(@Param('id') id: string, @Request() req) {
    const result = await this.lockService.tryAcquire(id, req.user.userId, req.user.username);

    if (result.success && result.lock) {
      this.realtime.broadcastLockChange({
        documentId: id,
        action: 'acquired',
        lock: {
          userId: result.lock.userId,
          username: result.lock.username,
          lockedAt: result.lock.lockedAt.toISOString(),
          expiresAt: result.lock.expiresAt.toISOString(),
          ttlSeconds: result.lock.ttl,
        },
        at: new Date().toISOString(),
      });
      return {
        acquired: true,
        lock: {
          userId: result.lock.userId,
          username: result.lock.username,
          lockedAt: result.lock.lockedAt.toISOString(),
          expiresAt: result.lock.expiresAt.toISOString(),
          ttlSeconds: result.lock.ttl,
        },
      };
    }

    if (result.conflict) {
      throw new ForbiddenException({
        message: 'Document is being edited by another user',
        lockedBy: result.conflict.userId,
        lockedByUsername: result.conflict.username,
        expiresAt: result.conflict.expiresAt.toISOString(),
        ttlSeconds: result.conflict.ttl,
      });
    }

    throw new BadRequestException('Unexpected state');
  }

  /** DELETE /api/documents/:id/lock — 释放锁 */
  @Delete()
  @HttpCode(HttpStatus.OK)
  async release(@Param('id') id: string, @Request() req) {
    try {
      await this.lockService.release(id, req.user.userId);
      this.realtime.broadcastLockChange({
        documentId: id,
        action: 'released',
        lock: null,
        at: new Date().toISOString(),
      });
      return { released: true };
    } catch (err) {
      if (err.message === 'UNAUTHORIZED_LOCK_RELEASE') {
        throw new ForbiddenException('You do not own this lock');
      }
      throw err;
    }
  }

  /** PATCH /api/documents/:id/lock — 心跳续期 */
  @Patch()
  @HttpCode(HttpStatus.OK)
  async heartbeat(@Param('id') id: string, @Request() req) {
    try {
      const lock = await this.lockService.extend(id, req.user.userId);
      if (!lock) {
        throw new ForbiddenException('Lock not found');
      }
      return {
        extended: true,
        ttlSeconds: lock.ttl,
        expiresAt: lock.expiresAt.toISOString(),
      };
    } catch (err) {
      if (err.message === 'UNAUTHORIZED_LOCK_EXTEND') {
        throw new ForbiddenException('You do not own this lock');
      }
      throw err;
    }
  }

  /** POST /api/documents/:id/lock/force-clear — 强制清除锁（管理员操作） */
  @Post(':id/force-clear')
  @HttpCode(HttpStatus.OK)
  async forceClear(@Param('id') id: string, @Request() req) {
    // 仅 superadmin 可调用
    if (req.user.role !== 'superadmin') {
      throw new ForbiddenException('Only superadmin can force clear lock');
    }
    await this.lockService.forceClear(id);
    this.realtime.broadcastLockChange({
      documentId: id,
      action: 'released',
      lock: null,
      at: new Date().toISOString(),
    });
    return { cleared: true };
  }
}
