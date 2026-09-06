import { Module, forwardRef } from '@nestjs/common';
import { TemplateController } from './template.controller';
import { TemplateService } from './template.service';
import { DocumentModule } from '../documents/document.module';

@Module({
  imports: [forwardRef(() => DocumentModule)],
  controllers: [TemplateController],
  providers: [TemplateService],
  exports: [TemplateService],
})
export class TemplateModule {}
