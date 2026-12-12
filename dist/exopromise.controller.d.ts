import { ModuleRef } from '@nestjs/core';
export interface ExopromisePayload {
    key: string;
    args?: unknown;
}
export declare class ExopromiseController {
    private readonly moduleRef;
    constructor(moduleRef: ModuleRef);
    apply(body: ExopromisePayload): Promise<any>;
}
