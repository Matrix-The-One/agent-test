import { Body, Controller, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ChatRequestDto } from './dto/chat-request.dto';
import { ChatService } from './chat.service';

@Controller('api/chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post('stream')
  async streamChat(
    @Body() payload: ChatRequestDto,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    // 步骤 1：为当前流式请求创建独立的取消信号。
    const abortController = new AbortController();

    // 步骤 2：一旦客户端断开连接，立即中止下游 Agent / MCP 执行。
    request.on('close', () => {
      abortController.abort();
    });

    // 步骤 3：控制器只处理 HTTP 层，真正的聊天编排交给 service。
    await this.chatService.streamChat(
      payload,
      response,
      abortController.signal,
    );
  }
}
