import { Module } from '@nestjs/common';
import { DocumentSearchService } from './document-search.service';

@Module({
  providers: [DocumentSearchService],
  exports: [DocumentSearchService],
})
export class SearchModule {}
