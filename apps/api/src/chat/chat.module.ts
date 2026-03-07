import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';

// ChatModule 负责把聊天路由入口和聊天编排服务组装成独立模块。
@Module({
  imports: [ConfigModule],
  controllers: [ChatController],
  providers: [ChatService],
})
export class ChatModule {}
