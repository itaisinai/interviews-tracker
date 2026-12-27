import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build, preview } from "vite";

export const fixtureTime = new Date("2026-01-07T12:00:00Z");
const ownerEmail = "fixture@example.test";

function opportunity(slug, name, roleTitle, status) {
  return {
    id: slug,
    slug,
    ownerEmail,
    company: { id: `company-${slug}`, slug, name, ownerEmail, domains: [] },
    roleTitle,
    status,
    pipelineType: "ACTIVE_PROCESS",
    updatedAt: fixtureTime.toISOString(),
    interactions: [],
    contacts: [],
    documents: [],
    domains: [],
    tasks: [],
  };
}

function interaction(slug, day, hour, type, jobOpportunity) {
  return {
    slug,
    id: slug,
    date: new Date(Date.UTC(2026, 0, day, hour)).toISOString(),
    ownerEmail,
    type,
    status: "SCHEDULED",
    personName: "Avery Example",
    jobOpportunity: { ...jobOpportunity, interactions: [] },
  };
}

export function fixtureResponses() {
  const lumen = opportunity("lumenfold", "Lumenfold", "Platform Engineer", "TECHNICAL_SCHEDULED");
  const pollen = opportunity("pollen-quay", "Pollen Quay", "Product Designer", "PHONE_SCHEDULED");
  const earlyInterview = interaction("round-one", 8, 10, "Technical Interview", lumen);
  const laterInterview = interaction("round-two", 9, 10, "Interview", pollen);
  const priorInterview = interaction("prior-round", 6, 10, "Interview", pollen);
  const earlyCall = interaction("early-call", 7, 16, "Phone Call", lumen);
  lumen.interactions = [earlyInterview, earlyCall];
  pollen.interactions = [priorInterview, laterInterview];
  const companyRows = [lumen, pollen].map((item) => ({
    ...item.company,
    websiteUrl: item === lumen ? "https://www.lumenfold.com/about" : null,
    domains: item === lumen ? ["Fintech", "old-lumenfold.com"] : ["Design", "pollenquay.com"],
    rolesCount: 1,
    interactionsCount: item.interactions.length,
    activeProcesses: 1,
    potentialOpportunities: 0,
    updatedAt: item.updatedAt,
  }));

  const companyDetail = {
    ...companyRows[0],
    domains: companyRows[0].domains.map((label) => ({ domain: { label } })),
    opportunities: [lumen],
    interactions: lumen.interactions,
    people: [],
  };

  return new Map([
    ["/api/opportunities", [lumen, pollen]],
    ["/api/opportunities/list", [lumen, pollen]],
    ["/api/opportunities/lumenfold", lumen],
    ["/api/opportunities/pollen-quay", pollen],
    ["/api/opportunities/lumenfold/contacts", []],
    ["/api/opportunities/lumenfold/gmail/search", { candidates: [] }],
    ["/api/opportunities/lumenfold/gmail/message-states", { removedEmails: [], pickedEmails: [], ignoredEmails: [] }],
    ["/api/interactions/round-one/emails", []],
    ["/api/interactions", [laterInterview, priorInterview, earlyCall, earlyInterview]],
    ["/api/companies", companyRows],
    ["/api/companies/list", companyRows],
    ["/api/companies/lumenfold", companyDetail],
    ["/api/companies/company-lumenfold", companyDetail],
    ["/api/dashboard", {
      counts: { activeProcesses: 2, potential: 0, upcomingInteractions: 3 },
      upcomingInteractions: [earlyCall, earlyInterview, laterInterview],
      activeProcesses: [lumen, pollen],
      advancedStatusOpportunities: [lumen],
      needingFollowUp: [],
    }],
    ["/api/notifications", []],
    ["/api/notifications/unread-count", { count: 0 }],
    ["/api/jobs/saved-searches", []],
    ["/api/gmail/status", { configured: false, connected: false }],
    ["/api/gmail/ignored-messages", { ignoredMessages: [] }],
    ["/api/options", {
      domains: [], companySizes: [], companyStages: [], workModels: [], interactionTypes: [], interviewStages: [],
    }],
  ]);
}

export async function startWorkspaceFixture() {
  const output = await mkdtemp(join(tmpdir(), "interview-workspace-test-"));
  const configFile = resolve("apps/web/vite.config.ts");
  const responses = fixtureResponses();
  try {
    await build({
      configFile,
      envDir: false,
      logLevel: "error",
      define: {
        "import.meta.env.VITE_DEV_MODE_BYPASS_AUTH": JSON.stringify("true"),
        "import.meta.env.VITE_DEV_MODE_USER_EMAIL": JSON.stringify("fixture@example.test"),
        "import.meta.env.VITE_API_BASE_URL": JSON.stringify("/api"),
        "import.meta.env.VITE_LOGO_DEV_PUBLISHABLE_KEY": JSON.stringify("pk_fixture"),
      },
      build: { outDir: output },
    });

    const server = await preview({
      configFile,
      envDir: false,
      logLevel: "error",
      build: { outDir: output },
      preview: { host: "127.0.0.1", port: 0, strictPort: true, proxy: {} },
      plugins: [{
        name: "workspace-test-fixtures",
        configurePreviewServer({ middlewares }) {
          middlewares.use((request, response, next) => {
            const { pathname } = new URL(request.url, "http://localhost");
            if (!pathname.startsWith("/api/")) return next();
            const supported = request.method === "GET" && responses.has(pathname);
            response.writeHead(supported ? 200 : 404, { "Content-Type": "application/json" });
            response.end(JSON.stringify(supported ? responses.get(pathname) : { message: "Unhandled fixture request" }));
          });
        },
      }],
    });
    return {
      origin: `http://127.0.0.1:${server.httpServer.address().port}`,
      async close() {
        await server.close();
        await rm(output, { recursive: true, force: true });
      },
    };
  } catch (error) {
    await rm(output, { recursive: true, force: true });
    throw error;
  }
}
