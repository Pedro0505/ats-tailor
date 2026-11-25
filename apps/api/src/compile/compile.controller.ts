import { BadRequestException, Body, Controller, Get, Post, Res, ServiceUnavailableException, UnprocessableEntityException } from '@nestjs/common';
import type { Response } from 'express';
import { CompileError, CompileService } from './compile.service.js';
import { UnsafeLatexError } from './latex-safety.js';

@Controller('compile')
export class CompileController {
  constructor(private readonly compiler: CompileService) {}

  @Get('status')
  status() {
    return this.compiler.status();
  }

  @Post()
  async compile(@Body() body: Record<string, unknown>, @Res() res: Response) {
    if (typeof body?.latex !== 'string') throw new BadRequestException('"latex" deve ser texto');
    if (body.latex.length > 300_000) throw new BadRequestException('LaTeX muito grande para compilar');
    try {
      const pdf = await this.compiler.compile(body.latex);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'inline; filename="curriculo.pdf"');
      res.send(pdf);
    } catch (e) {
      if (e instanceof UnsafeLatexError) throw new UnprocessableEntityException(e.message);
      if (e instanceof CompileError) {
        if (!e.log) throw new ServiceUnavailableException(e.message);
        throw new UnprocessableEntityException({ message: e.message, log: e.log });
      }
      throw e;
    }
  }
}
