import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ChatModule } from './chat/chat.module';

// 根模块负责先加载全局配置，再挂载各个业务模块。
@Module({
  imports: [
    // 将环境变量注册为全局配置，后续所有模块都可以通过 ConfigService 读取。
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    // 挂载聊天 API 模块。
    ChatModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
