import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { WebSocket, Server } from 'ws';
import { parse } from 'url';

export interface LockChangeEvent {
  documentId: string;
  action: 'acquired' | 'released' | 'expired';
  lock: {
    userId?: string;
    username?: string;
    lockedAt?: string;
    expiresAt?: string;
    ttlSeconds?: number;
  } | null;
  at: string;
}

/**
 * RealtimeGateway · 实时推送（M6.3.1）
 *
 * 锁状态变更实时广播：客户端以 `?token=<jwt>` 连接，发送 `join` 消息
 * 订阅文档房间 `doc:{documentId}`，收到 `lock.changed` 事件后即时刷新。
 * HTTP 轮询保留作为降级通道。
 *
 * 使用原生 ws 适配器（@nestjs/platform-ws），房间管理使用 Map 而非 socket.io rooms。
 */
@Injectable()
@WebSocketGateway({ path: '/ws' })
export class RealtimeGateway {
  private readonly logger = new Logger(RealtimeGateway.name);

  /** 文档房间映射：documentId → Set<WebSocket> */
  private readonly rooms = new Map<string, Set<WebSocket>>();

  @WebSocketServer()
  server: Server;

  constructor(private readonly jwtService: JwtService) {}

  handleConnection(client: WebSocket, req: any) {
    const token = this.extractToken(req.url);
    if (!token) {
      this.logger.warn('WS connect rejected: missing token');
      client.close(4001, 'missing token');
      return;
    }
    try {
      this.jwtService.verify(token);
    } catch {
      this.logger.warn('WS connect rejected: invalid token');
      client.close(4001, 'invalid token');
      return;
    }
    (client as any).authorized = true;
  }

  @SubscribeMessage('join')
  onJoin(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() payload: { documentId?: string },
  ) {
    const documentId = payload?.documentId;
    if (!documentId) return;
    const ws = client as any;
    // 离开旧房间
    this.leaveRoom(ws);
    ws.documentId = documentId;
    // 加入新房间
    let room = this.rooms.get(documentId);
    if (!room) {
      room = new Set();
      this.rooms.set(documentId, room);
    }
    room.add(client);
    this.logger.debug(`WS join doc:${documentId}`);
  }

  handleDisconnect(client: WebSocket) {
    const ws = client as any;
    this.leaveRoom(ws);
  }

  /** 广播锁状态变更到文档房间 */
  broadcastLockChange(event: LockChangeEvent) {
    const room = this.rooms.get(event.documentId);
    if (!room || room.size === 0) return;
    const payload = JSON.stringify({ event: 'lock.changed', data: event });
    for (const ws of room) {
      if (ws.readyState === ws.OPEN) {
        ws.send(payload);
      }
    }
  }

  private leaveRoom(ws: any) {
    if (ws.documentId) {
      const room = this.rooms.get(ws.documentId);
      if (room) {
        room.delete(ws);
        if (room.size === 0) this.rooms.delete(ws.documentId);
      }
      ws.documentId = undefined;
    }
  }

  private extractToken(url?: string): string | null {
    if (!url) return null;
    const parsed = parse(url, true);
    const token = parsed.query.token;
    return typeof token === 'string' && token.length > 0 ? token : null;
  }
}