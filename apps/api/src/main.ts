import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

const logger = new Logger('Bootstrap');

async function bootstrap() {
  // 步骤 1：创建 Nest 应用实例，并装配整个模块依赖树。
  const app = await NestFactory.create(AppModule);

  // 步骤 2：开启 CORS，让前端页面可以直接访问当前后端接口。
  app.enableCors({
    origin: true,
    credentials: false,
  });

  // 步骤 3：在请求进入控制器前统一完成 DTO 校验、字段裁剪和类型转换。
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // 步骤 4：开始监听端口，对外提供 HTTP 与 SSE 接口。
  await app.listen(process.env.PORT ?? 3000);
}

void bootstrap().catch((error: unknown) => {
  if (error instanceof Error) {
    logger.error('Failed to start application', error.stack);
  } else {
    logger.error('Failed to start application');
  }

  process.exit(1);
});
