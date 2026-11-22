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
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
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
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var ArtifactService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ArtifactService = void 0;
const common_1 = require("@nestjs/common");
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const crypto = __importStar(require("crypto"));
const prisma_service_1 = require("../../prisma.service");
let ArtifactService = ArtifactService_1 = class ArtifactService {
    prisma;
    logger = new common_1.Logger(ArtifactService_1.name);
    storageRoot;
    constructor(prisma) {
        this.prisma = prisma;
        // Keep artifacts in a designated scratch/artifacts directory in workspace root
        this.storageRoot = path.resolve(process.cwd(), 'scratch', 'artifacts');
    }
    async onModuleInit() {
        try {
            await fs.mkdir(this.storageRoot, { recursive: true });
        }
        catch (err) {
            this.logger.error(`Failed to initialize artifacts directory: ${err.message}`);
        }
    }
    /**
     * Persists an artifact file to disk and records metadata + SHA-256 hash in PostgreSQL.
     */
    async saveArtifact(opts) {
        await fs.mkdir(this.storageRoot, { recursive: true });
        // Sanitize filename to prevent directory traversal
        const safeFilename = path.basename(opts.filename).replace(/[^a-zA-Z0-9._-]/g, '_');
        const uniquePrefix = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
        const storedFileName = `${uniquePrefix}-${safeFilename}`;
        const filePath = path.join(this.storageRoot, storedFileName);
        const buffer = Buffer.isBuffer(opts.content) ? opts.content : Buffer.from(opts.content, 'utf-8');
        const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
        const sizeBytes = buffer.byteLength;
        const mimeType = opts.mimeType || 'text/markdown';
        await fs.writeFile(filePath, buffer);
        // Binary-safe storage (Mission 10): never coerce image/video bytes into a
        // utf-8 DB preview (it corrupts them and stores garbage). Text artifacts keep
        // a bounded preview; binaries get an empty preview and are served from disk.
        const isText = ArtifactService_1.isTextMime(mimeType);
        const preview = isText ? buffer.toString('utf-8').slice(0, 100000) : '';
        // For real images, extract intrinsic dimensions so reviewers can confirm the
        // deliverable is a genuine, complete image (never inferred from the prompt).
        const dimensions = ArtifactService_1.readImageDimensions(buffer, mimeType);
        const metadata = {
            ...opts.metadata,
            ...(dimensions ? { width: dimensions.width, height: dimensions.height } : {}),
            binary: !isText,
        };
        const record = await this.prisma.artifact.create({
            data: {
                organizationId: opts.organizationId,
                workflowRunId: opts.workflowRunId ?? null,
                taskId: opts.taskId ?? null,
                title: opts.title,
                filename: safeFilename,
                mimeType,
                sizeBytes,
                storagePath: filePath,
                sha256,
                content: preview, // Preview content (text only) up to 100KB directly in DB
                metadata: metadata,
            },
        });
        return record;
    }
    /** Whether a MIME type is safe to preview as utf-8 text. */
    static isTextMime(mimeType) {
        const m = (mimeType || '').toLowerCase();
        return (m.startsWith('text/') ||
            m === 'application/json' ||
            m === 'application/xml' ||
            m.includes('markdown') ||
            m === 'application/javascript' ||
            m === 'application/x-yaml' ||
            m === 'yaml');
    }
    /** Parse width/height from real PNG/JPEG/WEBP bytes. Returns null if not found. */
    static readImageDimensions(b, mimeType) {
        try {
            // PNG: 8-byte sig, then IHDR chunk (len/type at 8..16), width@16 height@20 (BE uint32).
            if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
                return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
            }
            // WEBP: RIFF....WEBP then VP8/VP8L/VP8X variant.
            if (b.length >= 30 && b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP') {
                const fmt = b.subarray(12, 16).toString('ascii');
                if (fmt === 'VP8X' && b.length >= 30) {
                    const w = 1 + (b[24] | (b[25] << 8) | (b[26] << 16));
                    const h = 1 + (b[27] | (b[28] << 8) | (b[29] << 16));
                    return { width: w, height: h };
                }
                if (fmt === 'VP8 ' && b.length >= 30) {
                    return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
                }
            }
            // JPEG: walk SOFn markers for the start-of-frame dimensions.
            if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
                let off = 2;
                while (off + 9 < b.length) {
                    if (b[off] !== 0xff) {
                        off++;
                        continue;
                    }
                    const marker = b[off + 1];
                    // SOF0..SOF15 excluding DHT(C4), JPG(C8), DAC(CC).
                    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
                        return { height: b.readUInt16BE(off + 5), width: b.readUInt16BE(off + 7) };
                    }
                    const len = b.readUInt16BE(off + 2);
                    off += 2 + len;
                }
            }
        }
        catch {
            /* dimensions are best-effort; absence never blocks an artifact save */
        }
        return null;
    }
    /**
     * Returns all artifacts linked to a specific workflow run.
     */
    async listByWorkflowRun(organizationId, workflowRunId) {
        return await this.prisma.artifact.findMany({
            where: {
                organizationId,
                workflowRunId,
            },
            orderBy: { createdAt: 'asc' },
        });
    }
    /**
     * Safely reads the full content of an artifact from disk, verifying path containment.
     */
    async getArtifact(organizationId, artifactId) {
        const artifact = await this.prisma.artifact.findFirst({
            where: { id: artifactId, organizationId },
        });
        if (!artifact) {
            throw new common_1.NotFoundException(`Artifact '${artifactId}' not found`);
        }
        // Path traversal safety check
        const resolvedPath = path.resolve(artifact.storagePath);
        if (!resolvedPath.startsWith(this.storageRoot)) {
            throw new common_1.BadRequestException('Security violation: artifact path escapes storage root');
        }
        try {
            // Binary-safe read (Mission 10): text artifacts return a utf-8 `content`
            // preview; real images/video return base64 `contentBase64` (never a
            // corrupted utf-8 string) so the UI can render an actual preview.
            if (ArtifactService_1.isTextMime(artifact.mimeType)) {
                const content = await fs.readFile(resolvedPath, 'utf-8');
                return { ...artifact, content, contentBase64: undefined };
            }
            const raw = await fs.readFile(resolvedPath);
            return { ...artifact, content: '', contentBase64: raw.toString('base64') };
        }
        catch {
            // Fallback to DB preview if file missing
            return { ...artifact, contentBase64: undefined };
        }
    }
};
exports.ArtifactService = ArtifactService;
exports.ArtifactService = ArtifactService = ArtifactService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], ArtifactService);
