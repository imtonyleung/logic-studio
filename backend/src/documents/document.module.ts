import { Module, forwardRef } from '@nestjs/common';
import { DocumentService } from './document.service';
import { DocumentController } from './document.controller';
import { LockModule } from '../lock/lock.module';
import { PermissionModule } from '../permission/permission.module';

@Module({
  imports: [forwardRef(() => LockModule), PermissionModule],
  providers: [DocumentService],
  controllers: [DocumentController],
  exports: [DocumentService],
})
export class DocumentModule {}
