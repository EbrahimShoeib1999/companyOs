import * as c from "@prisma/client";
console.log("keys sample:", Object.keys(c).slice(0,15).join(","));
console.log("LeadStatus:", typeof (c as any).LeadStatus, JSON.stringify((c as any).LeadStatus)?.slice(0,80));
