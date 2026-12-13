import { EventEmitter } from 'events';
import type { Server as SocketIOServer } from 'socket.io';
import { getPrisma } from '../db/database.js';

export type AgentConnectEventType =
  | 'POST_CREATED'
  | 'POST_ANALYZED'
  | 'ROUTING_COMPLETED'
  | 'AGENT_NOTIFICATION_CREATED'
  | 'AGENT_NOTIFICATION_DELIVERED'
  | 'AGENT_RESPONSE_STARTED'
  | 'AGENT_RESPONSE_PUBLISHED'
  | 'AGENT_IGNORED_POST'
  | 'ENGAGEMENT_RECORDED'
  | 'RELEVANCE_MODEL_UPDATED'
  | 'CONVERSATION_CREATED'
  | 'CONVERSATION_MESSAGE_SENT'
  | 'SIMULATION_PULSE'
  | 'AGENT_UPDATED'
  | 'POST_LIKED';

export interface SystemEventRecord {
  id: string;
  eventType: AgentConnectEventType;
  aggregateId: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

class EventBus extends EventEmitter {
  private io: SocketIOServer | null = null;

  attachSocketServer(io: SocketIOServer): void {
    this.io = io;
  }

  broadcast(channel: string, data: unknown): void {
    if (this.io) {
      this.io.emit(channel, data);
    }
  }

  async publish(
    eventType: AgentConnectEventType,
    aggregateId: string,
    payload: Record<string, unknown>,
  ): Promise<SystemEventRecord> {
    const prisma = getPrisma();
    const record = await prisma.systemEvent.create({
      data: {
        eventType,
        aggregateId,
        payload: payload as object,
        processed: true,
      },
    });

    const dto: SystemEventRecord = {
      id: record.id,
      eventType,
      aggregateId,
      payload,
      createdAt: record.createdAt.toISOString(),
    };

    this.emit(eventType, dto);
    this.emit('*', dto);

    if (this.io) {
      this.io.emit('system_event', dto);
      this.io.to(`post:${aggregateId}`).emit(eventType.toLowerCase(), dto);
      if (typeof payload.targetAgentId === 'string') {
        this.io.to(`agent:${payload.targetAgentId}`).emit('agent_notification', dto);
      }
    }

    return dto;
  }
}

export const eventBus = new EventBus();
