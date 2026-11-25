import { BadRequestException, Body, Controller, Post, UnprocessableEntityException } from '@nestjs/common';
import { analyze } from './ats-analyzer.js';
import { applySkillOps, SkillOp, SkillOpError } from '../latex/skill-lines.js';
import { CompileService } from '../compile/compile.service.js';
import { pinAllSectionTypes, SECTION_TYPES, SectionType, setSectionType } from '../latex/sections.js';

function str(v: unknown, name: string, max = 500_000): string {
  if (typeof v !== 'string') throw new BadRequestException(`"${name}" deve ser texto`);
  if (v.length > max) throw new BadRequestException(`"${name}" muito grande`);
  return v;
}

function parseOps(v: unknown): SkillOp[] {
  if (!Array.isArray(v)) throw new BadRequestException('"ops" deve ser uma lista');
  return v.map((raw: unknown) => {
    const o = (raw ?? {}) as Record<string, unknown>;
    switch (o.type) {
      case 'add':
      case 'remove':
        return { type: o.type, lineId: str(o.lineId, 'lineId', 200), value: str(o.value, 'value', 200) };
      case 'set':
        return {
          type: 'set',
          lineId: str(o.lineId, 'lineId', 200),
          items: (Array.isArray(o.items) ? o.items : []).map((x) => str(x, 'items', 200)),
        };
      case 'createLine':
        return {
          type: 'createLine',
          label: str(o.label, 'label', 100),
          items: (Array.isArray(o.items) ? o.items : []).map((x) => str(x, 'items', 200)),
        };
      default:
        throw new BadRequestException(`Operação desconhecida: ${String(o.type)}`);
    }
  });
}

@Controller()
export class AtsController {
  constructor(private readonly compiler: CompileService) {}

  @Post('ats/analyze')
  async analyze(@Body() body: Record<string, unknown>) {
    // detect() is cached after the first call, so this costs nothing per request
    const engine = (await this.compiler.detect())?.name ?? null;
    return analyze(str(body?.latex, 'latex'), str(body?.jobDescription ?? '', 'jobDescription', 100_000), { engine });
  }

  /** Sets a section's type by writing a `% ats: <type>` marker above its heading (null = back to auto). */
  @Post('latex/section-type')
  sectionType(@Body() body: Record<string, unknown>) {
    const type = body?.type ?? null;
    if (type !== null && (typeof type !== 'string' || !(SECTION_TYPES as readonly string[]).includes(type)))
      throw new BadRequestException(`Tipo inválido. Use: ${SECTION_TYPES.join(', ')}`);
    try {
      return { latex: setSectionType(str(body?.latex, 'latex'), str(body?.sectionId, 'sectionId', 200), type as SectionType | null) };
    } catch (e) {
      throw new UnprocessableEntityException((e as Error).message);
    }
  }

  /** Writes markers for every auto-detected section, so the guesses become explicit in the LaTeX. */
  @Post('latex/pin-sections')
  pinSections(@Body() body: Record<string, unknown>) {
    return { latex: pinAllSectionTypes(str(body?.latex, 'latex')) };
  }

  /** Applies skill-line edits and returns the new LaTeX. */
  @Post('latex/apply')
  apply(@Body() body: Record<string, unknown>) {
    try {
      return { latex: applySkillOps(str(body?.latex, 'latex'), parseOps(body?.ops)) };
    } catch (e) {
      if (e instanceof SkillOpError) throw new UnprocessableEntityException(e.message);
      throw e;
    }
  }
}
