import { Module, forwardRef } from '@nestjs/common';
import { LockService } from './lock.service';
import { LockController } from './lock.controller';
import { DocumentModule } from '../documents/document.module';
import { RealtimeModule } from '../realtime/realtime.module';

@Module({
  imports: [forwardRef(() => DocumentModule), RealtimeModule],
  controllers: [LockController],
  providers: [LockService],
  exports: [LockService],
})
export class LockModule {}
