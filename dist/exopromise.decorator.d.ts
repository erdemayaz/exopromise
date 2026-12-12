export interface RegisteredMethod {
    target: new (...args: any[]) => any;
    method: (...args: any[]) => Promise<any>;
}
export declare const AsyncFunctions: Record<string, RegisteredMethod>;
/**
 * Marks an async method to be executed remotely over HTTP via the `/exopromise` endpoint.
 */
export declare function Exopromise(): (target: any, propertyKey: string, descriptor: PropertyDescriptor) => PropertyDescriptor;
