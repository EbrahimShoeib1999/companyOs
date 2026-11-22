"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkflowRunsQuery = exports.PatchWorkflowDto = exports.PauseRunDto = exports.PlanAndExecuteDto = exports.TriggerWorkflowDto = void 0;
const class_validator_1 = require("class-validator");
class TriggerWorkflowDto {
    input;
}
exports.TriggerWorkflowDto = TriggerWorkflowDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    __metadata("design:type", Object)
], TriggerWorkflowDto.prototype, "input", void 0);
/** Natural-language CEO command body for plan-and-execute. Validated server-side. */
class PlanAndExecuteDto {
    prompt;
}
exports.PlanAndExecuteDto = PlanAndExecuteDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(12, 4000, { message: 'Prompt must be between 12 and 4000 characters' }),
    __metadata("design:type", String)
], PlanAndExecuteDto.prototype, "prompt", void 0);
class PauseRunDto {
    reason;
}
exports.PauseRunDto = PauseRunDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], PauseRunDto.prototype, "reason", void 0);
class PatchWorkflowDto {
    enabled;
    description;
}
exports.PatchWorkflowDto = PatchWorkflowDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    __metadata("design:type", Boolean)
], PatchWorkflowDto.prototype, "enabled", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(2000),
    __metadata("design:type", String)
], PatchWorkflowDto.prototype, "description", void 0);
class WorkflowRunsQuery {
    workflowKey;
    status;
    page;
    pageSize;
}
exports.WorkflowRunsQuery = WorkflowRunsQuery;
