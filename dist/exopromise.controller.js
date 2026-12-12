"use strict";
/* eslint-disable @typescript-eslint/no-unsafe-return */
/* eslint-disable @typescript-eslint/no-unsafe-argument */
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ExopromiseController = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const exopromise_decorator_1 = require("./exopromise.decorator");
let ExopromiseController = class ExopromiseController {
    constructor(moduleRef) {
        this.moduleRef = moduleRef;
    }
    apply(body) {
        if (!body || typeof body.key !== 'string') {
            throw new common_1.BadRequestException('Invalid exopromise payload: missing key');
        }
        const entry = exopromise_decorator_1.AsyncFunctions[body.key];
        if (!entry) {
            throw new common_1.NotFoundException(`Exopromise handler not found: ${body.key}`);
        }
        const instance = this.moduleRef.get(entry.target, { strict: false });
        const resolvedArgs = Array.isArray(body.args)
            ? body.args
            : body.args && typeof body.args === 'object'
                ? Object.values(body.args)
                : [];
        return entry.method.apply(instance, resolvedArgs);
    }
};
exports.ExopromiseController = ExopromiseController;
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ExopromiseController.prototype, "apply", null);
exports.ExopromiseController = ExopromiseController = __decorate([
    (0, common_1.Controller)('exopromise'),
    __metadata("design:paramtypes", [core_1.ModuleRef])
], ExopromiseController);
