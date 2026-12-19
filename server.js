
const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const dotenv = require("dotenv");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

const config = {
  groqKey: (process.env.GROQ_API_KEY || "").trim(),
  groqModel: (process.env.GROQ_MODEL || "llama-3.3-70b-versatile").trim(),
  groqVisionModel: (process.env.GROQ_VISION_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct").trim(),
  pollinationsKey: (process.env.POLLINATIONS_API_KEY || "").trim(),
  pollinationsTextModel: (process.env.POLLINATIONS_TEXT_MODEL || "openai/gpt-5.4-nano").trim(),
};

const providerHealth = {
  groq: config.groqKey ? "untested" : "missing",
  pollinations: config.pollinationsKey ? "untested" : "missing",
};

const publicDir = path.join(__dirname, "public");
const uploadDir = path.join(__dirname, "uploads");
const templatePath = path.join(publicDir, "invoice-template.jpg");

if (!fs.existsSync(publicDir)) {
  throw new Error("The public folder is missing.");
}

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const safe =
      Date.now() +
      "-" +
      file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");

    cb(null, safe);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 8 * 1024 * 1024,
    files: 5,
  },
});

app.use(express.json({ limit: "4mb" }));

app.use(
  express.static(publicDir, {
    setHeaders: (res, filePath) => {
      if (/\.(html|js|css)$/i.test(filePath)) {
        res.setHeader(
          "Cache-Control",
          "no-store, no-cache, must-revalidate"
        );
      }
    },
  })
);

app.use("/uploads", express.static(uploadDir));

function getMime(filePath) {
  const ext = path.extname(filePath).toLowerCase();

  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";

  return "image/jpeg";
}

function fileToDataUrl(filePath) {
  const data = fs.readFileSync(filePath);

  return `data:${getMime(filePath)};base64,${data.toString("base64")}`;
}

function cleanupFiles(files) {
  for (const f of files || []) {
    try {
      fs.unlinkSync(f.path);
    } catch (_) {}
  }
}

function formattedToday() {
  const d = new Date();
  const day = d.getDate();

  const suffix =
    day % 10 === 1 && day !== 11
      ? "st"
      : day % 10 === 2 && day !== 12
      ? "nd"
      : day % 10 === 3 && day !== 13
      ? "rd"
      : "th";

  const months = [
    "January", "February", "March", "April",
    "May", "June", "July", "August",
    "September", "October", "November", "December"
  ];

  return `${day}${suffix} ${months[d.getMonth()]}, ${d.getFullYear()}`;
}

const KINETIX_REFERENCE_STYLE = {
  preset: "kinetix",
  brandShort: "KX",
  companyName: "Kinetix",
  companyTagline: "ROBOTICS & HARDWARE",
  companyAddress: "House no. 1231, Sector 33C,\nChandigarh - 160020",
  companyInstagram: "@kinetix_robotics",
  companyPhone: "+91-9988555095",
  footerCenter: "KINETIX • KX",
  primaryColor: "#152535",
  accentColor: "#cce64d",
  cardTint: "#eef2f6",
  currency: "INR",
};

let customReferenceStyle = null;

const CHAT_SYSTEM_PROMPT = `You are NEO, a conversational AI assistant for an Invoice & Product Poster Studio.
You MUST return ONLY valid JSON (no markdown code fences around the JSON).

Your response schema:
{
  "action": "invoice" | "poster" | "chat",
  "reply": "A helpful, concise conversational reply to the user formatted in Markdown (**bold**, *italics*, bullet lists).",
  "result": null | {
    "mode": "invoice" | "poster",
    "document": { ... }
  }
}

IMPORTANT PURPOSE & TEMPLATE RULES:
1. If a company reference template is active, it is a VISUAL & STRUCTURAL REFERENCE ONLY — never copy sample customer data ("Soumesh Kar", "KX-003", sample items) unless asked. Always use the user's requested values, or invent fresh realistic customer/order details when asked to create a complete invoice.
2. When Kinetix reference is active and the user does not specify sender details, use sender defaults: companyName="Kinetix", companyTagline="ROBOTICS & HARDWARE", companyAddress="House no. 1231, Sector 33C, Chandigarh - 160020", companyInstagram="@kinetix_robotics", companyPhone="+91-9988555095", currency="INR".
3. FORMATTING MATTERS! Respect and preserve user formatting:
   - CRITICAL: NEVER strip **bold**, *italic*, or __underline__ markers from ANY user text! Keep the exact Markdown syntax inside JSON string values for items[].description, billTo.name, notes, noteLine2, and poster copy. Example: if the user writes "3x **Custom PCB**" or "2x *Servo Kit*" or "Note: **Priority** *handle carefully*", then items[0].description MUST literally be "**Custom PCB**", items[1].description MUST literally be "*Servo Kit*", and notes MUST literally be "**Priority** *handle carefully*".
   - Preserve inline Markdown (**bold**, *italic*, __underline__, line breaks, bullet lines starting with "- ") inside item descriptions, notes, noteLine2, paymentMode, customer/company names, and poster copy.
   - If the user asks to style fields (e.g., "make the note italic", "make customer name bold", "underline payment mode", "highlight status"), reflect it in "formatting":
     "formatting": {
       "boldFields": [string],
       "italicFields": [string],
       "underlineFields": [string],
       "accentColor": string
     }
4. CONVERSATIONAL EDITS: If a currentDocument is provided and the user asks to modify/tweak it, keep all unchanged fields from currentDocument and apply ONLY the requested updates, recalculating totals accurately.

INVOICE SCHEMA:
"result": {
  "mode": "invoice",
  "document": {
    "brandName": "KINETIX",
    "brandShort": "KX",
    "companyName": string,
    "companyTagline": string,
    "companyAddress": string,
    "companyEmail": string,
    "companyInstagram": string,
    "companyPhone": string,
    "billTo": {
      "name": string,
      "address": string,
      "addressLine1": string,
      "addressLine2": string,
      "email": string,
      "phone": string,
      "phone1": string,
      "phone2": string
    },
    "invoiceNumber": string,
    "invoiceDate": string,
    "dueDate": string,
    "status": string,
    "currency": string,
    "items": [
      { "description": string, "quantity": number, "unitPrice": number, "amount": number }
    ],
    "notes": string,
    "noteLine2": string,
    "paymentTerms": string,
    "paymentMode": string,
    "subtotal": number,
    "taxPercent": number,
    "discount": number,
    "shipping": number,
    "total": number,
    "formatting": {
      "boldFields": [string],
      "italicFields": [string],
      "underlineFields": [string],
      "accentColor": string
    }
  }
}

POSTER SCHEMA:
"result": {
  "mode": "poster",
  "document": {
    "brandName": string,
    "headline": string,
    "subheadline": string,
    "productName": string,
    "description": string,
    "price": string,
    "offer": string,
    "features": [string],
    "cta": string,
    "contact": string,
    "website": string,
    "theme": "modern" | "bold" | "minimal" | "luxury",
    "accentColor": string,
    "formatting": {
      "boldFields": [string],
      "italicFields": [string],
      "underlineFields": [string]
    }
  }
}

Rules for math:
- quantity defaults to 1 if omitted.
- amount = round(quantity * unitPrice, 2).
- subtotal = sum of item amounts.
- taxAmount = subtotal * (taxPercent / 100).
- total = subtotal - discount + taxAmount + shipping.
- Keep all keys present (empty string or 0 or [] when unused).`;

