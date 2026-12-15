// Tool definitions (Gemini function declarations) + their server-side executors.
// The customer agent reads products from the shop's own website and cannot take
// orders. The owner assistant reads the POS database.
import { Type } from "@google/genai";
import type { AgentTool } from "@/lib/agent/run";
import { agentSearchCatalog } from "@/lib/catalog";
import { WEBSITE_CATEGORIES, searchWebsite, websiteProductsByBudget, getWebsiteProduct } from "@/lib/website-catalog";
import { businessSummary, lowStock, deadStock, topProducts } from "@/lib/agent/metrics";
import { getSourcingSettings, calculateSourcingPrice, listSourcingRequests, searchLinks } from "@/lib/sourcing";
import { searchReport } from "@/lib/search-log";

// ── POS catalog (owner assistant) ─────────────────────────────────────────────

const searchCatalog: AgentTool = {
  declaration: {
    name: "search_catalog",
    description:
      "Search the published online store for products by name, brand, model, category, or SKU. " +
      "Returns products with their variants, live stock, and price. Use this to answer " +
      "availability, colour, and price questions. Always search before quoting a price or stock.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "What the customer is looking for, e.g. 'Vivo X300 Pro cover' or 'iPhone 16 case'.",
        },
        limit: { type: Type.INTEGER, description: "Max products to return (default 8)." },
      },
      required: ["query"],
    },
  },
  run: async (args) =>
    agentSearchCatalog(String(args.query ?? ""), { limit: Number(args.limit) || undefined }),
};

// ── Customer tools (products come from the website) ───────────────────────────

const CATEGORY_PARAM = {
  type: Type.STRING,
  enum: WEBSITE_CATEGORIES,
  description: "Optional website category.",
};

const searchWebsiteTool: AgentTool = {
  declaration: {
    name: "search_catalog",
    description:
      "Search the shop's website for products by name, brand, or model. Returns price, availability, " +
      "condition and product link. Always search before quoting a price or stock.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "What the customer is looking for, e.g. 'Vivo X300 Pro cover' or 'iPhone 15'.",
        },
        category: CATEGORY_PARAM,
        limit: { type: Type.INTEGER, description: "Max products to return (default 8)." },
      },
      required: ["query"],
    },
  },
  run: async (args) =>
    searchWebsite(String(args.query ?? ""), {
      category: args.category ? String(args.category) : undefined,
      limit: Number(args.limit) || undefined,
    }),
};

const getProduct: AgentTool = {
  declaration: {
    name: "get_product",
    description:
      "Get one website product's details by its slug (from search_catalog or suggest_by_budget): colour, " +
      "storage, condition, battery health, what is in the box, warranty, and each option's price and stock.",
    parameters: {
      type: Type.OBJECT,
      properties: { slug: { type: Type.STRING, description: "The product slug." } },
      required: ["slug"],
    },
  },
  run: async (args) => (await getWebsiteProduct(String(args.slug ?? ""))) ?? { error: "No such product on the website." },
};

const suggestByBudget: AgentTool = {
  declaration: {
    name: "suggest_by_budget",
    description:
      "Recommend website products within the customer's budget (price in BDT taka). Use when a customer " +
      "gives a budget, e.g. '10000 takar moddhe phone', 'cover under 500', 'bajet 2000'.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        maxPrice: { type: Type.NUMBER, description: "Maximum budget in BDT taka." },
        minPrice: { type: Type.NUMBER, description: "Optional minimum price in taka." },
        category: CATEGORY_PARAM,
        keyword: { type: Type.STRING, description: "Optional brand or model, e.g. 'Samsung'." },
      },
      required: ["maxPrice"],
    },
  },
  run: async (args) =>
    websiteProductsByBudget({
      maxPrice: Number(args.maxPrice) || 0,
      minPrice: args.minPrice != null ? Number(args.minPrice) : undefined,
      category: args.category ? String(args.category) : undefined,
      keyword: args.keyword ? String(args.keyword) : undefined,
    }),
};

const requestHuman: AgentTool = {
  declaration: {
    name: "request_human",
    description:
      "Hand the conversation over to a human staff member when you cannot help, the customer asks " +
      "for a person, or the request is a complaint/negotiation beyond stock and orders.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        reason: { type: Type.STRING, description: "Short reason for the handoff." },
      },
      required: ["reason"],
    },
  },
  // Handoff delivery (owner notification) is wired up with the messaging
  // channels. For now, acknowledge so the agent tells the customer politely.
  run: async (args) => ({
    ok: true,
    handedOff: true,
    reason: String(args.reason ?? ""),
    message: "A staff member will follow up with the customer shortly.",
  }),
};

export const customerTools: AgentTool[] = [
  searchWebsiteTool,
  suggestByBudget,
  getProduct,
  requestHuman,
];

// ── Owner tools ───────────────────────────────────────────────────────────────

