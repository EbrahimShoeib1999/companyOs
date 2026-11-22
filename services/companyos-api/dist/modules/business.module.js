"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BusinessModule = void 0;
const common_1 = require("@nestjs/common");
const crm_module_1 = require("./crm/crm.module");
const dashboard_module_1 = require("./dashboard/dashboard.module");
const finance_module_1 = require("./finance/finance.module");
const ai_team_module_1 = require("./ai-team/ai-team.module");
const approvals_module_1 = require("./approvals/approvals.module");
const workflows_module_1 = require("./workflows/workflows.module");
const marketing_module_1 = require("./marketing/marketing.module");
const support_module_1 = require("./support/support.module");
const knowledge_module_1 = require("./knowledge/knowledge.module");
const ceo_module_1 = require("./team/ceo.module");
/** All business modules. Each module folder is owned end-to-end by its team. */
let BusinessModule = class BusinessModule {
};
exports.BusinessModule = BusinessModule;
exports.BusinessModule = BusinessModule = __decorate([
    (0, common_1.Module)({
        imports: [
            crm_module_1.CrmModule,
            dashboard_module_1.DashboardModule,
            finance_module_1.FinanceModule,
            ai_team_module_1.AiTeamModule,
            approvals_module_1.ApprovalsModule,
            workflows_module_1.WorkflowsModule,
            marketing_module_1.MarketingModule,
            support_module_1.SupportModule,
            knowledge_module_1.KnowledgeModule,
            ceo_module_1.CeoModule,
        ],
    })
], BusinessModule);
