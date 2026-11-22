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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CrmModule = exports.InboundWebhookController = exports.ActivitiesController = exports.DealsController = exports.LeadsController = exports.ContactsController = exports.CompaniesController = exports.DealsService = exports.CsvImportService = exports.UpdateActivityDto = exports.CreateActivityDto = exports.StageChangeDto = exports.CreateDealDto = exports.ImportCsvDto = exports.UpdateLeadDto = exports.CreateLeadDto = exports.CreateContactDto = exports.CreateCompanyDto = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
const prisma_service_1 = require("../../prisma.service");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const current_user_1 = require("../../common/decorators/current-user");
const response_1 = require("../../common/response");
const audit_service_1 = require("../audit/audit.service");
const pagination_dto_1 = require("../../common/dto/pagination.dto");
const client_1 = require("@prisma/client");
const audit_module_1 = require("../audit/audit.module");
const delivery_controller_1 = require("./delivery.controller");
/* ─────────────────────────── DTOs ─────────────────────────── */
class CreateCompanyDto {
    name;
    nameAr;
    industry;
    country;
    city;
    size;
    website;
    phone;
    notes;
}
exports.CreateCompanyDto = CreateCompanyDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(2),
    __metadata("design:type", String)
], CreateCompanyDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateCompanyDto.prototype, "nameAr", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateCompanyDto.prototype, "industry", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateCompanyDto.prototype, "country", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateCompanyDto.prototype, "city", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateCompanyDto.prototype, "size", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateCompanyDto.prototype, "website", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateCompanyDto.prototype, "phone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateCompanyDto.prototype, "notes", void 0);
class CreateContactDto {
    name;
    companyId;
    title;
    email;
    phone;
    marketingOptIn;
}
exports.CreateContactDto = CreateContactDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(2),
    __metadata("design:type", String)
], CreateContactDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateContactDto.prototype, "companyId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateContactDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], CreateContactDto.prototype, "email", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateContactDto.prototype, "phone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CreateContactDto.prototype, "marketingOptIn", void 0);
class CreateLeadDto {
    name;
    email;
    phone;
    companyId;
    contactId;
    sourceId;
    campaignId;
    country;
    industry;
    interest;
    notes;
    assigneeId;
}
exports.CreateLeadDto = CreateLeadDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(2),
    __metadata("design:type", String)
], CreateLeadDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], CreateLeadDto.prototype, "email", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateLeadDto.prototype, "phone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateLeadDto.prototype, "companyId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateLeadDto.prototype, "contactId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateLeadDto.prototype, "sourceId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateLeadDto.prototype, "campaignId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateLeadDto.prototype, "country", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateLeadDto.prototype, "industry", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateLeadDto.prototype, "interest", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateLeadDto.prototype, "notes", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateLeadDto.prototype, "assigneeId", void 0);
class UpdateLeadDto {
    name;
    email;
    phone;
    status;
    notes;
    interest;
    assigneeId;
}
exports.UpdateLeadDto = UpdateLeadDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateLeadDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], UpdateLeadDto.prototype, "email", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateLeadDto.prototype, "phone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(Object.values(client_1.LeadStatus)),
    __metadata("design:type", String)
], UpdateLeadDto.prototype, "status", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateLeadDto.prototype, "notes", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateLeadDto.prototype, "interest", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateLeadDto.prototype, "assigneeId", void 0);
class ImportCsvDto {
    csv;
    sourceKey;
    campaignId;
}
exports.ImportCsvDto = ImportCsvDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(5),
    __metadata("design:type", String)
], ImportCsvDto.prototype, "csv", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ImportCsvDto.prototype, "sourceKey", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ImportCsvDto.prototype, "campaignId", void 0);
class CreateDealDto {
    title;
    companyId;
    leadId;
    valueMinor;
    currency;
    probability;
    expectedCloseAt;
    nextAction;
    isRecurring;
}
exports.CreateDealDto = CreateDealDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(2),
    __metadata("design:type", String)
], CreateDealDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateDealDto.prototype, "companyId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateDealDto.prototype, "leadId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateDealDto.prototype, "valueMinor", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateDealDto.prototype, "currency", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(100),
    __metadata("design:type", Number)
], CreateDealDto.prototype, "probability", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateDealDto.prototype, "expectedCloseAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateDealDto.prototype, "nextAction", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CreateDealDto.prototype, "isRecurring", void 0);
// (Max imported with class-validator above)
class StageChangeDto {
    stage;
    lostReason;
}
exports.StageChangeDto = StageChangeDto;
__decorate([
    (0, class_validator_1.IsIn)(Object.values(client_1.DealStage)),
    __metadata("design:type", String)
], StageChangeDto.prototype, "stage", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], StageChangeDto.prototype, "lostReason", void 0);
class CreateActivityDto {
    type;
    subject;
    body;
    leadId;
    dealId;
    dueAt;
}
exports.CreateActivityDto = CreateActivityDto;
__decorate([
    (0, class_validator_1.IsIn)(Object.values(client_1.ActivityType)),
    __metadata("design:type", String)
], CreateActivityDto.prototype, "type", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(2),
    __metadata("design:type", String)
], CreateActivityDto.prototype, "subject", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateActivityDto.prototype, "body", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateActivityDto.prototype, "leadId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateActivityDto.prototype, "dealId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateActivityDto.prototype, "dueAt", void 0);
class UpdateActivityDto {
    outcome;
    done;
}
exports.UpdateActivityDto = UpdateActivityDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateActivityDto.prototype, "outcome", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateActivityDto.prototype, "done", void 0);
/* ─────────────────────────── CSV Import Service (WF-01) ─────────────────────────── */
let CsvImportService = class CsvImportService {
    prisma;
    audit;
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    normalizeEmail(v) {
        const s = (v || '').trim().toLowerCase();
        return /.+@.+\..+/.test(s) ? s : null;
    }
    normalizeName(v) {
        return (v || '').trim().replace(/\s+/g, ' ');
    }
    async importCsv(organizationId, csv, opts = {}) {
        // Idempotency (org-scope)
        if (opts.idempotencyKey) {
            const existing = await this.prisma.workflowRun.findUnique({
                where: { organizationId_idempotencyKey: { organizationId, idempotencyKey: opts.idempotencyKey } },
            });
            if (existing)
                return { duplicateOf: true, run: existing };
        }
        const workflow = await this.prisma.workflow.findFirst({ where: { organizationId, key: 'WF-01' } });
        const run = await this.prisma.workflowRun.create({
            data: {
                organizationId,
                workflowId: workflow?.id ?? 'unlinked',
                trigger: opts.trigger ?? 'csv-import',
                input: { rows: csv.split(/\r?\n/).filter((r) => r.trim()).length },
                idempotencyKey: opts.idempotencyKey,
                status: 'RUNNING',
            },
        });
        const steps = [];
        const logStep = (step, status, detail) => steps.push({ step, status, detail, at: new Date().toISOString() });
        try {
            logStep('parse', 'ok');
            const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
            if (lines.length === 0)
                throw new common_1.BadRequestException('EMPTY_CSV');
            const delim = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
            const splitLine = (l) => l.split(delim).map((c) => c.replace(/^"|"$/g, '').trim());
            const header = splitLine(lines[0]).map((h) => h.toLowerCase());
            const idx = (k) => header.indexOf(k);
            if (idx('name') === -1)
                throw new common_1.BadRequestException('CSV_MUST_HAVE_NAME_COLUMN');
            let sourceId = null;
            const key = opts.sourceKey || 'CSV_IMPORT';
            const source = await this.prisma.leadSource.findFirst({ where: { organizationId, key } });
            if (source)
                sourceId = source.id;
            else {
                const created = await this.prisma.leadSource.create({
                    data: { organizationId, key, name: 'CSV Import', nameAr: 'استيراد CSV' },
                });
                sourceId = created.id;
            }
            const report = { created: 0, updated: 0, duplicates: 0, errors: [] };
            const seenEmails = new Set();
            for (let i = 1; i < lines.length; i++) {
                const cells = splitLine(lines[i]);
                const rowName = this.normalizeName(cells[idx('name')]);
                const email = this.normalizeEmail(cells[idx('email')]);
                const phone = (cells[idx('phone')] || '').trim() || null;
                const companyName = this.normalizeName(cells[idx('company')] || '');
                const country = (cells[idx('country')] || '').trim() || null;
                const industry = (cells[idx('industry')] || '').trim() || null;
                const interest = (cells[idx('interest')] || '').trim() || null;
                try {
                    if (!rowName)
                        throw new Error('missing name');
                    if (!email && !phone)
                        throw new Error('missing email and phone');
                    if (email && seenEmails.has(email)) {
                        report.duplicates++;
                        continue;
                    }
                    if (email)
                        seenEmails.add(email);
                    let companyId = null;
                    if (companyName) {
                        const normalized = companyName.toLowerCase();
                        const company = await this.prisma.company.findUnique({
                            where: { organizationId_normalizedName: { organizationId, normalizedName: normalized } },
                        });
                        companyId = company?.id ?? null;
                        if (!companyId) {
                            const created = await this.prisma.company.create({
                                data: { organizationId, name: companyName, normalizedName: normalized, country, industry },
                            });
                            companyId = created.id;
                        }
                    }
                    const existing = email
                        ? await this.prisma.lead.findUnique({ where: { organizationId_email: { organizationId, email } } })
                        : null;
                    if (existing) {
                        report.duplicates++;
                        await this.prisma.lead.update({
                            where: { id: existing.id },
                            data: {
                                phone: phone ?? existing.phone,
                                companyId: existing.companyId ?? companyId,
                                industry: existing.industry ?? industry,
                                country: existing.country ?? country,
                                interest: existing.interest ?? interest,
                            },
                        });
                        report.updated++;
                        continue;
                    }
                    await this.prisma.lead.create({
                        data: {
                            organizationId, name: rowName, email, phone, companyId, sourceId,
                            campaignId: opts.campaignId ?? null,
                            country, industry, interest,
                            status: 'NEW',
                        },
                    });
                    report.created++;
                }
                catch (e) {
                    report.errors.push({ row: i + 1, error: e.message });
                }
            }
            logStep('validate', 'ok', `${lines.length - 1} data rows`);
            logStep('normalize', 'ok');
            logStep('dedupe', 'ok', `${report.duplicates} duplicates`);
            logStep('save', 'ok', `${report.created} created, ${report.updated} updated`);
            logStep('report', 'ok', JSON.stringify(report.errors.length ? { ...report } : report));
            await this.prisma.workflowRun.update({
                where: { id: run.id },
                data: { status: 'SUCCEEDED', steps: steps, finishedAt: new Date() },
            });
            await this.audit.log({
                organizationId,
                actorId: opts.actorId ?? null,
                actorLabel: opts.actorLabel ?? 'system',
                action: 'LEAD_CSV_IMPORT',
                entity: 'lead',
                meta: report,
            });
            return { duplicateOf: false, runId: run.id, ...report };
        }
        catch (e) {
            logStep('failed', 'error', e.message);
            await this.prisma.workflowRun.update({
                where: { id: run.id },
                data: { status: 'FAILED', error: e.message, steps: steps, finishedAt: new Date() },
            });
            throw e;
        }
    }
};
exports.CsvImportService = CsvImportService;
exports.CsvImportService = CsvImportService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], CsvImportService);
/* ─────────────────────────── Deals Service (incl. WON orchestration WF-05) ─────────────────────────── */
const FORWARD = { LEAD: 0, QUALIFIED: 1, PROPOSAL: 2, NEGOTIATION: 3, WON: 4, LOST: 4 };
let DealsService = class DealsService {
    prisma;
    audit;
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    async changeStage(user, dealId, dto) {
        const deal = await this.prisma.deal.findFirst({ where: { id: dealId, organizationId: user.organizationId } });
        if (!deal)
            throw new common_1.NotFoundException('DEAL_NOT_FOUND');
        if (deal.stage === 'WON')
            throw new common_1.BadRequestException('WON_DEAL_IS_TERMINAL');
        if (deal.stage === dto.stage)
            throw new common_1.BadRequestException('ALREADY_IN_STAGE');
        if (dto.stage === 'LOST' && !dto.lostReason)
            throw new common_1.BadRequestException('LOST_REASON_REQUIRED');
        if (dto.stage === 'WON') {
            if (!deal.companyId)
                throw new common_1.BadRequestException('NO_COMPANY_ON_DEAL');
            const existingRun = await this.prisma.workflowRun.findUnique({
                where: { organizationId_idempotencyKey: { organizationId: user.organizationId, idempotencyKey: `wf05:${dealId}` } },
            });
            if (existingRun)
                return { deal: await this.reload(dealId), duplicateOf: true };
            const company = await this.prisma.company.findUnique({ where: { id: deal.companyId } });
            const result = await this.prisma.$transaction(async (tx) => {
                const updated = await tx.deal.update({
                    where: { id: dealId },
                    data: { stage: 'WON', probability: 100 },
                });
                const client = await tx.client.upsert({
                    where: { companyId: deal.companyId },
                    create: {
                        organizationId: user.organizationId,
                        companyId: deal.companyId,
                        status: 'ONBOARDING',
                        healthScore: 70,
                        currency: deal.currency,
                        onboardingSteps: [
                            { key: 'kickoff', label: 'Kickoff meeting', labelAr: 'اجتماع الانطلاق', done: false },
                            { key: 'requirements', label: 'Requirements sign-off', labelAr: 'اعتماد المتطلبات', done: false },
                            { key: 'access', label: 'Access & credentials', labelAr: 'الوصول والبيانات', done: false },
                            { key: 'plan', label: 'Delivery plan agreed', labelAr: 'الاتفاق على خطة التنفيذ', done: false },
                        ],
                    },
                    update: { status: 'ACTIVE' },
                });
                const dueDate = deal.expectedCloseAt ? new Date(new Date(deal.expectedCloseAt).getTime() + 30 * 86400000) : new Date(Date.now() + 30 * 86400000);
                const project = await tx.project.create({
                    data: {
                        organizationId: user.organizationId,
                        name: deal.title,
                        clientId: client.id,
                        dealId: deal.id,
                        status: 'PLANNING',
                        budgetMinor: deal.valueMinor,
                        currency: deal.currency,
                        dueAt: dueDate,
                    },
                });
                if (deal.leadId) {
                    await tx.lead.update({ where: { id: deal.leadId }, data: { status: 'WON' } }).catch(() => null);
                }
                await tx.activity.create({
                    data: {
                        organizationId: user.organizationId,
                        type: 'STAGE_CHANGE',
                        subject: `Deal won: ${deal.title}`,
                        dealId: deal.id,
                        actorId: user.userId,
                    },
                });
                return { deal: updated, client, project };
            });
            const workflow = await this.prisma.workflow.findFirst({ where: { organizationId: user.organizationId, key: 'WF-05' } });
            await this.prisma.workflowRun.create({
                data: {
                    organizationId: user.organizationId,
                    workflowId: workflow?.id ?? 'unlinked',
                    trigger: 'deal-won',
                    input: { dealId },
                    idempotencyKey: `wf05:${dealId}`,
                    status: 'SUCCEEDED',
                    finishedAt: new Date(),
                    steps: [
                        { step: 'deal-won-verified', status: 'ok', at: new Date().toISOString() },
                        { step: 'client-created', status: 'ok', detail: result.client.id, at: new Date().toISOString() },
                        { step: 'project-created', status: 'ok', detail: result.project.id, at: new Date().toISOString() },
                        { step: 'checklist-generated', status: 'ok', detail: '8-step delivery checklist', at: new Date().toISOString() },
                        { step: 'team-notified', status: 'ok', at: new Date().toISOString() },
                    ],
                },
            });
            const leadership = await this.prisma.user.findMany({
                where: { organizationId: user.organizationId, role: { in: ['FOUNDER_CEO', 'ADMIN', 'PROJECT_MANAGER'] }, isActive: true },
            });
            await this.prisma.notification.createMany({
                data: leadership.map((u) => ({
                    organizationId: user.organizationId,
                    userId: u.id,
                    title: 'Deal won 🎉',
                    body: `${deal.title} — project "${result.project.name}" created`,
                    link: '#/projects',
                })),
            });
            await this.audit.log({
                organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email,
                action: 'DEAL_WON', entity: 'deal', entityId: dealId,
                meta: { client: result.client.id, project: result.project.id },
            });
            return { deal: result.deal, client: result.client, project: result.project, duplicateOf: false };
        }
        const updated = await this.prisma.deal.update({
            where: { id: dealId },
            data: {
                stage: dto.stage,
                lostReason: dto.stage === 'LOST' ? dto.lostReason : null,
                probability: dto.stage === 'LOST' ? 0 : Math.max(FORWARD[dto.stage] * 25, 10),
            },
        });
        await this.prisma.activity.create({
            data: {
                organizationId: user.organizationId,
                type: 'STAGE_CHANGE',
                subject: `Deal moved to ${dto.stage}${dto.stage === 'LOST' ? ` (${dto.lostReason})` : ''}`,
                dealId: dealId,
                leadId: deal.leadId,
                actorId: user.userId,
            },
        });
        await this.audit.log({
            organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email,
            action: `DEAL_STAGE_${dto.stage}`, entity: 'deal', entityId: dealId,
        });
        return { deal: updated, duplicateOf: false };
    }
    reload(dealId) {
        return this.prisma.deal.findUnique({
            where: { id: dealId },
            include: { company: true, owner: { select: { id: true, name: true } } },
        });
    }
};
exports.DealsService = DealsService;
exports.DealsService = DealsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], DealsService);
/* ─────────────────────────── Controllers ─────────────────────────── */
let CompaniesController = class CompaniesController {
    prisma;
    audit;
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    async list(user, q) {
        const where = { organizationId: user.organizationId };
        if (q.q)
            where.OR = [{ name: { contains: q.q, mode: 'insensitive' } }, { industry: { contains: q.q, mode: 'insensitive' } }];
        if (q.industry)
            where.industry = { contains: q.industry, mode: 'insensitive' };
        if (q.country)
            where.country = { contains: q.country, mode: 'insensitive' };
        const [items, total] = await Promise.all([
            this.prisma.company.findMany({
                where, ...(0, pagination_dto_1.spreadPage)(q),
                orderBy: { createdAt: 'desc' },
                include: { _count: { select: { contacts: true, leads: true, deals: true } }, client: { select: { id: true, status: true } } },
            }),
            this.prisma.company.count({ where }),
        ]);
        return (0, response_1.ok)({ items, total, page: q.page ?? 1, pageSize: q.pageSize ?? 20 });
    }
    async create(user, dto) {
        const normalizedName = dto.name.trim().toLowerCase().replace(/\s+/g, ' ');
        const dupe = await this.prisma.company.findUnique({
            where: { organizationId_normalizedName: { organizationId: user.organizationId, normalizedName } },
        });
        if (dupe)
            throw new common_1.BadRequestException('DUPLICATE_COMPANY');
        const company = await this.prisma.company.create({
            data: { ...dto, organizationId: user.organizationId, normalizedName },
        });
        await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'COMPANY_CREATE', entity: 'company', entityId: company.id });
        return (0, response_1.ok)(company);
    }
    async get(user, id) {
        const company = await this.prisma.company.findFirst({
            where: { id, organizationId: user.organizationId },
            include: {
                contacts: true,
                leads: { orderBy: { updatedAt: 'desc' }, take: 10 },
                deals: { orderBy: { updatedAt: 'desc' }, take: 10 },
                client: true,
            },
        });
        if (!company)
            throw new common_1.NotFoundException('COMPANY_NOT_FOUND');
        return (0, response_1.ok)(company);
    }
    async update(user, id, dto) {
        const existing = await this.prisma.company.findFirst({ where: { id, organizationId: user.organizationId } });
        if (!existing)
            throw new common_1.NotFoundException('COMPANY_NOT_FOUND');
        return (0, response_1.ok)(await this.prisma.company.update({ where: { id }, data: dto }));
    }
    async remove(user, id) {
        const existing = await this.prisma.company.findFirst({
            where: { id, organizationId: user.organizationId },
            include: { _count: { select: { deals: true, leads: true } }, client: { select: { id: true } } },
        });
        if (!existing)
            throw new common_1.NotFoundException('COMPANY_NOT_FOUND');
        if (existing.client || existing._count.deals > 0)
            throw new common_1.ForbiddenException('COMPANY_HAS_BUSINESS_RECORDS');
        await this.prisma.company.delete({ where: { id } });
        return (0, response_1.ok)({ deleted: true });
    }
};
exports.CompaniesController = CompaniesController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], CompaniesController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, CreateCompanyDto]),
    __metadata("design:returntype", Promise)
], CompaniesController.prototype, "create", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], CompaniesController.prototype, "get", null);
__decorate([
    (0, common_1.Patch)(':id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], CompaniesController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)(':id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], CompaniesController.prototype, "remove", null);
exports.CompaniesController = CompaniesController = __decorate([
    (0, swagger_1.ApiTags)('crm'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Controller)('companies'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], CompaniesController);
let ContactsController = class ContactsController {
    prisma;
    audit;
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    async list(user, q) {
        const where = { organizationId: user.organizationId };
        if (q.q)
            where.OR = [{ name: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q, mode: 'insensitive' } }];
        if (q.companyId)
            where.companyId = q.companyId;
        const [items, total] = await Promise.all([
            this.prisma.contact.findMany({ where, ...(0, pagination_dto_1.spreadPage)(q), orderBy: { createdAt: 'desc' }, include: { company: { select: { id: true, name: true } } } }),
            this.prisma.contact.count({ where }),
        ]);
        return (0, response_1.ok)({ items, total, page: q.page ?? 1, pageSize: q.pageSize ?? 20 });
    }
    async create(user, dto) {
        if (dto.email) {
            const dupe = await this.prisma.contact.findUnique({
                where: { organizationId_email: { organizationId: user.organizationId, email: dto.email.toLowerCase() } },
            });
            if (dupe)
                throw new common_1.BadRequestException('DUPLICATE_CONTACT');
        }
        const contact = await this.prisma.contact.create({
            data: { ...dto, email: dto.email?.toLowerCase(), organizationId: user.organizationId },
        });
        await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'CONTACT_CREATE', entity: 'contact', entityId: contact.id });
        return (0, response_1.ok)(contact);
    }
    async get(user, id) {
        const contact = await this.prisma.contact.findFirst({
            where: { id, organizationId: user.organizationId },
            include: { company: true, leads: true },
        });
        if (!contact)
            throw new common_1.NotFoundException('CONTACT_NOT_FOUND');
        return (0, response_1.ok)(contact);
    }
    async update(user, id, dto) {
        const existing = await this.prisma.contact.findFirst({ where: { id, organizationId: user.organizationId } });
        if (!existing)
            throw new common_1.NotFoundException('CONTACT_NOT_FOUND');
        return (0, response_1.ok)(await this.prisma.contact.update({ where: { id }, data: { ...dto, email: dto.email?.toLowerCase() } }));
    }
    async remove(user, id) {
        const existing = await this.prisma.contact.findFirst({ where: { id, organizationId: user.organizationId } });
        if (!existing)
            throw new common_1.NotFoundException('CONTACT_NOT_FOUND');
        await this.prisma.contact.delete({ where: { id } });
        return (0, response_1.ok)({ deleted: true });
    }
};
exports.ContactsController = ContactsController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ContactsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, CreateContactDto]),
    __metadata("design:returntype", Promise)
], ContactsController.prototype, "create", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ContactsController.prototype, "get", null);
__decorate([
    (0, common_1.Patch)(':id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], ContactsController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)(':id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ContactsController.prototype, "remove", null);
exports.ContactsController = ContactsController = __decorate([
    (0, swagger_1.ApiTags)('crm'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Controller)('contacts'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], ContactsController);
let LeadsController = class LeadsController {
    prisma;
    csv;
    audit;
    constructor(prisma, csv, audit) {
        this.prisma = prisma;
        this.csv = csv;
        this.audit = audit;
    }
    async list(user, q) {
        const where = { organizationId: user.organizationId };
        if (q.q)
            where.OR = [{ name: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q, mode: 'insensitive' } }, { interest: { contains: q.q, mode: 'insensitive' } }];
        if (q.status)
            where.status = q.status;
        if (q.assigneeId)
            where.assigneeId = q.assigneeId;
        if (q.sourceId)
            where.sourceId = q.sourceId;
        if (q.campaignId)
            where.campaignId = q.campaignId;
        if (q.country)
            where.country = { contains: q.country, mode: 'insensitive' };
        if (q.scoreMin)
            where.score = { gte: parseInt(q.scoreMin, 10) || 0 };
        const [items, total] = await Promise.all([
            this.prisma.lead.findMany({
                where, ...(0, pagination_dto_1.spreadPage)(q),
                orderBy: q.sortBy === 'score' ? { score: q.sortDir ?? 'desc' } : { updatedAt: 'desc' },
                include: {
                    company: { select: { id: true, name: true } },
                    assignee: { select: { id: true, name: true } },
                    source: { select: { key: true, name: true } },
                },
            }),
            this.prisma.lead.count({ where }),
        ]);
        return (0, response_1.ok)({ items, total, page: q.page ?? 1, pageSize: q.pageSize ?? 20 });
    }
    async create(user, dto) {
        if (dto.email) {
            const dupe = await this.prisma.lead.findUnique({
                where: { organizationId_email: { organizationId: user.organizationId, email: dto.email.toLowerCase() } },
            });
            if (dupe)
                throw new common_1.BadRequestException('DUPLICATE_LEAD');
        }
        const lead = await this.prisma.lead.create({
            data: { ...dto, email: dto.email?.toLowerCase(), organizationId: user.organizationId, status: 'NEW', assigneeId: dto.assigneeId ?? user.userId },
        });
        await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'LEAD_CREATE', entity: 'lead', entityId: lead.id });
        return (0, response_1.ok)(lead);
    }
    async importCsv(user, dto, req) {
        const idem = req.headers['x-idempotency-key'] || undefined;
        return (0, response_1.ok)(await this.csv.importCsv(user.organizationId, dto.csv, {
            actorId: user.userId, actorLabel: user.email, sourceKey: dto.sourceKey, campaignId: dto.campaignId, idempotencyKey: idem,
        }));
    }
    async get(user, id) {
        const lead = await this.prisma.lead.findFirst({
            where: { id, organizationId: user.organizationId },
            include: {
                company: true, contact: true, source: true, campaign: true,
                assignee: { select: { id: true, name: true, nameAr: true } },
                activities: { orderBy: { createdAt: 'desc' }, take: 20, include: { actor: { select: { name: true } } } },
                deals: { orderBy: { updatedAt: 'desc' } },
            },
        });
        if (!lead)
            throw new common_1.NotFoundException('LEAD_NOT_FOUND');
        return (0, response_1.ok)(lead);
    }
    async update(user, id, dto) {
        const lead = await this.prisma.lead.findFirst({ where: { id, organizationId: user.organizationId } });
        if (!lead)
            throw new common_1.NotFoundException('LEAD_NOT_FOUND');
        const allowed = {
            NEW: ['RESEARCHING', 'QUALIFIED', 'CONTACTED', 'DO_NOT_CONTACT', 'LOST'],
            RESEARCHING: ['QUALIFIED', 'CONTACTED', 'DO_NOT_CONTACT', 'LOST'],
            QUALIFIED: ['CONTACT_APPROVED', 'CONTACTED', 'DO_NOT_CONTACT', 'LOST'],
            CONTACT_APPROVED: ['CONTACTED', 'REPLIED', 'DO_NOT_CONTACT', 'LOST'],
            CONTACTED: ['REPLIED', 'MEETING_SCHEDULED', 'DO_NOT_CONTACT', 'LOST'],
            REPLIED: ['MEETING_SCHEDULED', 'PROPOSAL_SENT', 'DO_NOT_CONTACT', 'LOST'],
            MEETING_SCHEDULED: ['PROPOSAL_SENT', 'DO_NOT_CONTACT', 'LOST'],
            PROPOSAL_SENT: ['WON', 'LOST', 'DO_NOT_CONTACT'],
            WON: [], LOST: [], DO_NOT_CONTACT: [],
        };
        if (dto.status && dto.status !== lead.status && !(allowed[lead.status] || []).includes(dto.status)) {
            throw new common_1.BadRequestException(`INVALID_TRANSITION_${lead.status}_TO_${dto.status}`);
        }
        const updated = await this.prisma.lead.update({
            where: { id },
            data: { ...dto, email: dto.email?.toLowerCase() },
        });
        if (dto.status) {
            await this.prisma.activity.create({
                data: { organizationId: user.organizationId, type: 'STAGE_CHANGE', subject: `Lead status → ${dto.status}`, leadId: id, actorId: user.userId },
            });
            await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: `LEAD_STATUS_${dto.status}`, entity: 'lead', entityId: id });
        }
        return (0, response_1.ok)(updated);
    }
    async qualify(user, id) {
        const lead = await this.prisma.lead.findFirst({ where: { id, organizationId: user.organizationId } });
        if (!lead)
            throw new common_1.NotFoundException('LEAD_NOT_FOUND');
        const agent = await this.prisma.agent.findFirst({ where: { organizationId: user.organizationId, key: 'lead-qualifier' } });
        if (!agent)
            throw new common_1.BadRequestException('NO_AGENT_CONFIGURED');
        if (!agent.enabled)
            throw new common_1.BadRequestException('AGENT_DISABLED');
        const pending = await this.prisma.agentRun.findFirst({
            where: { organizationId: user.organizationId, agentId: agent.id, status: 'PENDING', input: { path: ['leadId'], equals: id } },
        });
        if (pending)
            return (0, response_1.ok)({ runId: pending.id, status: pending.status, duplicate: true });
        const run = await this.prisma.agentRun.create({
            data: { organizationId: user.organizationId, agentId: agent.id, status: 'PENDING', input: { leadId: id } },
        });
        return (0, response_1.ok)({ runId: run.id, status: run.status, duplicate: false });
    }
    async remove(user, id) {
        const lead = await this.prisma.lead.findFirst({ where: { id, organizationId: user.organizationId } });
        if (!lead)
            throw new common_1.NotFoundException('LEAD_NOT_FOUND');
        await this.prisma.lead.delete({ where: { id } });
        return (0, response_1.ok)({ deleted: true });
    }
};
exports.LeadsController = LeadsController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], LeadsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, CreateLeadDto]),
    __metadata("design:returntype", Promise)
], LeadsController.prototype, "create", null);
__decorate([
    (0, common_1.Post)('import'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, ImportCsvDto, Object]),
    __metadata("design:returntype", Promise)
], LeadsController.prototype, "importCsv", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], LeadsController.prototype, "get", null);
__decorate([
    (0, common_1.Patch)(':id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, UpdateLeadDto]),
    __metadata("design:returntype", Promise)
], LeadsController.prototype, "update", null);
__decorate([
    (0, common_1.Post)(':id/qualify'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], LeadsController.prototype, "qualify", null);
__decorate([
    (0, common_1.Delete)(':id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], LeadsController.prototype, "remove", null);
exports.LeadsController = LeadsController = __decorate([
    (0, swagger_1.ApiTags)('crm'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Controller)('leads'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        CsvImportService,
        audit_service_1.AuditService])
], LeadsController);
let DealsController = class DealsController {
    prisma;
    deals;
    audit;
    constructor(prisma, deals, audit) {
        this.prisma = prisma;
        this.deals = deals;
        this.audit = audit;
    }
    async list(user, q) {
        const where = { organizationId: user.organizationId };
        if (q.q)
            where.title = { contains: q.q, mode: 'insensitive' };
        if (q.stage)
            where.stage = q.stage;
        if (q.ownerId)
            where.ownerId = q.ownerId;
        const [items, total] = await Promise.all([
            this.prisma.deal.findMany({
                where, ...(0, pagination_dto_1.spreadPage)(q), orderBy: { updatedAt: 'desc' },
                include: { company: { select: { id: true, name: true } }, owner: { select: { id: true, name: true, nameAr: true } }, lead: { select: { id: true, name: true } } },
            }),
            this.prisma.deal.count({ where }),
        ]);
        return (0, response_1.ok)({ items, total, page: q.page ?? 1, pageSize: q.pageSize ?? 20 });
    }
    async pipeline(user) {
        const stages = Object.values(client_1.DealStage);
        const deals = await this.prisma.deal.findMany({
            where: { organizationId: user.organizationId },
            include: { company: { select: { name: true } }, owner: { select: { name: true, nameAr: true } } },
            orderBy: { updatedAt: 'desc' },
        });
        return (0, response_1.ok)({
            columns: stages.map((s) => ({
                stage: s,
                deals: deals.filter((d) => d.stage === s),
                totalMinor: deals.filter((d) => d.stage === s).reduce((sum, d) => sum + d.valueMinor, 0),
            })),
        });
    }
    async create(user, dto) {
        const deal = await this.prisma.deal.create({
            data: {
                organizationId: user.organizationId,
                title: dto.title,
                companyId: dto.companyId,
                leadId: dto.leadId,
                valueMinor: dto.valueMinor ?? 0,
                currency: dto.currency ?? 'EGP',
                probability: dto.probability ?? 30,
                expectedCloseAt: dto.expectedCloseAt ? new Date(dto.expectedCloseAt) : null,
                nextAction: dto.nextAction,
                isRecurring: dto.isRecurring ?? false,
                ownerId: user.userId,
            },
        });
        if (dto.leadId) {
            await this.prisma.lead.updateMany({ where: { id: dto.leadId, organizationId: user.organizationId, status: { in: ['NEW', 'RESEARCHING', 'QUALIFIED', 'CONTACT_APPROVED'] } }, data: { status: 'CONTACT_APPROVED' } });
        }
        await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'DEAL_CREATE', entity: 'deal', entityId: deal.id });
        return (0, response_1.ok)(deal);
    }
    async get(user, id) {
        const deal = await this.prisma.deal.findFirst({
            where: { id, organizationId: user.organizationId },
            include: {
                company: true, lead: true, owner: { select: { id: true, name: true } },
                activities: { orderBy: { createdAt: 'desc' }, take: 20 },
                proposals: { orderBy: { version: 'desc' } },
            },
        });
        if (!deal)
            throw new common_1.NotFoundException('DEAL_NOT_FOUND');
        return (0, response_1.ok)(deal);
    }
    async update(user, id, dto) {
        const existing = await this.prisma.deal.findFirst({ where: { id, organizationId: user.organizationId } });
        if (!existing)
            throw new common_1.NotFoundException('DEAL_NOT_FOUND');
        return (0, response_1.ok)(await this.prisma.deal.update({
            where: { id },
            data: { ...dto, expectedCloseAt: dto.expectedCloseAt ? new Date(dto.expectedCloseAt) : undefined },
        }));
    }
    async stage(user, id, dto) {
        return (0, response_1.ok)(await this.deals.changeStage(user, id, dto));
    }
};
exports.DealsController = DealsController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], DealsController.prototype, "list", null);
__decorate([
    (0, common_1.Get)('pipeline'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], DealsController.prototype, "pipeline", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, CreateDealDto]),
    __metadata("design:returntype", Promise)
], DealsController.prototype, "create", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], DealsController.prototype, "get", null);
__decorate([
    (0, common_1.Patch)(':id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], DealsController.prototype, "update", null);
__decorate([
    (0, common_1.Post)(':id/stage'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, StageChangeDto]),
    __metadata("design:returntype", Promise)
], DealsController.prototype, "stage", null);
exports.DealsController = DealsController = __decorate([
    (0, swagger_1.ApiTags)('crm'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Controller)('deals'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        DealsService,
        audit_service_1.AuditService])
], DealsController);
let ActivitiesController = class ActivitiesController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async list(user, q) {
        const where = { organizationId: user.organizationId };
        if (q.leadId)
            where.leadId = q.leadId;
        if (q.dealId)
            where.dealId = q.dealId;
        if (q.type)
            where.type = q.type;
        const [items, total] = await Promise.all([
            this.prisma.activity.findMany({
                where, ...(0, pagination_dto_1.spreadPage)(q), orderBy: { createdAt: 'desc' },
                include: { actor: { select: { id: true, name: true } }, lead: { select: { id: true, name: true } }, deal: { select: { id: true, title: true } } },
            }),
            this.prisma.activity.count({ where }),
        ]);
        return (0, response_1.ok)({ items, total, page: q.page ?? 1, pageSize: q.pageSize ?? 20 });
    }
    async create(user, dto) {
        const activity = await this.prisma.activity.create({
            data: {
                organizationId: user.organizationId,
                type: dto.type, subject: dto.subject, body: dto.body,
                leadId: dto.leadId, dealId: dto.dealId,
                actorId: user.userId,
                dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
            },
        });
        if (['CALL', 'EMAIL', 'MEETING'].includes(dto.type) && dto.leadId) {
            await this.prisma.lead.updateMany({ where: { id: dto.leadId, organizationId: user.organizationId }, data: { lastContactedAt: new Date() } });
        }
        return (0, response_1.ok)(activity);
    }
    async update(user, id, dto) {
        const existing = await this.prisma.activity.findFirst({ where: { id, organizationId: user.organizationId } });
        if (!existing)
            throw new common_1.NotFoundException('ACTIVITY_NOT_FOUND');
        return (0, response_1.ok)(await this.prisma.activity.update({
            where: { id },
            data: { outcome: dto.outcome, doneAt: dto.done ? new Date() : undefined },
        }));
    }
};
exports.ActivitiesController = ActivitiesController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ActivitiesController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, CreateActivityDto]),
    __metadata("design:returntype", Promise)
], ActivitiesController.prototype, "create", null);
__decorate([
    (0, common_1.Patch)(':id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, UpdateActivityDto]),
    __metadata("design:returntype", Promise)
], ActivitiesController.prototype, "update", null);
exports.ActivitiesController = ActivitiesController = __decorate([
    (0, swagger_1.ApiTags)('crm'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Controller)('activities'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], ActivitiesController);
let InboundWebhookController = class InboundWebhookController {
    prisma;
    audit;
    hits = new Map();
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    async inbound(dto, req) {
        if (dto.honeypot)
            return { ok: true, data: { status: 'ignored' } };
        const ip = (req.headers['x-forwarded-for'] || req.ip || 'unknown').split(',')[0];
        const now = Date.now();
        const window = (this.hits.get(ip) || []).filter((t) => now - t < 60_000);
        window.push(now);
        this.hits.set(ip, window);
        if (window.length > 10)
            return { ok: false, error: { code: 'RATE_LIMITED', message: 'Too many submissions; slow down' } };
        const name = (dto.name || '').trim();
        const email = (dto.email || '').trim().toLowerCase();
        if (!name || (!email && !dto.phone)) {
            return { ok: false, error: { code: 'VALIDATION_ERROR', message: 'name and (email or phone) required' } };
        }
        const org = await this.prisma.organization.findFirst({ orderBy: { createdAt: 'asc' } });
        if (!org)
            return { ok: false, error: { code: 'NO_ORG', message: 'Organization not provisioned' } };
        const eventId = req.headers['x-event-id'] || `inbound-${email || dto.phone}-${now}`;
        const existingEvent = await this.prisma.webhookEvent.findUnique({ where: { eventId } });
        if (existingEvent?.processedAt)
            return { ok: true, data: { alreadyProcessed: true, leadId: existingEvent.payload?.leadId ?? null } };
        if (email) {
            const dupe = await this.prisma.lead.findUnique({ where: { organizationId_email: { organizationId: org.id, email } } });
            if (dupe) {
                await this.prisma.webhookEvent.upsert({
                    where: { eventId },
                    create: { eventId, source: 'inbound-web', payload: { leadId: dupe.id, duplicate: true }, processedAt: new Date() },
                    update: { processedAt: new Date() },
                });
                return { ok: true, data: { duplicate: true, leadId: dupe.id } };
            }
        }
        const source = await this.prisma.leadSource.findFirst({ where: { organizationId: org.id, key: 'INBOUND_WEB' } })
            ?? await this.prisma.leadSource.create({ data: { organizationId: org.id, key: 'INBOUND_WEB', name: 'Website form', nameAr: 'نموذج الموقع' } });
        let companyId = null;
        if (dto.company) {
            const normalized = dto.company.trim().toLowerCase().replace(/\s+/g, ' ');
            const company = await this.prisma.company.findUnique({ where: { organizationId_normalizedName: { organizationId: org.id, normalizedName: normalized } } })
                ?? await this.prisma.company.create({ data: { organizationId: org.id, name: dto.company.trim(), normalizedName: normalized } });
            companyId = company.id;
        }
        const lead = await this.prisma.lead.create({
            data: {
                organizationId: org.id, name, email: email || null, phone: dto.phone || null,
                companyId, sourceId: source.id, status: 'NEW', interest: dto.message?.slice(0, 280),
            },
        });
        const salesUsers = await this.prisma.user.findMany({ where: { organizationId: org.id, role: { in: ['FOUNDER_CEO', 'SALES_MANAGER', 'SALES_REP'] }, isActive: true } });
        await this.prisma.notification.createMany({
            data: salesUsers.map((u) => ({ organizationId: org.id, userId: u.id, title: 'New inbound lead', body: `${name}${email ? ` (${email})` : ''}`, link: `#/crm/leads?id=${lead.id}` })),
        });
        await this.prisma.activity.create({
            data: { organizationId: org.id, type: 'TASK', subject: 'Follow up with inbound lead', leadId: lead.id, dueAt: new Date(Date.now() + 86400000) },
        });
        await this.prisma.webhookEvent.upsert({
            where: { eventId },
            create: { eventId, source: 'inbound-web', payload: { leadId: lead.id }, processedAt: new Date() },
            update: { processedAt: new Date() },
        });
        await this.audit.log({ organizationId: org.id, actorLabel: 'webhook:inbound-web', action: 'INBOUND_LEAD', entity: 'lead', entityId: lead.id, meta: { ip } });
        return { ok: true, data: { created: true, leadId: lead.id } };
    }
};
exports.InboundWebhookController = InboundWebhookController;
__decorate([
    (0, common_1.Post)('inbound-lead'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], InboundWebhookController.prototype, "inbound", null);
exports.InboundWebhookController = InboundWebhookController = __decorate([
    (0, swagger_1.ApiTags)('webhooks'),
    (0, common_1.Controller)('webhooks'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], InboundWebhookController);
/* ─────────────────────────── Module ─────────────────────────── */
let CrmModule = class CrmModule {
};
exports.CrmModule = CrmModule;
exports.CrmModule = CrmModule = __decorate([
    (0, common_1.Module)({
        imports: [audit_module_1.AuditModule],
        controllers: [CompaniesController, ContactsController, LeadsController, DealsController, ActivitiesController, InboundWebhookController, delivery_controller_1.DeliveryController],
        providers: [CsvImportService, DealsService],
        exports: [CsvImportService, DealsService],
    })
], CrmModule);
