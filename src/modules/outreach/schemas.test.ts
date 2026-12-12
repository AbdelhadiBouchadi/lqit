import { describe, expect, it } from "vitest";

import { DRAFT_OUTPUT_SCHEMAS, draftUpdateSchema } from "./schemas";

const STEPS = ["opening", "finding", "question", "offer", "objection"].map((kind) => ({ kind, line: "Bonjour." }));

describe("draft output schemas", () => {
  it("asks an e-mail for a subject and a body", () => {
    expect(DRAFT_OUTPUT_SCHEMAS.email.safeParse({ subject: "Votre site", body: "Bonjour", signalIds: [] }).success).toBe(true);
    expect(DRAFT_OUTPUT_SCHEMAS.email.safeParse({ body: "Bonjour", signalIds: [] }).success).toBe(false);
  });

  it("keeps a WhatsApp message short", () => {
    expect(DRAFT_OUTPUT_SCHEMAS.whatsapp.safeParse({ body: "Salam", signalIds: ["s1"] }).success).toBe(true);
    expect(DRAFT_OUTPUT_SCHEMAS.whatsapp.safeParse({ body: "x".repeat(601), signalIds: [] }).success).toBe(false);
  });

  it("wants exactly five call steps", () => {
    expect(DRAFT_OUTPUT_SCHEMAS.call.safeParse({ steps: STEPS, signalIds: [] }).success).toBe(true);
    expect(DRAFT_OUTPUT_SCHEMAS.call.safeParse({ steps: STEPS.slice(0, 4), signalIds: [] }).success).toBe(false);
  });

  it("caps the signal ids a draft can cite", () => {
    expect(DRAFT_OUTPUT_SCHEMAS.whatsapp.safeParse({ body: "Salam", signalIds: ["a", "b", "c", "d", "e", "f"] }).success).toBe(false);
  });
});

describe("draftUpdateSchema", () => {
  it("never accepts a status or a lead", () => {
    const parsed = draftUpdateSchema.parse({ id: "d1", body: " Bonjour ", status: "ready", leadId: "l2" });
    expect(parsed).toEqual({ id: "d1", body: "Bonjour" });
  });

  it("accepts edited lines in the generated order", () => {
    const steps = STEPS.map((step, index) => (index === 2 ? { ...step, line: "Qui gère votre site aujourd'hui ?" } : step));
    expect(draftUpdateSchema.safeParse({ id: "d1", steps }).success).toBe(true);
  });

  it("refuses steps out of order or repeated", () => {
    const swapped = [STEPS[1], STEPS[0], ...STEPS.slice(2)];
    const repeated = [STEPS[0], STEPS[0], ...STEPS.slice(2)];
    expect(draftUpdateSchema.safeParse({ id: "d1", steps: swapped }).success).toBe(false);
    expect(draftUpdateSchema.safeParse({ id: "d1", steps: repeated }).success).toBe(false);
  });
});
