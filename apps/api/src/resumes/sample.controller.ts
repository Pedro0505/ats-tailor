import { Controller, Get } from '@nestjs/common';
import { SAMPLE_RESUME } from './sample-resume.js';

/**
 * The API is stateless: résumés are stored in each visitor's browser. This only serves the
 * starter résumé a browser receives on its first visit.
 */
@Controller('sample')
export class SampleController {
  @Get()
  sample() {
    return { name: 'Currículo base', latex: SAMPLE_RESUME };
  }
}
