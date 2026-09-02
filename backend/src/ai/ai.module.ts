import { Module } from '@nestjs/common';
import { AiController } from './ai.controller';
import { AIService } from './ai.service';
import { AiTokenManager } from './ai-token-manager';
import { DocParseService } from './doc-parse.service';
import { ImportModule } from '../import/import.module';

@Module({
  imports: [ImportModule],
  controllers: [AiController],
  providers: [AIService, AiTokenManager, DocParseService],
  exports: [AIService],
})
export class AiModule {}
