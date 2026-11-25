import { Module } from '@nestjs/common';
import { AtsController } from './ats/ats.controller.js';
import { CompileController } from './compile/compile.controller.js';
import { CompileService } from './compile/compile.service.js';
import { SampleController } from './resumes/sample.controller.js';

/** Stateless: nothing is persisted on the server. */
@Module({
  controllers: [AtsController, CompileController, SampleController],
  providers: [CompileService],
})
export class AppModule {}
