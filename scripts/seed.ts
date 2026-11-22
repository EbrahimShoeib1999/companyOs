/**
 * Company OS — deterministic demo seed (LABEL: isDemo = true on all records).
 * Run: DATABASE_URL=postgresql://postgres@127.0.0.1:5433/companyos?schema=public bun scripts/seed.ts
 * Money: integer minor units (EGP piasters: 1 EGP = 100).
 */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const P = (egp: number) => Math.round(egp * 100); // EGP → piasters
const hash = (pw: string) => bcrypt.hashSync(pw, 10);
const days = (n: number) => new Date(Date.now() + n * 86400000);
const DEMO_PASSWORD = 'Demo#2026';

async function main() {
  console.log('🌱 Seeding Company OS demo data (isDemo=true)…');

  // ── clean slate (dev only) ──
  const tables = [
    'paymentAllocation', 'payment', 'invoiceItem', 'invoice', 'expense', 'account',
    'timeEntry', 'task', 'milestone', 'project', 'client', 'proposal',
    'activity', 'deal', 'lead', 'leadSource', 'campaign', 'contact', 'company',
    'agentRun', 'agent', 'workflowRun', 'workflow', 'approval',
    'ticketMessage', 'supportTicket', 'contentItem', 'knowledgeDoc',
    'goal', 'decision', 'integration', 'webhookEvent', 'suppressionList',
    'notification', 'auditLog', 'session', 'user', 'department', 'organization',
  ] as const;
  for (const t of tables) {
    await (prisma as Record<string, { deleteMany: () => Promise<unknown> }>)[t].deleteMany();
  }

  const org = await prisma.organization.create({
    data: {
      name: 'Ofuq Tech',
      nameAr: 'شركة أفق التقنية',
      isDemo: true,
      currencyBase: 'EGP',
    },
  });

  const departments = await Promise.all(
    [['Executive', 'التنفيذية'], ['Sales', 'المبيعات'], ['Marketing', 'التسويق'], ['Delivery', 'التسليم'], ['Finance', 'المالية'], ['Support', 'الدعم']].map(([name, nameAr]) =>
      prisma.department.create({ data: { organizationId: org.id, name, nameAr } }),
    ),
  );
  const dept = (n: string) => departments.find((d) => d.name === n)!.id;

  const usersData = [
    { email: 'ceo@ofuq.dev', name: 'Nour El-Din Hassan', nameAr: 'نور الدين حسن', role: 'FOUNDER_CEO', department: 'Executive' },
    { email: 'admin@ofuq.dev', name: 'Sara Mahmoud', nameAr: 'سارة محمود', role: 'ADMIN', department: 'Executive' },
    { email: 'sales-manager@ofuq.dev', name: 'Karim Adel', nameAr: 'كريم عادل', role: 'SALES_MANAGER', department: 'Sales' },
    { email: 'sales@ofuq.dev', name: 'Mona Samir', nameAr: 'منى سمير', role: 'SALES_REP', department: 'Sales' },
    { email: 'marketing@ofuq.dev', name: 'Youssef Hany', nameAr: 'يوسف هاني', role: 'MARKETING_MANAGER', department: 'Marketing' },
    { email: 'pm@ofuq.dev', name: 'Hana Tarek', nameAr: 'هنا طارق', role: 'PROJECT_MANAGER', department: 'Delivery' },
    { email: 'dev@ofuq.dev', name: 'Omar Fathy', nameAr: 'عمر فتحي', role: 'DEVELOPER', department: 'Delivery' },
    { email: 'finance@ofuq.dev', name: 'Dina Kamal', nameAr: 'دينا كمال', role: 'FINANCE_MANAGER', department: 'Finance' },
    { email: 'support@ofuq.dev', name: 'Ali Rashed', nameAr: 'علي راشد', role: 'SUPPORT', department: 'Support' },
  ] as const;

  const users: Record<string, { id: string }> = {};
  for (const u of usersData) {
    users[u.email] = await prisma.user.create({
      data: {
        organizationId: org.id, email: u.email, passwordHash: hash(DEMO_PASSWORD),
        name: u.name, nameAr: u.nameAr, role: u.role, departmentId: dept(u.department), isDemo: true,
      },
    });
  }
  const ceo = users['ceo@ofuq.dev'];
  const salesManager = users['sales-manager@ofuq.dev'];
  const sales = users['sales@ofuq.dev'];
  const pm = users['pm@ofuq.dev'];
  const dev = users['dev@ofuq.dev'];

  // ── CRM: sources, campaigns, companies, contacts, leads ──
  const sources = await Promise.all(
    [
      ['INBOUND_WEB', 'Website form', 'نموذج الموقع'], ['CSV_IMPORT', 'CSV import', 'استيراد CSV'],
      ['REFERRAL', 'Referral', 'إحالة'], ['OUTBOUND_RESEARCH', 'Outbound research', 'بحث خارجي'], ['CAMPAIGN', 'Campaign', 'حملة'],
    ].map(([key, name, nameAr]) => prisma.leadSource.create({ data: { organizationId: org.id, key: key as 'INBOUND_WEB', name, nameAr } })),
  );

  const campaigns = await Promise.all([
    prisma.campaign.create({ data: { organizationId: org.id, name: 'Google Ads — MENA', channel: 'google_ads', budgetMinor: P(15000), currency: 'EGP', utmSource: 'google', utmMedium: 'cpc', utmCampaign: 'mena-q4', status: 'ACTIVE', startsAt: days(-30), endsAt: days(60), isDemo: true } }),
    prisma.campaign.create({ data: { organizationId: org.id, name: 'Restaurant Expo Cairo', channel: 'event', budgetMinor: P(8000), currency: 'EGP', utmSource: 'expo', utmMedium: 'booth', utmCampaign: 'resto-expo', status: 'COMPLETED', startsAt: days(-60), endsAt: days(-45), isDemo: true } }),
    prisma.campaign.create({ data: { organizationId: org.id, name: 'Gulf Outreach Q4', channel: 'email', budgetMinor: P(5000), currency: 'EGP', utmSource: 'newsletter', utmMedium: 'email', utmCampaign: 'gulf-q4', status: 'ACTIVE', startsAt: days(-14), endsAt: days(45), isDemo: true } }),
  ]);

  const companyData = [
    { name: 'Sahara Grille', nameAr: 'مطعم Sahara', industry: 'Restaurant', country: 'Egypt', city: 'Cairo', size: '10-50', phone: '+20 100 111 2222' },
    { name: 'Nile Dental Clinic', nameAr: 'عيادة النيل لطب الأسنان', industry: 'Healthcare', country: 'Egypt', city: 'Giza', size: '1-10', phone: '+20 122 333 4455' },
    { name: 'Gulf Motors Trading', industry: 'Automotive', country: 'UAE', city: 'Dubai', size: '50-200', phone: '+971 4 555 6677' },
    { name: 'Riyadh Fresh Market', industry: 'Retail', country: 'Saudi Arabia', city: 'Riyadh', size: '50-200' },
    { name: 'Alexandria Marine Supply', industry: 'Logistics', country: 'Egypt', city: 'Alexandria', size: '10-50' },
    { name: 'Casa Bella Pizza', nameAr: 'كاسا بيلا بيتزا', industry: 'Restaurant', country: 'Egypt', city: 'Cairo', size: '10-50' },
    { name: 'Doha Interiors Co', industry: 'Interior Design', country: 'Qatar', city: 'Doha', size: '10-50' },
    { name: 'Green Valley Farms', industry: 'Agriculture', country: 'Egypt', city: 'Mansoura', size: '10-50' },
  ];
  const companies = await Promise.all(companyData.map((c) =>
    prisma.company.create({ data: { ...c, organizationId: org.id, normalizedName: c.name.toLowerCase().replace(/\s+/g, ' '), isDemo: true } }),
  ));
  const co = (n: string) => companies.find((c) => c.name === n)!;

  const contactData = [
    { companyId: co('Sahara Grille').id, name: 'Tarek Mansour', title: 'Owner', email: 'tarek@saharagrille.eg', phone: '+20 100 111 2222', marketingOptIn: true },
    { companyId: co('Nile Dental Clinic').id, name: 'Dr. Amira Salah', title: 'Founder', email: 'amira@niledental.eg', phone: '+20 122 333 4455', marketingOptIn: true },
    { companyId: co('Gulf Motors Trading').id, name: 'Faisal Al-Maktoum', title: 'IT Director', email: 'faisal@gulfmotors.ae', phone: '+971 4 555 6677' },
    { companyId: co('Riyadh Fresh Market').id, name: 'Sultan Al-Otaibi', title: 'Ops Manager', email: 'sultan@riyadhfresh.sa', marketingOptIn: true },
    { companyId: co('Casa Bella Pizza').id, name: 'Marco Rossi', title: 'GM', email: 'marco@casabella.eg', phone: '+20 155 777 8899' },
  ];
  const contacts = await Promise.all(contactData.map((c) =>
    prisma.contact.create({ data: { ...c, organizationId: org.id, email: c.email!.toLowerCase(), isDemo: true } }),
  ));

  const evidence = (items: Array<[string, string, string]>) =>
    items.map(([claim, label, source]) => ({ claim, label, source }));

  const leadData = [
    { name: 'Tarek Mansour', email: 'tarek@saharagrille.eg', companyId: co('Sahara Grille').id, contactId: contacts[0].id, status: 'MEETING_SCHEDULED', score: 88, country: 'Egypt', industry: 'Restaurant', interest: 'Restaurant POS + inventory system', sourceId: sources[0].id, campaignId: campaigns[0].id, assigneeId: sales.id, evidence: evidence([['Owner contacted via website form', 'verified', 'inbound webhook'], ['3 branches in Cairo', 'sourced', 'company website'], ['Budget likely above 150k EGP', 'inference', 'AI estimate']]), aiSummary: 'High-intent: multi-branch restaurant needs POS + inventory. Meeting scheduled.' },
    { name: 'Dr. Amira Salah', email: 'amira@niledental.eg', companyId: co('Nile Dental Clinic').id, contactId: contacts[1].id, status: 'PROPOSAL_SENT', score: 76, country: 'Egypt', industry: 'Healthcare', interest: 'Clinic management + booking website', sourceId: sources[0].id, assigneeId: sales.id, evidence: evidence([['Clinic founder replied to outreach', 'verified', 'email'], ['Single location', 'verified', 'call notes']]), aiSummary: 'Solid mid-fit: clinic website + booking. Proposal sent, awaiting review.' },
    { name: 'Faisal Al-Maktoum', email: 'faisal@gulfmotors.ae', companyId: co('Gulf Motors Trading').id, contactId: contacts[2].id, status: 'QUALIFIED', score: 81, country: 'UAE', industry: 'Automotive', interest: 'ERP for vehicle trading + service center', sourceId: sources[2].id, campaignId: campaigns[2].id, assigneeId: salesManager.id, evidence: evidence([['IT director requested ERP demo', 'verified', 'email'], ['200+ employees', 'sourced', 'linkedin company page (public)']]), aiSummary: 'Large ERP opportunity in Dubai. Needs scoping call.' },
    { name: 'Sultan Al-Otaibi', email: 'sultan@riyadhfresh.sa', companyId: co('Riyadh Fresh Market').id, contactId: contacts[3].id, status: 'CONTACTED', score: 64, country: 'Saudi Arabia', industry: 'Retail', interest: 'Inventory + POS for grocery chain', sourceId: sources[3].id, campaignId: campaigns[2].id, assigneeId: sales.id },
    { name: 'Marco Rossi', email: 'marco@casabella.eg', companyId: co('Casa Bella Pizza').id, contactId: contacts[4].id, status: 'WON', score: 92, country: 'Egypt', industry: 'Restaurant', interest: 'POS system', sourceId: sources[1].id, campaignId: campaigns[1].id, assigneeId: sales.id },
    { name: 'Ahmed Zaki', email: 'ahmed.zaki@alexmarine.eg', companyId: co('Alexandria Marine Supply').id, status: 'RESEARCHING', country: 'Egypt', industry: 'Logistics', interest: 'Fleet tracking dashboard', sourceId: sources[3].id, assigneeId: sales.id },
    { name: 'Layla Haddad', email: 'layla@dohainteriors.qa', companyId: co('Doha Interiors Co').id, status: 'NEW', country: 'Qatar', industry: 'Interior Design', interest: 'Portfolio website + CRM', sourceId: sources[0].id },
    { name: 'Mostafa Kamel', email: 'mostafa@greenvalley.eg', companyId: co('Green Valley Farms').id, status: 'DO_NOT_CONTACT', country: 'Egypt', industry: 'Agriculture', interest: '—', sourceId: sources[1].id },
    { name: 'Reem Al-Sabah', email: 'reem@kuwaitretail.kw', status: 'NEW', country: 'Kuwait', industry: 'Retail', interest: 'E-commerce store', sourceId: sources[4].id, campaignId: campaigns[0].id },
    { name: 'Hossam Farouk', email: 'hossam@cairofurniture.eg', status: 'LOST', score: 30, country: 'Egypt', industry: 'Retail', interest: 'E-commerce', sourceId: sources[0].id, notes: 'Chose local freelancer on price.' },
  ];
  const leads = await Promise.all(leadData.map((l) =>
    prisma.lead.create({ data: { ...l, organizationId: org.id, isDemo: true, lastContactedAt: days(-3) } }),
  ));

  // ── Deals ──
  const dealData = [
    { title: 'Sahara Grille — POS + Inventory', companyId: co('Sahara Grille').id, leadId: leads[0].id, stage: 'NEGOTIATION', valueMinor: P(185000), probability: 70, expectedCloseAt: days(21), nextAction: 'Send revised quote', ownerId: sales.id },
    { title: 'Nile Dental — Clinic System + Website', companyId: co('Nile Dental Clinic').id, leadId: leads[1].id, stage: 'PROPOSAL', valueMinor: P(95000), probability: 50, expectedCloseAt: days(30), nextAction: 'Follow up on proposal', ownerId: sales.id },
    { title: 'Gulf Motors — ERP Phase 1', companyId: co('Gulf Motors Trading').id, leadId: leads[2].id, stage: 'QUALIFIED', valueMinor: P(1200000), currency: 'AED', probability: 35, expectedCloseAt: days(60), nextAction: 'Scope workshop', ownerId: salesManager.id },
    { title: 'Riyadh Fresh — Inventory Rollout', companyId: co('Riyadh Fresh Market').id, leadId: leads[3].id, stage: 'LEAD', valueMinor: P(400000), currency: 'SAR', probability: 20, expectedCloseAt: days(90), ownerId: salesManager.id },
    { title: 'Casa Bella — POS System', companyId: co('Casa Bella Pizza').id, leadId: leads[4].id, stage: 'WON', valueMinor: P(120000), probability: 100, expectedCloseAt: days(-20), ownerId: sales.id },
    { title: 'Green Valley — Pricing Page', companyId: co('Green Valley Farms').id, leadId: leads[6].id, stage: 'LOST', valueMinor: P(25000), probability: 0, lostReason: 'Budget constraints', ownerId: sales.id },
  ];
  const deals = await Promise.all(dealData.map((d) =>
    prisma.deal.create({ data: { ...d, organizationId: org.id, isDemo: true } }),
  ));

  // ── Clients + Projects (from the WON deal) ──
  const client1 = await prisma.client.create({
    data: {
      organizationId: org.id, companyId: co('Casa Bella Pizza').id, status: 'ACTIVE',
      healthScore: 82, currency: 'EGP', mrrMinor: P(2500), renewalAt: days(330),
      onboardingSteps: [
        { key: 'kickoff', label: 'Kickoff meeting', labelAr: 'اجتماع الانطلاق', done: true },
        { key: 'requirements', label: 'Requirements sign-off', labelAr: 'اعتماد المتطلبات', done: true },
        { key: 'access', label: 'Access & credentials', labelAr: 'الوصول والبيانات', done: true },
        { key: 'plan', label: 'Delivery plan agreed', labelAr: 'الاتفاق على خطة التنفيذ', done: true },
      ] as object[],
      isDemo: true,
    },
  });
  const project1 = await prisma.project.create({
    data: { organizationId: org.id, name: 'Casa Bella — POS System', clientId: client1.id, dealId: deals[4].id, status: 'ACTIVE', budgetMinor: P(120000), currency: 'EGP', startsAt: days(-18), dueAt: days(12), progress: 68, isDemo: true },
  });
  const milestones = await Promise.all([
    prisma.milestone.create({ data: { projectId: project1.id, title: 'Hardware setup', dueAt: days(-10), status: 'DONE', isDemo: true } }),
    prisma.milestone.create({ data: { projectId: project1.id, title: 'POS core live', dueAt: days(3), status: 'IN_PROGRESS', isDemo: true } }),
    prisma.milestone.create({ data: { projectId: project1.id, title: 'Staff training', dueAt: days(10), status: 'PENDING', isDemo: true } }),
  ]);
  const task1 = await prisma.task.create({ data: { organizationId: org.id, projectId: project1.id, milestoneId: milestones[1].id, title: 'Wire kitchen printer integration', status: 'IN_PROGRESS', priority: 'HIGH', assigneeId: dev.id, dueAt: days(-1), estimateMin: 240, isDemo: true } });
  const task2 = await prisma.task.create({ data: { organizationId: org.id, projectId: project1.id, title: 'Daily sales report template', status: 'TODO', priority: 'MEDIUM', assigneeId: dev.id, dueAt: days(5), isDemo: true } });
  const task3 = await prisma.task.create({ data: { organizationId: org.id, projectId: project1.id, title: 'Prepare training material (Arabic)', status: 'BLOCKED', priority: 'URGENT', assigneeId: pm.id, dueAt: days(-2), blockedReason: 'Waiting for final menu list from client', isDemo: true } });
  const task4 = await prisma.task.create({ data: { organizationId: org.id, projectId: project1.id, milestoneId: milestones[0].id, title: 'Install terminals & network', status: 'DONE', priority: 'HIGH', assigneeId: dev.id, dueAt: days(-10), isDemo: true } });
  await prisma.timeEntry.create({ data: { taskId: task1.id, userId: dev.id, minutes: 180, note: 'Printer driver reverse-engineering', isDemo: true } });
  await prisma.timeEntry.create({ data: { taskId: task4.id, userId: dev.id, minutes: 300, isDemo: true } });

  // second client (Gulf Motors ERP won earlier)
  const client2 = await prisma.client.create({
    data: {
      organizationId: org.id, companyId: co('Gulf Motors Trading').id, status: 'ONBOARDING',
      healthScore: 65, currency: 'AED', mrrMinor: 150000, renewalAt: days(180), isDemo: true,
    },
  });
  const project2 = await prisma.project.create({
    data: { organizationId: org.id, name: 'Gulf Motors — ERP Phase 1', clientId: client2.id, status: 'ACTIVE', budgetMinor: 120000000, currency: 'AED', startsAt: days(-40), dueAt: days(50), progress: 35, isDemo: true },
  });
  await prisma.task.create({ data: { organizationId: org.id, projectId: project2.id, title: 'Vehicle catalog data model', status: 'REVIEW', priority: 'HIGH', assigneeId: dev.id, dueAt: days(2), isDemo: true } });

  // ── Accounts ──
  await Promise.all([
    { code: '1000', name: 'Cash on hand', nameAr: 'النقد بالخزينة', kind: 'CASH' },
    { code: '1010', name: 'Bank — CIB current', nameAr: 'البنك — CIB جاري', kind: 'BANK' },
    { code: '1200', name: 'Accounts receivable', nameAr: 'المدينون', kind: 'RECEIVABLE' },
    { code: '2000', name: 'Accounts payable', nameAr: 'الدائنون', kind: 'PAYABLE' },
    { code: '4000', name: 'Service revenue', nameAr: 'إيرادات الخدمات', kind: 'REVENUE' },
    { code: '5000', name: 'Operating expenses', nameAr: 'مصروفات تشغيلية', kind: 'EXPENSE' },
  ].map((a) => prisma.account.create({ data: { ...a, organizationId: org.id, kind: a.kind as 'CASH', isDemo: true } })));

  // ── Invoices ──
  const inv1 = await prisma.invoice.create({
    data: {
      organizationId: org.id, number: 'INV-2026-0001', clientId: client1.id, dealId: deals[4].id, projectId: project1.id,
      status: 'PAID', issueAt: days(-18), dueAt: days(-3), subtotalMinor: P(120000), totalMinor: P(120000), paidMinor: P(120000), currency: 'EGP', isRecurring: false, isDemo: true,
      items: { create: [
        { description: 'POS terminals + licenses (2 branches)', qty: 1, unitMinor: P(80000), totalMinor: P(80000) },
        { description: 'Inventory module + menu engineering', qty: 1, unitMinor: P(40000), totalMinor: P(40000) },
      ] },
    },
  });
  const inv2 = await prisma.invoice.create({
    data: {
      organizationId: org.id, number: 'INV-2026-0002', clientId: client1.id, projectId: project1.id,
      status: 'PARTIALLY_PAID', issueAt: days(-7), dueAt: days(23), subtotalMinor: P(30000), totalMinor: P(30000), paidMinor: P(15000), currency: 'EGP', isRecurring: true, isDemo: true,
      items: { create: [{ description: 'Managed support retainer — monthly', qty: 1, unitMinor: P(30000), totalMinor: P(30000) }] },
    },
  });
  const inv3 = await prisma.invoice.create({
    data: {
      organizationId: org.id, number: 'INV-2026-0003', clientId: client2.id, projectId: project2.id,
      status: 'SENT', issueAt: days(-2), dueAt: days(28), subtotalMinor: 30000000, totalMinor: 30000000, currency: 'AED', isDemo: true,
      items: { create: [{ description: 'ERP Phase 1 — milestone 1 (40%)', qty: 1, unitMinor: 30000000, totalMinor: 30000000 }] },
    },
  });

  // ── Payments ──
  const pay1 = await prisma.payment.create({
    data: { organizationId: org.id, number: 'PAY-2026-0001', clientId: client1.id, amountMinor: P(120000), currency: 'EGP', method: 'BANK_TRANSFER', receivedAt: days(-5), reference: 'CIB-88431', isDemo: true,
      allocations: { create: [{ invoiceId: inv1.id, amountMinor: P(120000) }] } },
  });
  await prisma.payment.create({
    data: { organizationId: org.id, number: 'PAY-2026-0002', clientId: client1.id, amountMinor: P(15000), currency: 'EGP', method: 'CASH', receivedAt: days(-1), isDemo: true,
      allocations: { create: [{ invoiceId: inv2.id, amountMinor: P(15000) }] } },
  });

  // ── Expenses ──
  await Promise.all([
    prisma.expense.create({ data: { organizationId: org.id, category: 'Hardware', vendor: 'Cairo Tech Supply', description: 'POS terminals x4', amountMinor: P(38000), status: 'APPROVED', projectId: project1.id, spentAt: days(-17), approvedById: ceo.id, isDemo: true } }),
    prisma.expense.create({ data: { organizationId: org.id, category: 'Software', vendor: 'Vercel', description: 'Pro plan', amountMinor: P(1000), status: 'APPROVED', spentAt: days(-10), approvedById: ceo.id, isDemo: true } }),
    prisma.expense.create({ data: { organizationId: org.id, category: 'Marketing', vendor: 'Google', description: 'Ads — MENA campaign', amountMinor: P(6000), status: 'APPROVED', spentAt: days(-8), approvedById: ceo.id, isDemo: true } }),
    prisma.expense.create({ data: { organizationId: org.id, category: 'Office', vendor: 'Co-working Giza', description: 'November desks', amountMinor: P(7000), status: 'PENDING', spentAt: days(-2), isDemo: true } }),
    prisma.expense.create({ data: { organizationId: org.id, category: 'Hardware', vendor: 'Gulf IT', description: 'ERP dev server', amountMinor: 1800000, currency: 'AED', status: 'PENDING', projectId: project2.id, spentAt: days(-1), isDemo: true } }),
  ]);

  // ── Proposals ──
  await prisma.proposal.create({
    data: { organizationId: org.id, dealId: deals[1].id, version: 2, title: 'Nile Dental — Clinic System Proposal v2', summary: 'Website + booking + patient records', status: 'SENT', totalMinor: P(95000), currency: 'EGP', validUntil: days(20), isDemo: true,
      items: [{ description: 'Marketing website (AR/EN)', qty: 1, unitMinor: P(45000) }, { description: 'Booking + patient module', qty: 1, unitMinor: P(50000) }] as object[] },
  });
  await prisma.proposal.create({
    data: { organizationId: org.id, dealId: deals[1].id, version: 1, title: 'Nile Dental — Clinic System Proposal v1', summary: 'Website only', status: 'REJECTED', totalMinor: P(55000), currency: 'EGP', isDemo: true,
      items: [{ description: 'Marketing website (AR/EN)', qty: 1, unitMinor: P(55000) }] as object[] },
  });

  // ── AI Agents (12 from master spec) ──
  const agentDefs = [
    { key: 'ceo-copilot', name: 'CEO Copilot', nameAr: 'مساعد المدير التنفيذي', purpose: 'Analyzes company performance and prepares recommendations.', requireApproval: false },
    { key: 'market-research', name: 'Market Research Agent', nameAr: 'وكيل أبحاث السوق', purpose: 'Researches markets, industries, and competitors.', requireApproval: false },
    { key: 'lead-research', name: 'Lead Research Agent', nameAr: 'وكيل أبحاث العملاء', purpose: 'Discovers and enriches eligible prospects from approved sources.', requireApproval: false },
    { key: 'lead-qualifier', name: 'Sales Agent — Qualifier', nameAr: 'وكيل التأهيل', purpose: 'Scores leads and drafts personalized outreach with evidence labels.', requireApproval: false },
    { key: 'sales-outreach', name: 'Sales Agent — Outreach Drafter', nameAr: 'وكيل صياغة التواصل', purpose: 'Drafts personalized outreach messages. Sending requires approval.', requireApproval: true },
    { key: 'marketing-agent', name: 'Marketing Agent', nameAr: 'وكيل التسويق', purpose: 'Creates briefs, posts, landing-page copy, and campaigns.', requireApproval: false },
    { key: 'proposal-agent', name: 'Proposal Agent', nameAr: 'وكيل العروض', purpose: 'Prepares proposals from approved service templates.', requireApproval: true },
    { key: 'pm-agent', name: 'Project Manager Agent', nameAr: 'وكيل إدارة المشاريع', purpose: 'Summarizes progress, blockers, and deadlines.', requireApproval: false },
    { key: 'developer-agent', name: 'Developer Agent', nameAr: 'وكيل التطوير', purpose: 'Assists with technical specifications, coding tasks, and QA checklists.', requireApproval: false },
    { key: 'qa-agent', name: 'QA Agent', nameAr: 'وكيل الجودة', purpose: 'Proposes and evaluates test cases and summarizes test evidence.', requireApproval: false },
    { key: 'support-agent', name: 'Customer Support Agent', nameAr: 'وكيل الدعم', purpose: 'Classifies tickets and drafts responses.', requireApproval: false },
    { key: 'finance-analyst', name: 'Finance Analyst Agent', nameAr: 'وكيل تحليل المالية', purpose: 'Analyzes recorded transactions and cash-flow risks.', requireApproval: false },
    { key: 'knowledge-agent', name: 'Knowledge Agent', nameAr: 'وكيل المعرفة', purpose: 'Organizes internal documentation and retrieves relevant information.', requireApproval: false },
  ];
  const agents = await Promise.all(agentDefs.map((a) =>
    prisma.agent.create({
      data: {
        organizationId: org.id, key: a.key, name: a.name, nameAr: a.nameAr, purpose: a.purpose,
        providerKey: 'z-ai-sdk', model: 'glm-4.6',
        systemPrompt: `You are ${a.name} inside Company OS for ${org.nameAr} (Ofuq Tech), a software services company selling to Egypt & Gulf. Be precise, evidence-based, bilingual (Arabic/English). Never fabricate facts. Label claims as verified, sourced, or inference.`,
        toolPermissions: a.key === 'lead-qualifier' ? ['lead:read', 'lead:update'] : a.key === 'sales-outreach' ? ['lead:read', 'draft:create'] : ['read:own-org'],
        requireApproval: a.requireApproval, enabled: true, isDemo: true,
      },
    }),
  ));

  // one example agent run (honest: template-based, provider not invoked here)
  await prisma.agentRun.create({
    data: {
      organizationId: org.id, agentId: agents[3].id, status: 'SUCCEEDED',
      input: { leadId: leads[0].id } as object,
      output: { parsed: true, note: 'seeded demo run', data: { score: 88, summary: 'High-intent restaurant POS opportunity (seeded)' } } as object,
      usage: { costUsdCents: null, note: 'usage unknown — seeded demo' } as object,
      latencyMs: 1200, startedAt: days(-3), finishedAt: days(-3),
      triggeredById: sales.id,
    },
  });

  // ── Workflows WF-01..08 ──
  const wfDefs = [
    ['WF-01', 'Prospect Import', 'استيراد العملاء المحتملين', 'CSV → validate → normalize → dedupe → save → report'],
    ['WF-02', 'AI Lead Qualification', 'التأهيل الذكي للعملاء', 'Eligible leads → research → structured score + evidence → save → notify'],
    ['WF-03', 'Inbound Lead', 'عميل وارد', 'Webhook → validate → rate-limit → dedupe → save → notify → follow-up task'],
    ['WF-04', 'Sales Follow-up', 'متابعة المبيعات', 'Due leads → consent check → draft → approval → authorized channel only'],
    ['WF-05', 'Deal Won', 'تم الفوز بالصفقة', 'Verify → client + project setup → delivery checklist → notify team'],
    ['WF-06', 'Project Deadline', 'مواعيد المشروع', 'Detect deadlines → blockers → notify owner → escalate'],
    ['WF-07', 'Invoice & Receivables', 'الفواتير والتحصيل', 'Detect overdue → review task / reminder draft → approval required'],
    ['WF-08', 'Weekly Executive Brief', 'التقرير التنفيذي الأسبوعي', 'Collect verified KPIs → summarize → draft for CEO review'],
  ];
  const workflows = await Promise.all(wfDefs.map(([key, name, nameAr, description]) =>
    prisma.workflow.create({ data: { organizationId: org.id, key, name, nameAr, description, enabled: true, isDemo: true, definition: { steps: description.split(' → ') } as object } }),
  ));
  await prisma.workflowRun.create({
    data: {
      organizationId: org.id, workflowId: workflows[0].id, trigger: 'csv-import', status: 'SUCCEEDED',
      input: { rows: 12 } as object,
      idempotencyKey: 'seed-wf01-1',
      steps: [
        { step: 'parse', status: 'ok', at: new Date(Date.now() - 6 * 86400000).toISOString() },
        { step: 'dedupe', status: 'ok', detail: '2 duplicates', at: new Date(Date.now() - 6 * 86400000).toISOString() },
        { step: 'save', status: 'ok', detail: '10 created', at: new Date(Date.now() - 6 * 86400000).toISOString() },
      ] as object[],
      startedAt: days(-6), finishedAt: days(-6),
    },
  });

  // ── Approvals ──
  await prisma.approval.create({
    data: { organizationId: org.id, type: 'OUTREACH_SEND', title: 'Outreach draft — Sahara Grille follow-up', status: 'PENDING', requestedBy: 'agent:sales-outreach',
      payload: { leadId: leads[0].id, draft: 'مرحباً أستاذ طارق، بخصوص نظام الكاشير لمطعم Sahara…' } as object, isDemo: true },
  });
  await prisma.approval.create({
    data: { organizationId: org.id, type: 'INVOICE_REMINDER', title: 'Reminder draft — Gulf Motors INV-2026-0003', status: 'PENDING', requestedBy: 'workflow:WF-07',
      payload: { invoiceId: inv3.id, number: inv3.number, clientName: 'Gulf Motors Trading' } as object, isDemo: true },
  });

  // ── Marketing content ──
  await Promise.all([
    prisma.contentItem.create({ data: { organizationId: org.id, title: 'Restaurant POS launch post (AR)', channel: 'facebook', bodyAr: 'نظام كاشير متكامل لمطاعم القاهرة…', body: 'Integrated POS for Cairo restaurants…', status: 'PUBLISHED', publishAt: days(-5), campaignId: campaigns[0].id, isDemo: true } }),
    prisma.contentItem.create({ data: { organizationId: org.id, title: 'ERP for trading companies (LinkedIn)', channel: 'linkedin', body: 'How ERP phase-1 de-risked Gulf Motors…', status: 'APPROVED', publishAt: days(2), isDemo: true } }),
    prisma.contentItem.create({ data: { organizationId: org.id, title: 'Landing page brief — Dental systems', channel: 'landing_page', bodyAr: 'صفحة هبوط لعيادات الأسنان…', status: 'DRAFT', isDemo: true } }),
    prisma.contentItem.create({ data: { organizationId: org.id, title: 'Client story: Casa Bella', channel: 'instagram', status: 'IN_REVIEW', publishAt: days(6), isDemo: true } }),
    prisma.contentItem.create({ data: { organizationId: org.id, title: 'Gulf outreach newsletter #3', channel: 'email', status: 'DRAFT', campaignId: campaigns[2].id, isDemo: true } }),
  ]);

  // ── Support tickets ──
  const t1 = await prisma.supportTicket.create({
    data: { organizationId: org.id, number: 'TCK-2026-0001', subject: 'Printer stops working after menu update', clientId: client1.id, status: 'OPEN', priority: 'HIGH', slaDueAt: days(1), isDemo: true },
  });
  await prisma.ticketMessage.create({ data: { ticketId: t1.id, authorType: 'CLIENT', authorName: 'Marco Rossi', body: 'Kitchen printer offline since yesterday menu change.' } });
  await prisma.ticketMessage.create({ data: { ticketId: t1.id, authorType: 'AI_DRAFT', authorName: 'Support Agent', body: 'Draft: نعتذر عن المشكلة — يقترح فحص إعدادات الطابعة من شاشة الإعدادات ثم إعادة تشغيلها…', internal: false } });
  const t2 = await prisma.supportTicket.create({
    data: { organizationId: org.id, number: 'TCK-2026-0002', subject: 'Request: add delivery orders report', clientId: client1.id, status: 'PENDING', priority: 'MEDIUM', slaDueAt: days(3), isDemo: true },
  });
  await prisma.ticketMessage.create({ data: { ticketId: t2.id, authorType: 'USER', authorName: 'Ali Rashed', body: 'Logged feature request → backlog for next sprint.' } });

  // ── Knowledge ──
  await Promise.all([
    prisma.knowledgeDoc.create({ data: { organizationId: org.id, title: 'Vision', category: 'STRATEGY', accessLevel: 'COMPANY', body: 'Become the leading AI-native software services studio for SMEs in Egypt & the Gulf.', isDemo: true } }),
    prisma.knowledgeDoc.create({ data: { organizationId: org.id, title: 'Mission', category: 'STRATEGY', accessLevel: 'COMPANY', body: 'Deliver measurable business systems (POS/ERP/CRM/web) with fast, honest, evidence-driven execution.', isDemo: true } }),
    prisma.knowledgeDoc.create({ data: { organizationId: org.id, title: 'SOP — Lead handoff to delivery', category: 'SOP', accessLevel: 'COMPANY', body: '1) Deal won → project created automatically. 2) PM confirms kickoff within 48h. 3) Checklist from WF-05. 4) Budget locked from deal value.', isDemo: true } }),
    prisma.knowledgeDoc.create({ data: { organizationId: org.id, title: 'Pricing — POS packages 2026', category: 'PRICING', accessLevel: 'COMPANY', body: 'Starter 80k EGP / Growth 120k EGP / Multi-branch 185k EGP. Managed retainer 30k EGP/mo.', isDemo: true } }),
    prisma.knowledgeDoc.create({ data: { organizationId: org.id, title: 'Prompt library — qualification', category: 'PROMPT', accessLevel: 'COMPANY', body: 'Standard JSON schema for lead qualification: {score, summary, evidence[]}. Labels: verified/sourced/inference.', isDemo: true } }),
  ]);

  // ── Goals (current quarter) ──
  const qPeriod = `${new Date().getFullYear()}-Q${Math.floor(new Date().getMonth() / 3) + 1}`;
  await Promise.all([
    prisma.goal.create({ data: { organizationId: org.id, title: 'Revenue received', metric: 'REVENUE_RECEIVED', targetMinor: P(300000), currency: 'EGP', period: qPeriod, isDemo: true } }),
    prisma.goal.create({ data: { organizationId: org.id, title: 'Qualified leads', metric: 'QUALIFIED_LEADS', targetCount: 20, period: qPeriod, isDemo: true } }),
    prisma.goal.create({ data: { organizationId: org.id, title: 'Deals won', metric: 'DEALS_WON', targetCount: 5, period: qPeriod, isDemo: true } }),
  ]);
  await prisma.decision.create({ data: { organizationId: org.id, title: 'Focus on restaurant vertical in Q4', context: '3 restaurant deals in pipeline, highest win rate.', rationale: 'POS + inventory is our fastest, most repeatable delivery.', followUp: 'Review in weekly business review.', decidedById: ceo.id, isDemo: true } });
  await prisma.decision.create({ data: { organizationId: org.id, title: 'Hold Gulf outbound until consent flows audited', context: 'WF-04 currently blocked by design.', rationale: 'Legal/consent review must pass before bulk outreach.', followUp: 'Audit suppression + opt-in records.', decidedById: ceo.id, isDemo: true } });

  // ── Integrations (honest states) ──
  await Promise.all([
    { key: 'AI_PROVIDER', name: 'AI Provider (z-ai-sdk)', status: 'CONNECTED', configHint: 'Server-side SDK available in sandbox. Cost tracking: unknown usage.' },
    { key: 'EMAIL', name: 'Email (SMTP)', status: 'DISCONNECTED', configHint: 'Set SMTP_URL to enable sending. Outbound blocked until configured.' },
    { key: 'WHATSAPP', name: 'WhatsApp Business API', status: 'DISCONNECTED', configHint: 'Requires approved WABA + templates. Blocked until configured.' },
    { key: 'CALENDAR', name: 'Calendar sync', status: 'DISCONNECTED', configHint: 'Connect Google Calendar OAuth.' },
    { key: 'PAYMENTS', name: 'Payment gateway', status: 'DISCONNECTED', configHint: 'Payments are recorded manually until a gateway is connected.' },
    { key: 'N8N', name: 'n8n', status: 'DISCONNECTED', configHint: 'Set N8N_BASE_URL + key for external orchestrations.' },
    { key: 'ANALYTICS', name: 'Analytics', status: 'DISCONNECTED', configHint: 'Optional. For campaign attribution.' },
  ].map((i) => prisma.integration.create({ data: { ...i, organizationId: org.id, status: i.status, configHint: i.configHint } })));

  // ── Suppression list ──
  await prisma.suppressionList.create({ data: { organizationId: org.id, email: 'mostafa@greenvalley.eg', reason: 'Client request — do not contact' } });

  // ── Notifications for CEO ──
  await prisma.notification.createMany({
    data: [
      { organizationId: org.id, userId: ceo.id, title: 'Outreach approval needed', body: 'Sales Agent drafted a follow-up for Sahara Grille.', link: '#/ai-team/approvals' },
      { organizationId: org.id, userId: ceo.id, title: 'Weekly brief ready', body: 'WF-08 draft is pending your review.', link: '#/ceo/reports' },
      { organizationId: org.id, userId: ceo.id, title: 'Task blocked', body: 'Training material blocked — waiting on client menu list.', link: '#/projects' },
    ],
  });

  console.log('✅ Seed complete.');
  console.log(`   Org: ${org.name} (${org.id}) isDemo=true`);
  console.log(`   Login: ceo@ofuq.dev / ${DEMO_PASSWORD}  (all users share this password)`);
  console.log(`   Users: ${Object.keys(users).length}, Leads: ${leads.length}, Deals: ${deals.length}, Invoices: 3, Payments: 2, Agents: ${agents.length}, Workflows: 8`);
}

main()
  .catch((e) => { console.error('❌ Seed failed:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());
