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

  @Exopromise()
  async echoComplex(
    flag: boolean,
    count: number,
    meta: { tags: string[] } | null,
  ): Promise<{ flag: boolean; count: number; meta: { tags: string[] } | null; prefix: string }> {
    return { flag, count, meta, prefix: this.helper.getPrefix() };
  }

  @Exopromise()
  async failWithError(): Promise<void> {
    throw new Error('boom');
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

  it('routes execution across two independent NestJS instances', async () => {
    const previousBaseUrl = EXOPROMISE_OPTIONS.baseUrl;

    @Module({
      imports: [ExopromiseModule.register({ baseUrl: 'http://127.0.0.1:0' })],
      providers: [
        {
          provide: HelperService,
          useValue: { getPrefix: () => 'instance-b' },
        },
        SampleService,
      ],
    })
    class InstanceBModule {}

    const appB = await NestFactory.create(InstanceBModule, { logger: false });
    await appB.listen(0, '127.0.0.1');
    const urlB = await appB.getUrl();

    EXOPROMISE_OPTIONS.baseUrl = urlB;
    try {
      const result = await sampleService.compute(3, 4);
      assert.equal(result, 'instance-b:7');
    } finally {
      EXOPROMISE_OPTIONS.baseUrl = previousBaseUrl;
      await appB.close();
    }
  });

  it('handles concurrent Promise.all calls without mixing arguments or results', async () => {
    const results = await Promise.all([
      sampleService.compute(1, 2),
      sampleService.compute(10, 20),
      sampleService.compute(100, 200),
    ]);
    assert.deepEqual(results, ['exo:3', 'exo:30', 'exo:300']);
  });

  it('propagates errors thrown inside decorated methods', async () => {
    await assert.rejects(
      () => sampleService.failWithError(),
      /failWithError: Internal Server Error/,
    );
  });

  it('handles complex arguments and object/missing args payloads', async () => {
    const res1 = await sampleService.echoComplex(true, 42, { tags: ['a', 'b'] });
    assert.deepEqual(res1, {
      flag: true,
      count: 42,
      meta: { tags: ['a', 'b'] },
      prefix: 'exo',
    });

    const res2 = await sampleService.echoComplex(false, 0, null);
    assert.deepEqual(res2, {
      flag: false,
      count: 0,
      meta: null,
      prefix: 'exo',
    });

    const objArgsRes = await fetch(`${baseUrl}/exopromise`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: 'SampleService.compute',
        args: { '0': 5, '1': 6 },
      }),
    });
    assert.equal(objArgsRes.status, 201);
    assert.equal(await objArgsRes.text(), 'exo:11');

    const noArgsRes = await fetch(`${baseUrl}/exopromise`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: 'SampleService.doVoid' }),
    });
    assert.equal(noArgsRes.status, 201);
  });

  it('updates EXOPROMISE_OPTIONS when ExopromiseModule.register is called', () => {
    const previousBaseUrl = EXOPROMISE_OPTIONS.baseUrl;
    try {
      ExopromiseModule.register({ baseUrl: 'http://example.test:4000' });
      assert.equal(EXOPROMISE_OPTIONS.baseUrl, 'http://example.test:4000');
    } finally {
      EXOPROMISE_OPTIONS.baseUrl = previousBaseUrl;
    }
  });
});
