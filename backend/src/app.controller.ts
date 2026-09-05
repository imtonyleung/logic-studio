import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  /** 健康检查（受全局前缀影响，实际路径 /api/health） */
  @Get('health')
  health(): { status: string } {
    return { status: 'ok' };
  }
}
