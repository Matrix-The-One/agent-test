import { Body, Controller, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ChatRequestDto } from './dto/chat-request.dto';
import { ChatService } from './chat.service';

@Controller('api/chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post()
  async chat(@Body() payload: ChatRequestDto, @Req() request: Request) {
    const abortController = this.createAbortController(request);

    return this.chatService.chat(payload, abortController.signal);
  }

  @Post('stream')
  async streamChat(
    @Body() payload: ChatRequestDto,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const abortController = this.createAbortController(request);

    // 控制器只处理 HTTP 层，真正的聊天编排交给 service。
    await this.chatService.streamChat(
      payload,
      response,
      abortController.signal,
    );
  }

  private createAbortController(request: Request): AbortController {
    const abortController = new AbortController();

    request.on('close', () => {
      abortController.abort();
    });

    return abortController;
  }
}
