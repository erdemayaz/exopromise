import 'reflect-metadata';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { INestApplication, Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Exopromise, ExopromiseModule } from '../lib';
import { AsyncFunctions } from '../lib/exopromise.decorator';
import { EXOPROMISE_OPTIONS } from '../lib/exopromise.option';

@Injectable()
class HelperService {
  getPrefix(): string {
    return 'exo';
  }
}

@Injectable()
class SampleService {
  public lastVoidArg: string | undefined;

  constructor(private readonly helper: HelperService) {}

  @Exopromise()
  async compute(a: number, b: number): Promise<string> {
    return `${this.helper.getPrefix()}:${a + b}`;
  }

  @Exopromise()
  async computeObject(a: number, b: number): Promise<{ sum: number; prefix: string }> {
    return { sum: a + b, prefix: this.helper.getPrefix() };
  }

  @Exopromise()
  async doVoid(value: string): Promise<void> {
    this.lastVoidArg = value;
  }
}

@Module({
  imports: [ExopromiseModule.register({ baseUrl: 'http://127.0.0.1:0' })],
  providers: [HelperService, SampleService],
})
class TestAppModule {}

describe('Exopromise', () => {
  let app: INestApplication;
  let baseUrl: string;
  let sampleService: SampleService;

  before(async () => {
    app = await NestFactory.create(TestAppModule, { logger: false });
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
    EXOPROMISE_OPTIONS.baseUrl = baseUrl;
    sampleService = app.get(SampleService);
  });

  after(async () => {
    await app?.close();
  });

  it('registers methods with deterministic keys', () => {
    const computeEntry = AsyncFunctions['SampleService.compute'];
    assert.ok(computeEntry, 'SampleService.compute should be registered');
    assert.equal(computeEntry.target, SampleService);
    assert.equal(typeof computeEntry.method, 'function');

    const voidEntry = AsyncFunctions['SampleService.doVoid'];
    assert.ok(voidEntry, 'SampleService.doVoid should be registered');
    assert.equal(voidEntry.target, SampleService);
  });

  it('preserves NestJS DI `this` context and arguments over HTTP', async () => {
    const result = await sampleService.compute(2, 3);
    assert.equal(result, 'exo:5');

    const objResult = await sampleService.computeObject(4, 6);
    assert.deepEqual(objResult, { sum: 10, prefix: 'exo' });
  });

  it('handles void responses without JSON parse errors', async () => {
    const result = await sampleService.doVoid('hello-void');
    assert.equal(result, undefined);
    assert.equal(sampleService.lastVoidArg, 'hello-void');
  });

  it('returns 404 for unknown exopromise keys', async () => {
    const res = await fetch(`${baseUrl}/exopromise`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: 'UnknownService.missing', args: [] }),
    });
    assert.equal(res.status, 404);
  });

  it('returns 400 when payload key is missing', async () => {
    const res = await fetch(`${baseUrl}/exopromise`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ args: [] }),
    });
    assert.equal(res.status, 400);
  });

  it('throws helpful error when ExopromiseModule is not mounted', async () => {
    const plainServer = http.createServer((_req, res) => {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ message: 'Cannot POST /exopromise', statusCode: 404 }));
    });
    await new Promise<void>((resolve) => plainServer.listen(0, '127.0.0.1', resolve));
    const address = plainServer.address();
    assert.ok(address && typeof address === 'object');

    const previousBaseUrl = EXOPROMISE_OPTIONS.baseUrl;
    EXOPROMISE_OPTIONS.baseUrl = `http://127.0.0.1:${address.port}`;
    try {
      await assert.rejects(
        () => sampleService.compute(1, 1),
        /Please import ExopromiseModule in your app module/,
      );
    } finally {
      EXOPROMISE_OPTIONS.baseUrl = previousBaseUrl;
      await new Promise<void>((resolve) => plainServer.close(() => resolve()));
    }
  });
});
