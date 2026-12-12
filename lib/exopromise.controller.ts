/* eslint-disable @typescript-eslint/no-unsafe-return */
/* eslint-disable @typescript-eslint/no-unsafe-argument */

import {
  BadRequestException,
  Body,
  Controller,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { AsyncFunctions } from './exopromise.decorator';

export interface ExopromisePayload {
  key: string;
  args?: unknown;
}

@Controller('exopromise')
export class ExopromiseController {
  constructor(private readonly moduleRef: ModuleRef) {}

  @Post()
  apply(@Body() body: ExopromisePayload): Promise<any> {
    if (!body || typeof body.key !== 'string') {
      throw new BadRequestException('Invalid exopromise payload: missing key');
    }

    const entry = AsyncFunctions[body.key];
    if (!entry) {
      throw new NotFoundException(`Exopromise handler not found: ${body.key}`);
    }

    const instance = this.moduleRef.get(entry.target, { strict: false });
    const resolvedArgs = Array.isArray(body.args)
      ? body.args
      : body.args && typeof body.args === 'object'
        ? Object.values(body.args)
        : [];

    return entry.method.apply(instance, resolvedArgs);
  }
}
