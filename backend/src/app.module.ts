import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UserModule } from './user/user.module';
import { DocumentModule } from './documents/document.module';
import { ConfigModule } from '@nestjs/config';
import { LockModule } from './lock/lock.module';
import { AiModule } from './ai/ai.module';
import { TemplateModule } from './templates/template.module';
import { FileUploadModule } from './upload/file-upload.module';
import { SearchModule } from './search/document-search.module';
import { PermissionModule } from './permission/permission.module';
import { ConflictModule } from './conflict/conflict.module';
import { ShareModule } from './share/share.module';
import { ExportModule } from './export/export.module';
import { RealtimeModule } from './realtime/realtime.module';
import { ImportModule } from './import/import.module';
import { HealthCheckService } from './health-check.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    AuthModule,
    UserModule,
    DocumentModule,
    LockModule,
    AiModule,
    TemplateModule,
    FileUploadModule,
    SearchModule,
    PermissionModule,
    ConflictModule,
    ShareModule,
    ExportModule,
    RealtimeModule,
    ImportModule,
  ],
  controllers: [AppController],
  providers: [AppService, HealthCheckService],
})
export class AppModule {}
