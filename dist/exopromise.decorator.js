"use strict";
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable prefer-rest-params */
/* eslint-disable @typescript-eslint/no-unsafe-return */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
Object.defineProperty(exports, "__esModule", { value: true });
exports.AsyncFunctions = void 0;
exports.Exopromise = Exopromise;
const exopromise_option_1 = require("./exopromise.option");
exports.AsyncFunctions = {};
/**
 * Marks an async method to be executed remotely over HTTP via the `/exopromise` endpoint.
 */
function Exopromise() {
    return function (target, propertyKey, descriptor) {
        const targetName = target.constructor?.name || '';
        const key = `${targetName}.${propertyKey}`;
        exports.AsyncFunctions[key] = {
            target: target.constructor,
            method: descriptor.value,
        };
        descriptor.value = async function () {
            const { baseUrl } = exopromise_option_1.EXOPROMISE_OPTIONS;
            const response = await fetch(`${baseUrl}/exopromise`, {
                method: 'POST',
                body: JSON.stringify({
                    key,
                    args: Array.from(arguments),
                }),
                headers: {
                    'Content-Type': 'application/json',
                },
            });
            const text = await response.text();
            if (!response.ok) {
                if (response.status === 404 &&
                    (!text || text.includes('Cannot POST /exopromise'))) {
                    throw new Error('Please import ExopromiseModule in your app module');
                }
                throw new Error(`${propertyKey}: ${response.statusText}${text ? ` - ${text}` : ''}`);
            }
            if (!text) {
                return undefined;
            }
            const contentType = response.headers.get('content-type') || '';
            if (contentType.includes('application/json')) {
                return JSON.parse(text);
            }
            return text;
        };
        return descriptor;
    };
}