const businessSummaryTool: AgentTool = {
  declaration: {
    name: "business_summary",
    description:
      "Get today's and this month's sales: order count, revenue, amount paid, amount due, and gross " +
      "profit (all in BDT). Use for 'how are sales today', 'today's profit', etc.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  run: async () => businessSummary(),
};

const lowStockTool: AgentTool = {
  declaration: {
    name: "low_stock",
    description: "List product variants at or below their reorder level (need restocking).",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  run: async () => lowStock(),
};

const deadStockTool: AgentTool = {
  declaration: {
    name: "dead_stock",
    description:
      "List in-stock variants that have NOT sold in the last N days (dead stock / not selling).",
    parameters: {
      type: Type.OBJECT,
      properties: { days: { type: Type.INTEGER, description: "Look-back window in days (default 30)." } },
    },
  },
  run: async (args) => deadStock(Number(args.days) || 30),
};

const topProductsTool: AgentTool = {
  declaration: {
    name: "top_products",
    description: "List the best-selling variants (by units sold) over the last N days.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        days: { type: Type.INTEGER, description: "Look-back window in days (default 30)." },
        limit: { type: Type.INTEGER, description: "How many to return (default 10)." },
      },
    },
  },
  run: async (args) => topProducts(Number(args.days) || 30, Number(args.limit) || 10),
};

const sourcingQuoteTool: AgentTool = {
  declaration: {
    name: "sourcing_quote",
    description:
      "Calculate the customer price for an item sourced from Taobao / Pinduoduo / 1688, given its price " +
      "in Chinese Yuan (RMB / ¥). Applies the shop's exchange rate + flat shipping + flat profit, then " +
      "rounds UP to a clean number. Use when the owner says e.g. 'cover is 15 yuan, what do I charge?'. " +
      "Always tell the owner the finalPrice (the rounded number), not the raw total.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        rmb: { type: Type.NUMBER, description: "The Taobao/PDD/1688 price in Chinese Yuan (RMB / ¥)." },
        shipping: { type: Type.NUMBER, description: "Optional: override the flat shipping fee (৳) for this item." },
        profit: { type: Type.NUMBER, description: "Optional: override the flat profit (৳) for this item." },
      },
      required: ["rmb"],
    },
  },
  run: async (args) => {
    const rmb = Number(args.rmb);
    if (!Number.isFinite(rmb) || rmb <= 0) return { error: "Enter a valid Yuan (RMB) price." };
    const s = await getSourcingSettings();
    return calculateSourcingPrice(rmb, s, {
      shipping: args.shipping != null ? Number(args.shipping) : undefined,
      profit: args.profit != null ? Number(args.profit) : undefined,
    });
  },
};

const sourcingRequestsTool: AgentTool = {
  declaration: {
    name: "list_sourcing_requests",
    description:
      "List recent customer photo sourcing requests (covers/accessories customers asked the AI to find " +
      "on Taobao/Pinduoduo). Each includes the image analysis, Chinese + English search keywords, and " +
      "ready-to-tap Taobao/1688/Pinduoduo search links. Use when the owner asks about pending sourcing " +
      "or wants what to search for.",
    parameters: {
      type: Type.OBJECT,
      properties: { limit: { type: Type.INTEGER, description: "How many recent requests (default 10)." } },
    },
  },
  run: async (args) => {
    const reqs = await listSourcingRequests(Number(args.limit) || 10);
    return reqs.map((r) => ({
      when: new Date(r.createdAt).toISOString(),
      channel: r.channel,
      customer: r.customerName || r.externalId,
      phoneModel: r.phoneModel || "(unknown)",
      description: r.description,
      keywordsChinese: r.keywordsChinese,
      keywordsEnglish: r.keywordsEnglish,
      searchLinks: searchLinks(r.keywordsChinese || r.keywordsEnglish),
      photoUrl: r.photoUrl,
      status: r.status,
    }));
  },
};

const searchReportTool: AgentTool = {
  declaration: {
    name: "search_report",
    description:
      "Report what customers searched for on the website store — the top searches AND, most importantly, " +
      "searches that returned NO results (unmet demand: what people want that you don't stock/publish). " +
      "Use for 'what are people searching', 'what's in demand', 'today's searches', 'what should I stock'.",
    parameters: {
      type: Type.OBJECT,
      properties: { days: { type: Type.INTEGER, description: "Look-back window in days (default 1 = last 24h). Use 7 for the week, 30 for the month." } },
    },
  },
  run: async (args) => searchReport(Math.max(1, Number(args.days) || 1)),
};

export const ownerTools: AgentTool[] = [
  businessSummaryTool,
  lowStockTool,
  deadStockTool,
  topProductsTool,
  sourcingQuoteTool,
  sourcingRequestsTool,
  searchReportTool,
  searchCatalog, // owners can also look up stock/price
];