async function callGroq(messages, { hasImages = false, jsonMode = true } = {}) {
  if (!config.groqKey) {
    throw new Error("GROQ_API_KEY missing");
  }

  const candidates = hasImages
    ? [
        config.groqVisionModel,
        "meta-llama/llama-4-scout-17b-16e-instruct",
        "meta-llama/llama-4-maverick-17b-128e-instruct"
      ]
    : [
        config.groqModel,
        "llama-3.3-70b-versatile",
        "openai/gpt-oss-20b",
        "llama-3.1-8b-instant"
      ];

  const models = [...new Set(candidates.filter(Boolean))];
  let lastErr = "Groq failed";

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);

    try {
      const body = {
        model,
        messages,
        temperature: 0.25,
        max_tokens: 2200
      };

      if (jsonMode) {
        body.response_format = { type: "json_object" };
      }

      const res = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${config.groqKey}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify(body),
          signal: controller.signal
        }
      );

      const raw = await res.text();

      if (!res.ok) {
        let msg = raw;

        try {
          msg = JSON.parse(raw).error?.message || msg;
        } catch (_) {}

        lastErr = `Groq (${model}): ${msg}`;

        if (res.status === 401) {
          providerHealth.groq = "invalid_key";
          throw new Error("Groq API key is invalid or expired");
        }

        if (
          res.status === 400 ||
          res.status === 404 ||
          /model|decommission|not found/i.test(msg)
        ) {
          continue;
        }

        throw new Error(lastErr);
      }

      const parsed = JSON.parse(raw);
      providerHealth.groq = "ok";

      return {
        provider: "groq",
        model,
        content: parsed.choices?.[0]?.message?.content || ""
      };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(lastErr);
}

