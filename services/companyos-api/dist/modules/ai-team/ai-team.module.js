"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AiTeamModule = void 0;
const common_1 = require("@nestjs/common");
const audit_module_1 = require("../audit/audit.module");
const ai_execution_service_1 = require("./ai-execution.service");
const agents_controller_1 = require("./agents.controller");
const runs_controller_1 = require("./runs.controller");
/**
 * AiTeamModule — AI workforce: agents CRUD, run history, execution engine.
 * EXPORTS AiExecutionService per cross-module contract (used by WorkflowsModule).
 */
let AiTeamModule = class AiTeamModule {
};
exports.AiTeamModule = AiTeamModule;
exports.AiTeamModule = AiTeamModule = __decorate([
    (0, common_1.Module)({
        imports: [audit_module_1.AuditModule],
        controllers: [agents_controller_1.AgentsController, runs_controller_1.RunsController],
        providers: [ai_execution_service_1.AiExecutionService],
        exports: [ai_execution_service_1.AiExecutionService],
    })
], AiTeamModule);
