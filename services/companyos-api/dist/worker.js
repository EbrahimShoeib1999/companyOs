"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * CompanyOS dedicated workflow worker — standalone process entry point.
 *
 * Bootstraps the full AppModule (Prisma, tool registry, workflow engine) but
 * binds NO HTTP port. With WORKFLOW_WORKER_ONLY=1 the engine scheduler runs
 * in this process only, and API requests still persist plans/tasks transactionally,
 * so the API can be restarted while the worker keeps advancing runs (and vice versa).
 *
 * Safety invariants (identical to in-API scheduling):
 * - PostgreSQL is the single source of truth; no in-memory queues.
 * - Tasks are claimed with SELECT ... FOR UPDATE SKIP LOCKED, so running this
 *   worker alongside API processes (or multiple worker instances) can never
 *   cause the same task to execute twice.
 * - Leases + stale recovery handle crashes; nothing is stranded.
 *
 * Run:  node dist/worker.js          (build first: pnpm exec tsc -p tsconfig.json)
 *       Set WORKFLOW_WORKER_ONLY=1 in the API process to disable its scheduler.
 */
require("reflect-metadata");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
// Safely load .env into backend environment without exposing secrets
if (typeof process.loadEnvFile === 'function') {
    for (const envPath of ['.env', path.resolve(__dirname, '../.env'), path.resolve(__dirname, '../../.env')]) {
        try {
            if (fs.existsSync(envPath)) {
                process.loadEnvFile(envPath);
            }
        }
        catch {
            // ignore
        }
    }
}
// Must be set BEFORE module init so the engine's onModuleInit takes worker mode.
process.env.WORKFLOW_WORKER_ONLY = '1';
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const app_module_1 = require("./app.module");
async function bootstrap() {
    const logger = new common_1.Logger('WorkflowWorker');
    const app = await core_1.NestFactory.createApplicationContext(app_module_1.AppModule, { logger: ['log', 'warn', 'error'] });
    await app.init(); // triggers OnModuleInit → scheduler timer starts
    logger.log(`Workflow worker active (pid ${process.pid}, tick ${process.env.WORKFLOW_TICK_MS || 5000}ms, concurrency ${process.env.WORKFLOW_MAX_CONCURRENCY || 2}). No HTTP port bound.`);
    const shutdown = async (signal) => {
        logger.log(`Received ${signal}; releasing leases and shutting down…`);
        try {
            await app.close();
        }
        finally {
            process.exit(0);
        }
    };
    process.on('SIGINT', () => void shutdown('SIGINT'));
    process.on('SIGTERM', () => void shutdown('SIGTERM'));
}
bootstrap().catch((err) => {
    // err.message may embed connection strings — keep them out of stdout.
    common_1.Logger.error(`Workflow worker failed to start: ${String(err?.message ?? err).slice(0, 300)}`, 'WorkflowWorker');
    process.exit(1);
});