async function callPollinationsText(
  messages,
  { hasImages = false, jsonMode = true } = {}
) {
  if (
    config.pollinationsKey &&
    providerHealth.pollinations !== "no_balance"
  ) {
    const models = hasImages
      ? [
          config.pollinationsTextModel,
          "openai/gpt-5.4-mini",
          "openai/gpt-5.4-nano"
        ]
      : [
          config.pollinationsTextModel,
          "openai/gpt-5.4-nano",
          "deepseek/deepseek-v4.1-flash-1017"
        ];

    for (const model of [...new Set(models.filter(Boolean))]) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 18000);

      try {
        const body = {
          model,
          messages,
          temperature: 0.25,
          max_tokens: 2200
        };

        if (jsonMode) {
          body.response_format = { type: "json_object" };
        }

        const res = await fetch(
          "https://gen.pollinations.ai/v1/chat/completions",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${config.pollinationsKey}`,
              "Content-Type": "application/json"
            },
            body: JSON.stringify(body),
            signal: controller.signal
          }
        );

        const raw = await res.text();

        if (!res.ok) {
          let msg = raw;
          let code = "";

          try {
            const j = JSON.parse(raw);
            msg = j.error?.message || msg;
            code = j.error?.code || j.code || "";
          } catch (_) {}

          if (
            res.status === 402 ||
            /balance|insufficient|pollen/i.test(code + msg)
          ) {
            providerHealth.pollinations = "no_balance";
            break;
          }

          if (res.status === 401 || res.status === 403) {
            providerHealth.pollinations = "invalid_key";
            break;
          }

          continue;
        }

        const data = JSON.parse(raw);
        providerHealth.pollinations = "ok";

        return {
          provider: "pollinations",
          model,
          content: data.choices?.[0]?.message?.content || ""
        };
      } finally {
        clearTimeout(timer);
      }
    }
  }

  if (!hasImages) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);

    try {
      const flattened = messages
        .map((m) => {
          const txt =
            typeof m.content === "string"
              ? m.content
              : Array.isArray(m.content)
              ? m.content
                  .filter((c) => c.type === "text")
                  .map((c) => c.text)
                  .join("\n")
              : "";

          return `${m.role.toUpperCase()}: ${txt}`;
        })
        .join("\n\n");

      const res = await fetch("https://text.pollinations.ai/openai", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "openai",
          messages: [
            {
              role: "user",
              content: flattened
            }
          ]
        }),
        signal: controller.signal
      });

      if (res.ok) {
        const data = await res.json();
        const content = data.choices?.[0]?.message?.content || "";

        if (
          content &&
          !/complete a quest|top up|free limit reached/i.test(content)
        ) {
          return {
            provider: "pollinations-free",
            model: data.model || "pollinations-openai",
            content
          };
        }
      }
    } catch (_) {
      // Continue to the fallback error.
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error("No external LLM provider available");
}

async function callAIWithFallback(messages, opts = {}) {
  const errors = [];

  if (config.groqKey && providerHealth.groq !== "invalid_key") {
    try {
      return await callGroq(messages, opts);
    } catch (e) {
      errors.push(e.message);
    }
  }

  try {
    return await callPollinationsText(messages, opts);
  } catch (e) {
    errors.push(e.message);
  }

  const err = new Error(
    errors.join(" | ") || "AI providers unavailable"
  );

  err.allProvidersFailed = true;
  throw err;
}

function parseJsonSafe(raw) {
  if (!raw) return null;

  try {
    return JSON.parse(raw);
  } catch (_) {}

  const stripped = String(raw)
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();

  try {
    return JSON.parse(stripped);
  } catch (_) {}

  const match = stripped.match(/\{[\s\S]*\}/);

  if (match) {
    try {
      return JSON.parse(match[0]);
    } catch (_) {}
  }

  return null;
}

function parseMoneyNum(val) {
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : 0;
  }

  const cleaned = String(val ?? "")
    .replace(/[₹$€£,\s]/g, "")
    .replace(/^(?:INR|USD|EUR|GBP|Rs\.?)/i, "");

  const n = Number(cleaned);

  return Number.isFinite(n) ? n : 0;
}

function normalizeInvoiceDoc(doc, useReference = true) {
  const ref = customReferenceStyle || KINETIX_REFERENCE_STYLE;
  const d = doc ? { ...doc } : {};

  d.brandName =
    d.brandName ||
    (useReference ? ref.companyName.toUpperCase() : "NEO");

  d.brandShort =
    d.brandShort ||
    (useReference ? ref.brandShort : (d.brandName || "N").slice(0, 2).toUpperCase());

  d.companyName =
    d.companyName || (useReference ? ref.companyName : "NEO Studio");

  d.companyTagline =
    d.companyTagline !== undefined
      ? d.companyTagline
      : useReference
      ? ref.companyTagline
      : "";

  d.companyAddress =
    d.companyAddress || (useReference ? ref.companyAddress : "");

  d.companyInstagram =
    d.companyInstagram !== undefined
      ? d.companyInstagram
      : useReference
      ? ref.companyInstagram
      : "";

  d.companyPhone =
    d.companyPhone || (useReference ? ref.companyPhone : "");

  d.companyEmail = d.companyEmail || "";

  const bt =
    d.billTo && typeof d.billTo === "object"
      ? { ...d.billTo }
      : {};

  bt.name = bt.name || bt.companyName || "";
  bt.addressLine1 = bt.addressLine1 || "";
  bt.addressLine2 = bt.addressLine2 || "";

  bt.address =
    bt.address ||
    [bt.addressLine1, bt.addressLine2].filter(Boolean).join(", ");

  bt.phone1 = bt.phone1 || "";
  bt.phone2 = bt.phone2 || "";

  bt.phone =
    bt.phone ||
    [bt.phone1, bt.phone2].filter(Boolean).join(", ");

  bt.email = bt.email || "";
  d.billTo = bt;

  d.invoiceNumber = String(
    d.invoiceNumber || `KX-${Math.floor(100 + Math.random() * 899)}`
  ).replace(/^\[|\]$/g, "");

  d.invoiceDate = d.invoiceDate || formattedToday();
  d.dueDate = d.dueDate || "";
  d.status = (d.status || "PREPAID").toUpperCase();

  d.currency = (
    d.currency || (useReference ? ref.currency : "INR")
  ).toUpperCase();

  d.paymentMode = d.paymentMode || d.paymentTerms || "Prepaid";
  d.paymentTerms = d.paymentTerms || d.paymentMode || "";
  d.notes = d.notes || "";

  d.noteLine2 =
    d.noteLine2 !== undefined
      ? d.noteLine2
      : useReference && !d.notes.toLowerCase().includes("thank you")
      ? `Thank you for ordering from ${d.companyName}.`
      : "";

  const items = Array.isArray(d.items) ? d.items : [];

  d.items = items.map((it) => {
    const qtyRaw = parseMoneyNum(it.quantity);
    const quantity = qtyRaw > 0 ? qtyRaw : 1;
    const unitPrice = Math.max(0, parseMoneyNum(it.unitPrice));

    const amount = Math.round(
      (quantity * unitPrice + Number.EPSILON) * 100
    ) / 100;

    return {
      description: String(it.description || "Item").trim(),
      quantity,
      unitPrice,
      amount
    };
  });

  d.subtotal = Math.round(
    (
      d.items.reduce((s, it) => s + it.amount, 0) +
      Number.EPSILON
    ) * 100
  ) / 100;

  d.taxPercent = Math.max(0, parseMoneyNum(d.taxPercent));
  d.discount = Math.abs(parseMoneyNum(d.discount));
  d.shipping = Math.abs(parseMoneyNum(d.shipping));

  const taxAmt = d.subtotal * (d.taxPercent / 100);

  d.total = Math.round(
    (
      d.subtotal -
      d.discount +
      taxAmt +
      d.shipping +
      Number.EPSILON
    ) * 100
  ) / 100;

  const fmt =
    d.formatting && typeof d.formatting === "object"
      ? d.formatting
      : {};

  d.formatting = {
    boldFields: Array.isArray(fmt.boldFields) ? fmt.boldFields : [],
    italicFields: Array.isArray(fmt.italicFields) ? fmt.italicFields : [],
    underlineFields: Array.isArray(fmt.underlineFields)
      ? fmt.underlineFields
      : [],
    accentColor: fmt.accentColor || ""
  };

  return d;
}

function detectCurrency(text) {
  if (/\$|usd/i.test(text)) return "USD";
  if (/€|eur/i.test(text)) return "EUR";
  if (/£|gbp/i.test(text)) return "GBP";
  if (/₹|rs\.?|inr/i.test(text)) return "INR";

  return "";
}

function extractFormattingDirectives(prompt, existingFmt) {
  const fmt = {
    boldFields: [...(existingFmt?.boldFields || [])],
    italicFields: [...(existingFmt?.italicFields || [])],
    underlineFields: [...(existingFmt?.underlineFields || [])],
    accentColor: existingFmt?.accentColor || ""
  };

  const fieldMap = [
    { re: /\b(order\s*note|notes?|remark|comment)s?\b/i, key: "notes" },
    { re: /\b(thank\s*you|note\s*line\s*2|subnote)\b/i, key: "noteLine2" },
    { re: /\b(customer(\s*name)?|bill\s*to|client(\s*name)?|recipient)\b/i, key: "customerName" },
    { re: /\b(company(\s*name)?|sender|brand)\b/i, key: "companyName" },
    { re: /\b(item|items|description|product)s?\b/i, key: "itemDescription" },
    { re: /\b(payment\s*mode|payment\s*terms|payment)\b/i, key: "paymentMode" },
    { re: /\b(total|grand\s*total)\b/i, key: "total" },
    { re: /\b(status|badge)\b/i, key: "status" },
    { re: /\b(invoice\s*(no|number))\b/i, key: "invoiceNumber" }
  ];

  const clauses = prompt.split(/[.;\n]+/);

  for (const clause of clauses) {
    const wantsBold = /\b(bold|strong|heavy)\b/i.test(clause);
    const wantsItalic = /\b(italic|italics|slanted|emphasize)\b/i.test(clause);
    const wantsUnderline = /\b(underline|underlined)\b/i.test(clause);
    const wantsReset = /\b(unbold|remove\s*bold|not\s*bold|plain|normal)\b/i.test(clause);

    if (!wantsBold && !wantsItalic && !wantsUnderline && !wantsReset) {
      continue;
    }

    for (const { re, key } of fieldMap) {
      if (re.test(clause)) {
        if (wantsReset) {
          fmt.boldFields = fmt.boldFields.filter((k) => k !== key);
          fmt.italicFields = fmt.italicFields.filter((k) => k !== key);
          fmt.underlineFields = fmt.underlineFields.filter((k) => k !== key);
        }

        if (wantsBold && !fmt.boldFields.includes(key)) {
          fmt.boldFields.push(key);
        }

        if (wantsItalic && !fmt.italicFields.includes(key)) {
          fmt.italicFields.push(key);
        }

        if (wantsUnderline && !fmt.underlineFields.includes(key)) {
          fmt.underlineFields.push(key);
        }
      }
    }
  }

  const colorMatch = prompt.match(
    /(?:accent|color|theme)\s*(?:to|as|=|:)?\s*(#[0-9a-f]{3,6})\b/i
  );

  if (colorMatch) {
    fmt.accentColor = colorMatch[1];
  }

  return fmt;
}

function parseItemsFromPrompt(prompt) {
  const items = [];

  const cleaned = prompt
    .replace(
      /\b(?:address|phone|tel|mobile|email|order\s*note|notes?|payment\s*(?:mode|terms)?|status|invoice\s*(?:no|number|#)|dated?)\s*[:\-]\s*[^\n.;]+/gi,
      " "
    )
    .replace(/\band\s+(?=\d)/gi, ",");

  const segments = cleaned
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const seg of segments) {
    if (
      /^(?:tax|gst|vat|discount|delivery|shipping|total|subtotal|make|create|generate|bill\s*to)\b/i.test(seg) &&
      !/\bitems?\b/i.test(seg)
    ) {
      continue;
    }

    let m = seg.match(
      /(?:items?\s*[:\-]?\s*)?(\d+(?:\.\d+)?)\s*(?:x|×|pcs?|units?|nos?|hours?)?\s+([a-zA-Z0-9\*\_][a-zA-Z0-9\s\-\.\(\)\/\*\_]{1,65}?)\s*(?:@|at|for|price|rate)?\s*(?:₹|\$|€|£|rs\.?|inr|usd)?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:\/(?:hr|unit|pc|each)|each|only)?\.?$/i
    );

    if (m) {
      const qty = Number(m[1]);
      const desc = m[2].replace(/\b(at|for|each|per)\s*$/i, "").trim();
      const price = Number(m[3].replace(/,/g, ""));

      if (
        desc &&
        !/^(tax|gst|vat|discount|shipping|delivery|total|subtotal|phone|date|invoice|status|address)/i.test(desc) &&
        price > 0
      ) {
        items.push({
          description: desc,
          quantity: qty,
          unitPrice: price,
          amount: Math.round((qty * price + Number.EPSILON) * 100) / 100
        });

        continue;
      }
    }

    m = seg.match(
      /([a-zA-Z\*\_][a-zA-Z0-9\s\-\.\*\_]{1,50}?)\s*(?:x|×|\()\s*(\d+)\s*\)?\s*(?:@|at|-|:)?\s*(?:₹|\$|€|£|rs\.?|inr|usd)?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:each)?\.?$/i
    );

    if (m) {
      const desc = m[1].trim();
      const qty = Number(m[2]);
      const price = Number(m[3].replace(/,/g, ""));

      if (
        desc &&
        !/^(tax|gst|vat|discount|shipping|delivery|phone|invoice|address)/i.test(desc) &&
        price > 0
      ) {
        items.push({
          description: desc,
          quantity: qty,
          unitPrice: price,
          amount: Math.round((qty * price + Number.EPSILON) * 100) / 100
        });
      }
    }
  }

  return items;
}

function localSmartGenerate({ prompt, mode, currentDocument, useReference, textNotes }) {
  const fullText = [prompt, ...(textNotes || [])].join("\n");
  const lower = prompt.toLowerCase();

  const hasExisting = currentDocument && currentDocument.document;

  const isPosterReq =
    mode === "poster" ||
    (mode === "auto" && /\b(poster|flyer|banner|ad|advertisement|promo)\b/i.test(lower));

  const isInvoiceReq =
    mode === "invoice" ||
    (mode === "auto" &&
      (
        /\b(invoice|bill|receipt|kinetix|order\s*note|bill\s*to|subtotal|delivery|discount|tax)\b/i.test(lower) ||
        (hasExisting && currentDocument.mode === "invoice")
      ));

  if (
    mode === "chat" ||
    (
      !isPosterReq &&
      !isInvoiceReq &&
      !hasExisting &&
      /^(hi|hello|hey|help|what can you|how do|who are you)/i.test(lower.trim())
    )
  ) {
    return {
      action: "chat",
      reply: [
        "Hi! I'm **NEO**, your AI Invoice & Poster Studio assistant.",
        "",
        "Here's what I can do for you:",
        "- **Invoices (using your Kinetix template as reference)**: Tell me customer details, items, prices, and formatting like `**bold**` or `*italics*` — e.g. *\"Make an invoice for Aarav, 3x Servo Motors ₹450, make the order note italic\"*.",
        "- **Product Posters**: Describe your product, offer, features, and vibe (*modern*, *bold*, *minimal*, or *luxury*).",
        "- **Conversational Edits**: Reply with follow-ups like *\"change quantity to 5\"*, *\"add 10% discount\"*, or *\"make the customer name bold\"*."
      ].join("\n"),
      result: null
    };
  }

  if (
    isPosterReq &&
    !(
      hasExisting &&
      currentDocument.mode === "invoice" &&
      /\b(qty|quantity|invoice|discount|delivery|shipping|tax|bill)\b/i.test(lower)
    )
  ) {
    const base =
      hasExisting && currentDocument.mode === "poster"
        ? { ...currentDocument.document }
        : {};

    const theme =
      /\b(luxury|gold|premium)\b/i.test(lower)
        ? "luxury"
        : /\b(bold|dark|edgy)\b/i.test(lower)
        ? "bold"
        : /\b(minimal|clean|light|white)\b/i.test(lower)
        ? "minimal"
        : base.theme || "modern";

    const priceM = prompt.match(
      /((?:₹|\$|€|£)\s*\d+(?:,\d{3})*(?:\.\d+)?|\d+(?:,\d{3})*\s*(?:INR|USD|EUR))/i
    );

    const offerM = prompt.match(
      /(\d+%\s*off[^.,;\n]*|launch\s*offer[^.,;\n]*|limited[^.,;\n]*)/i
    );

    const featM = prompt.match(/features?\s*[:\-]\s*([^\n.]+)/i);
    const ctaM = prompt.match(/cta\s*[:\-]\s*([^\n.]+)/i);

    const nameM = prompt.match(
      /(?:poster\s+for|product\s*[:\-]|for)\s+([^.,\n]+)/i
    );

    const features = featM
      ? featM[1].split(/[,•|]+/).map((s) => s.trim()).filter(Boolean).slice(0, 6)
      : base.features && base.features.length
      ? base.features
      : [
          "**Precision** engineered build",
          "*Ready* for instant deployment",
          "Backed by **1-year warranty**"
        ];

    const doc = {
      brandName: base.brandName || (useReference ? "KINETIX" : "NEO"),
      productName:
        (nameM
          ? nameM[1].replace(/\b(at|for|with)\b.*$/i, "").trim()
          : "") ||
        base.productName ||
        "Kinetix Pro Kit",

      headline:
        base.headline ||
        (nameM
          ? `Meet **${nameM[1].trim()}**`
          : "Built for **Next-Gen** Makers"),

      subheadline: base.subheadline || prompt.slice(0, 140),
      description: base.description || prompt,

      price: (priceM ? priceM[1] : "") || base.price || "₹2,499",
      offer: (offerM ? offerM[1] : "") || base.offer || "Launch Edition",
      features,

      cta: (ctaM ? ctaM[1] : "") || base.cta || "Order Now",

      contact:
        base.contact ||
        (useReference ? "@kinetix_robotics • +91-9988555095" : ""),

      website: base.website || "",
      theme,

      accentColor:
        base.accentColor || (theme === "modern" ? "#1f6a5a" : ""),

      formatting: extractFormattingDirectives(prompt, base.formatting)
    };

    return {
      action: "poster",
      reply: `Created your **${doc.theme}** product poster for **${doc.productName}**.\n- **Price**: ${doc.price}${doc.offer ? ` (${doc.offer})` : ""}\n- **Formatting**: Applied bold & italic emphasis where requested. You can export as **PDF**, **PNG**, or **JPG**, or ask me to tweak any line!`,
      result: {
        mode: "poster",
        document: doc
      }
    };
  }

  const baseDoc =
    hasExisting && currentDocument.mode === "invoice"
      ? JSON.parse(JSON.stringify(currentDocument.document))
      : {};

  const isEdit =
    hasExisting &&
    currentDocument.mode === "invoice" &&
    !/\b(new\s+invoice|fresh\s+invoice|start\s+over|create\s+an?\s+invoice\s+for)\b/i.test(lower);

  const doc = isEdit
    ? baseDoc
    : {
        brandName: useReference ? "KINETIX" : "NEO",
        brandShort: useReference ? "KX" : "N",
        companyName: useReference ? KINETIX_REFERENCE_STYLE.companyName : "NEO Studio",
        companyTagline: useReference ? KINETIX_REFERENCE_STYLE.companyTagline : "",
        companyAddress: useReference ? KINETIX_REFERENCE_STYLE.companyAddress : "",
        companyInstagram: useReference ? KINETIX_REFERENCE_STYLE.companyInstagram : "",
        companyPhone: useReference ? KINETIX_REFERENCE_STYLE.companyPhone : "",
        companyEmail: "",
        billTo: {},
        items: [],
        currency: detectCurrency(fullText) || "INR",
        discount: 0,
        shipping: 0,
        taxPercent: 0
      };

  const cur = detectCurrency(prompt);
  if (cur) doc.currency = cur;

  const nameMatch = prompt.match(
    /(?:bill\s*to|customer(?:\s*name)?|client(?:\s*name)?|invoice\s+for)\s*[:\-]?\s*([A-Za-z\*\.\s]{2,45}?)(?=[,\n.;]|\s+(?:at|from|address|phone|email|items?|for\s+\d|\d+x|\d+\s+[a-z])|$)/i
  );

  if (nameMatch) {
    const cleanName = nameMatch[1].trim();

    if (!/^(me|us|this|kinetix|an?\s+invoice|complete\s+invoice|sample|\d)/i.test(cleanName)) {
      doc.billTo = doc.billTo || {};
      doc.billTo.name = cleanName;
    }
  }

  const addrMatch = prompt.match(/address\s*[:\-]\s*([^\n;]+)/i);

  if (addrMatch) {
    doc.billTo = doc.billTo || {};

    const parts = addrMatch[1].trim().split(",").map((s) => s.trim());

    if (parts.length > 2) {
      const mid = Math.ceil(parts.length / 2);

      doc.billTo.addressLine1 = parts.slice(0, mid).join(", ");
      doc.billTo.addressLine2 = parts.slice(mid).join(", ");
    } else {
      doc.billTo.addressLine1 = addrMatch[1].trim();
      doc.billTo.addressLine2 = "";
    }

    doc.billTo.address = addrMatch[1].trim();
  }

  const emailMatch = prompt.match(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/
  );

  if (emailMatch) {
    doc.billTo = doc.billTo || {};
    doc.billTo.email = emailMatch[0];
  }

  const phoneMatches = prompt.match(/(?:\+?\d[\d\s\-]{8,14}\d)/g);

  if (phoneMatches && phoneMatches.length) {
    doc.billTo = doc.billTo || {};
    doc.billTo.phone1 = phoneMatches[0].trim();
    doc.billTo.phone2 = phoneMatches[1] ? phoneMatches[1].trim() : "";
    doc.billTo.phone = phoneMatches.map((p) => p.trim()).join(", ");
  }

  const invNumMatch = prompt.match(
    /\b(?:invoice\s*(?:no|number|#)|inv\s*#?)\s*[:\-]?\s*([A-Z]{1,5}-?\d{2,6})\b/i
  );

  if (invNumMatch) {
    doc.invoiceNumber = invNumMatch[1].toUpperCase();
  }

  const statusMatch =
    prompt.match(/\bstatus\s*[:\-]?\s*(prepaid|paid|unpaid|pending|cod|overdue|draft)\b/i) ||
    prompt.match(/\bmark\s+(?:as\s+)?(prepaid|paid|unpaid|pending|cod)\b/i);

  if (statusMatch) {
    doc.status = statusMatch[1].toUpperCase();
  }

  const payMatch = prompt.match(
    /\bpayment\s*(?:mode|method|terms)?\s*[:\-]?\s*([^\n.,;]+)/i
  );

  if (payMatch) {
    doc.paymentMode = payMatch[1].trim();
  }

  const noteMatch = prompt.match(
    /\b(?:order\s*)?notes?\s*[:\-]\s*([^\n]+)/i
  );

  if (noteMatch) {
    doc.notes = noteMatch[1].trim();
  }

  if (/\b(?:remove|clear|no)\s+(?:order\s*)?notes?\b/i.test(lower)) {
    doc.notes = "";
    doc.noteLine2 = "";
  }

  const taxMatch =
    prompt.match(/(\d+(?:\.\d+)?)\s*%\s*(?:tax|gst|vat)/i) ||
    prompt.match(/(?:tax|gst|vat)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*%/i);

  if (taxMatch) {
    doc.taxPercent = Number(taxMatch[1]);
  }

  if (/\b(?:remove|clear|no)\s+(?:tax|gst|vat)\b/i.test(lower)) {
    doc.taxPercent = 0;
  }

  const shipMatch = prompt.match(
    /(?:delivery(?:\s*charge)?|shipping)\s*[:\-]?\s*(?:₹|\$|€|£|rs\.?)?\s*(\d+(?:,\d{3})*(?:\.\d+)?)/i
  );

  if (shipMatch) {
    doc.shipping = Number(shipMatch[1].replace(/,/g, ""));
  }

  if (/\b(?:free|remove|clear|no)\s+(?:delivery|shipping)\b/i.test(lower)) {
    doc.shipping = 0;
  }

  const discPctMatch =
    prompt.match(/(\d+(?:\.\d+)?)\s*%\s*(?:discount|off)/i) ||
    prompt.match(/discount\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*%/i);

  const discMatch = prompt.match(
    /discount\s*[:\-]?\s*(?:₹|\$|€|£|rs\.?)?\s*(\d+(?:,\d{3})*(?:\.\d+)?)(?!\s*%)/i
  );

  if (/\b(?:remove|clear|no)\s+discount\b/i.test(lower)) {
    doc.discount = 0;
    doc._discountPercent = 0;
  } else if (discPctMatch) {
    doc._discountPercent = Number(discPctMatch[1]);
  } else if (discMatch) {
    doc._discountPercent = 0;
    doc.discount = Number(discMatch[1].replace(/,/g, ""));
  }

  const parsedItems = parseItemsFromPrompt(fullText);

  if (parsedItems.length) {
    if (isEdit && /\badd\b/i.test(lower) && Array.isArray(doc.items)) {
      doc.items = doc.items.concat(parsedItems);
    } else {
      doc.items = parsedItems;
    }
  } else if (isEdit && Array.isArray(doc.items) && doc.items.length) {
    const qtyOnly = prompt.match(
      /(?:change|set|update|make)\s+(?:the\s+)?(?:qty|quantity)\s+(?:to|as|=)?\s*(\d+)/i
    );

    if (qtyOnly) {
      const q = Number(qtyOnly[1]);

      doc.items = doc.items.map((it, idx) =>
        idx === 0
          ? { ...it, quantity: q, amount: q * it.unitPrice }
          : it
      );
    }
  }

  if (!doc.billTo || !doc.billTo.name) {
    doc.billTo = doc.billTo || {};
    doc.billTo.name = "**Aarav Mehta**";
    doc.billTo.addressLine1 =
      doc.billTo.addressLine1 || "24 Indiranagar 100ft Road";
    doc.billTo.addressLine2 =
      doc.billTo.addressLine2 || "Bengaluru - 560038";
    doc.billTo.phone1 =
      doc.billTo.phone1 || "+91 98450 22190";
  }

  if (!doc.items || !doc.items.length) {
    doc.items = [
      {
        description: "**Custom 4-Layer PCB** *(ENIG Finish)*",
        quantity: 5,
        unitPrice: 750,
        amount: 3750
      },
      {
        description: "Brushless Servo Actuator",
        quantity: 2,
        unitPrice: 1200,
        amount: 2400
      }
    ];

    if (doc.shipping === 0) doc.shipping = 150;

    if (!doc.notes) {
      doc.notes =
        "Prepaid order confirmed. *Components quality-checked prior to dispatch.*";
    }
  }

  doc.formatting = extractFormattingDirectives(prompt, doc.formatting);

  if (doc._discountPercent > 0) {
    const sub = (doc.items || []).reduce(
      (s, it) => s + (Number(it.amount) || 0),
      0
    );

    doc.discount = Math.round(
      ((sub * doc._discountPercent) / 100 + Number.EPSILON) * 100
    ) / 100;

    delete doc._discountPercent;
  }

  const normalized = normalizeInvoiceDoc(doc, useReference);

  const symbol = {
    INR: "₹",
    USD: "$",
    EUR: "€",
    GBP: "£"
  }[normalized.currency] || normalized.currency + " ";

  const changes = [];

  if (normalized.formatting.boldFields.length) {
    changes.push(`**Bold**: ${normalized.formatting.boldFields.join(", ")}`);
  }

  if (normalized.formatting.italicFields.length) {
    changes.push(`*Italics*: ${normalized.formatting.italicFields.join(", ")}`);
  }

  if (normalized.formatting.underlineFields.length) {
    changes.push(`__Underline__: ${normalized.formatting.underlineFields.join(", ")}`);
  }

  const replyLines = [
    isEdit
      ? `Updated invoice **${normalized.invoiceNumber}** for **${normalized.billTo.name.replace(/\*\*/g, "")}**:`
      : `Generated invoice **${normalized.invoiceNumber}** using your **Kinetix** layout as a visual reference:`,
    "",
    `- **Bill To**: ${normalized.billTo.name}`,
    `- **Items**: ${normalized.items.map((it) => `${it.quantity}× ${it.description} (${symbol}${it.amount.toLocaleString("en-IN")})`).join(", ")}`,
    `- **Total**: **${symbol}${normalized.total.toLocaleString("en-IN")}** (${normalized.status})`
  ];

  if (changes.length) {
    replyLines.push(`- **Applied Styling**: ${changes.join(" · ")}`);
  }

  replyLines.push(
    "",
    "You can ask me to tweak any value, add `**bold**` / `*italics*`, or export as **PDF / PNG / JPG**."
  );

  return {
    action: "invoice",
    reply: replyLines.join("\n"),
    result: {
      mode: "invoice",
      document: normalized
    }
  };
}

// Homepage
app.get("/", (_req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});

// Health check
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    name: "NEO",
    groqConfigured: Boolean(config.groqKey),
    groqState: providerHealth.groq,
    pollinationsConfigured: Boolean(config.pollinationsKey),
    pollinationsState: providerHealth.pollinations,
    hasTemplate: fs.existsSync(templatePath),
    referenceStyle: customReferenceStyle || KINETIX_REFERENCE_STYLE
  });
});

// API settings
app.post("/api/settings", async (req, res) => {
  const { groqKey, pollinationsKey } = req.body || {};

  if (typeof groqKey === "string" && groqKey.trim()) {
    config.groqKey = groqKey.trim();
    providerHealth.groq = "untested";
  }

  if (typeof pollinationsKey === "string" && pollinationsKey.trim()) {
    config.pollinationsKey = pollinationsKey.trim();
    providerHealth.pollinations = "untested";
  }

  if (config.groqKey && providerHealth.groq === "untested") {
    try {
      const r = await fetch("https://api.groq.com/openai/v1/models", {
        headers: {
          Authorization: `Bearer ${config.groqKey}`
        }
      });

      providerHealth.groq = r.ok
        ? "ok"
        : r.status === 401
        ? "invalid_key"
        : "error";
    } catch (_) {
      providerHealth.groq = "error";
    }
  }

  res.json({
    ok: true,
    groqConfigured: Boolean(config.groqKey),
    groqState: providerHealth.groq,
    pollinationsConfigured: Boolean(config.pollinationsKey),
    pollinationsState: providerHealth.pollinations
  });
});

// Template information
app.get("/api/template", (_req, res) => {
  res.json({
    exists: fs.existsSync(templatePath),
    url: "/invoice-template.jpg",
    style: customReferenceStyle || KINETIX_REFERENCE_STYLE
  });
});

// Upload template
app.post("/api/template", upload.single("template"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      error: "No template file uploaded."
    });
  }

  if (!(req.file.mimetype || "").startsWith("image/")) {
    try {
      fs.unlinkSync(req.file.path);
    } catch (_) {}

    return res.status(400).json({
      error: "Template must be an image."
    });
  }

  try {
    fs.copyFileSync(req.file.path, templatePath);
    fs.unlinkSync(req.file.path);
  } catch (err) {
    cleanupFiles([req.file]);
    console.error("Template save error:", err);

    return res.status(500).json({
      error: "Could not save the invoice template."
    });
  }

  let extracted = null;

  try {
    const dataUrl = fileToDataUrl(templatePath);

    const { content } = await callAIWithFallback(
      [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `Analyze this invoice template ONLY as a visual & company branding reference. Return ONLY valid JSON:
{"companyName":string,"companyTagline":string,"companyAddress":string,"companyPhone":string,"companyEmail":string,"companyInstagram":string,"primaryColor":"#rrggbb","accentColor":"#rrggbb","cardTint":"#rrggbb","currency":"INR"|"USD"|"EUR"|"GBP"}`
            },
            {
              type: "image_url",
              image_url: { url: dataUrl }
            }
          ]
        }
      ],
      { hasImages: true, jsonMode: true }
    );

    const parsed = parseJsonSafe(content);

    if (parsed && parsed.companyName) {
      extracted = {
        ...KINETIX_REFERENCE_STYLE,
        ...parsed,
        preset: "custom",
        brandShort: parsed.companyName.slice(0, 2).toUpperCase(),
        footerCenter: parsed.companyName.toUpperCase(),
        footerLocation: parsed.companyName
      };

      customReferenceStyle = extracted;
    }
  } catch (_) {
    // Keep default style if vision is unavailable.
  }

  res.json({
    ok: true,
    url: "/invoice-template.jpg",
    style: customReferenceStyle || KINETIX_REFERENCE_STYLE
  });
});

// Delete template
app.delete("/api/template", (_req, res) => {
  customReferenceStyle = null;

  try {
    fs.unlinkSync(templatePath);
  } catch (_) {}

  res.json({ ok: true });
});

// Main chat endpoint
app.post("/api/chat", upload.array("attachments", 5), async (req, res) => {
  const files = req.files || [];

  try {
    const prompt = (req.body.prompt || "").trim();

    const mode = ["auto", "invoice", "poster", "chat"].includes(req.body.mode)
      ? req.body.mode
      : "auto";

    const useReference = req.body.useTemplateReference !== "false";

    if (!prompt && !files.length) {
      cleanupFiles(files);

      return res.status(400).json({
        error: "Please enter a message or attach a file."
      });
    }

    let history = [];

    try {
      history = JSON.parse(req.body.history || "[]");
    } catch (_) {}

    if (!Array.isArray(history)) history = [];

    let currentDocument = null;

    try {
      currentDocument = JSON.parse(req.body.currentDocument || "null");
    } catch (_) {}

    const imageFiles = files.filter((f) =>
      (f.mimetype || "").startsWith("image/")
    );

    const otherFiles = files.filter(
      (f) => !(f.mimetype || "").startsWith("image/")
    );

    const textNotes = [];

    for (const f of otherFiles) {
      try {
        const content = fs.readFileSync(f.path, "utf8").slice(0, 6000);
        textNotes.push(`Attachment (${f.originalname}):\n${content}`);
      } catch (_) {
        textNotes.push(`Attachment (${f.originalname}): [binary file]`);
      }
    }

    const refStyle = customReferenceStyle || KINETIX_REFERENCE_STYLE;

    const contextBlock = [
      `Requested Mode: ${mode}`,
      `Template Reference Active: ${
        useReference && fs.existsSync(templatePath)
          ? `YES (${refStyle.companyName} invoice layout — take visual & sender reference ONLY, never copy sample customer data)`
          : "NO"
      }`,
      currentDocument
        ? `Current Document in Preview (edit this if user asks for modifications):\n${JSON.stringify(currentDocument)}`
        : "",
      textNotes.length
        ? `Attached File Notes:\n${textNotes.join("\n\n")}`
        : "",
      `Today's Date: ${formattedToday()} (${new Date().toISOString().slice(0, 10)})`,
      `User Message: ${prompt || "Analyze attached files."}`
    ]
      .filter(Boolean)
      .join("\n\n");

    const messages = [
      {
        role: "system",
        content: CHAT_SYSTEM_PROMPT
      }
    ];

    for (const turn of history.slice(-6)) {
      if (
        turn &&
        (turn.role === "user" || turn.role === "assistant") &&
        turn.content
      ) {
        messages.push({
          role: turn.role,
          content: String(turn.content).slice(0, 1200)
        });
      }
    }

    const hasImages = imageFiles.length > 0;

    if (hasImages) {
      const content = [
        {
          type: "text",
          text: contextBlock
        }
      ];

      for (const img of imageFiles.slice(0, 3)) {
        content.push({
          type: "image_url",
          image_url: {
            url: fileToDataUrl(img)
          }
        });
      }

      messages.push({
        role: "user",
        content
      });
    } else {
      messages.push({
        role: "user",
        content: contextBlock
      });
    }

    let output = null;
    let provider = "local-smart-engine";
    let model = "neo-deterministic-v2";

    try {
      const aiRes = await callAIWithFallback(messages, {
        hasImages,
        jsonMode: true
      });

      const parsed = parseJsonSafe(aiRes.content);

      if (
        parsed &&
        typeof parsed === "object" &&
        (parsed.reply || parsed.result || parsed.action)
      ) {
        output = parsed;
        provider = aiRes.provider;
        model = aiRes.model;
      }
    } catch (err) {
      console.log("AI provider fallback triggered:", err.message);
    }

    if (!output) {
      output = localSmartGenerate({
        prompt,
        mode,
        currentDocument,
        useReference,
        textNotes
      });
    }

    if (
      output.result &&
      output.result.mode === "invoice" &&
      output.result.document
    ) {
      if (
        currentDocument &&
        currentDocument.mode === "invoice" &&
        currentDocument.document
      ) {
        const prev = currentDocument.document;
        const next = output.result.document;

        if (!next.companyName && prev.companyName) {
          next.companyName = prev.companyName;
        }

        if (!next.companyAddress && prev.companyAddress) {
          next.companyAddress = prev.companyAddress;
        }

        if (!next.companyPhone && prev.companyPhone) {
          next.companyPhone = prev.companyPhone;
        }

        if (!next.companyInstagram && prev.companyInstagram) {
          next.companyInstagram = prev.companyInstagram;
        }
      }

      output.result.document = normalizeInvoiceDoc(
        output.result.document,
        useReference
      );
    }

    cleanupFiles(files);

    return res.json({
      ok: true,
      provider,
      model,
      action:
        output.action === "image"
          ? "chat"
          : output.action || (output.result ? output.result.mode : "chat"),
      reply: output.reply || "Done!",
      result: output.result || null,
      health: {
        groqState: providerHealth.groq,
        pollinationsState: providerHealth.pollinations
      }
    });
  } catch (err) {
    cleanupFiles(files);
    console.error(err);

    return res.status(500).json({
      error: err.message || "Chat generation failed."
    });
  }
});

// Backward-compatible generate endpoint
app.post("/api/generate", upload.array("attachments", 5), async (req, res) => {
  req.body.useTemplateReference =
    req.body.useTemplateReference ?? "true";

  const files = req.files || [];

  try {
    const prompt = (req.body.prompt || "").trim();

    const mode = req.body.mode === "poster"
      ? "poster"
      : "invoice";

    const local = localSmartGenerate({
      prompt,
      mode,
      currentDocument: null,
      useReference: true,
      textNotes: []
    });

    cleanupFiles(files);

    res.json({
      ok: true,
      model: "neo-smart",
      result: local.result
    });
  } catch (err) {
    cleanupFiles(files);
    console.error(err);

    res.status(500).json({
      error: err.message
    });
  }
});

// Start server
app.listen(PORT, "0.0.0.0", () => {
  console.log(`NEO running on port ${PORT}`);
});
