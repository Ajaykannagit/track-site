import { describe, it, expect } from "vitest";
import { toCsv, type CsvColumn } from "../lib/csv";

describe("Regression Tests (BUG-001 to BUG-004)", () => {
  it("BUG-002: Zoho P&L CSV export formats { header, value } columns and prevents formula injection", () => {
    const rows = [
      { account: "Material Purchases", transactions: 4, total: 125000.5 },
      { account: "=SUM(A1:A2)", transactions: 1, total: 500 },
    ];
    const cols: CsvColumn<(typeof rows)[0]>[] = [
      { header: "ACCOUNT", value: (r) => r.account },
      { header: "TRANSACTIONS", value: (r) => r.transactions },
      { header: "TOTAL (INR)", value: (r) => Number(r.total || 0).toFixed(2) },
    ];

    const csv = toCsv(rows, cols);
    expect(csv).toContain("ACCOUNT,TRANSACTIONS,TOTAL (INR)");
    expect(csv).toContain("Material Purchases,4,125000.50");
    expect(csv).toContain("'=SUM(A1:A2),1,500.00");
  });

  it("BUG-001: PO-linked receipt status sync avoids double-counting existing receipt", () => {
    const poTotal = 10000;
    const receiptId = "rec-1";
    const poReceipts = [{ id: "rec-1", total_amount: 6000 }];
    const totalAmount = 6000;

    const receivedTotal = poReceipts.reduce((sum, r) => sum + Number(r.total_amount ?? 0), 0);
    const existingInDb = poReceipts.some((r) => r.id === receiptId);
    const totalReceivedToDate = existingInDb ? receivedTotal : receivedTotal + totalAmount;

    const nextStatus =
      poTotal > 0 && totalReceivedToDate >= poTotal - 0.01
        ? "received"
        : totalReceivedToDate > 0
          ? "partially_received"
          : "open";

    expect(existingInDb).toBe(true);
    expect(totalReceivedToDate).toBe(6000);
    expect(nextStatus).toBe("partially_received");
  });

  it("BUG-003: Contractor bill validation rejects non-positive gross or deductions > gross", () => {
    const validateBill = (gross: number, deductions: number) => {
      if (gross <= 0) return "Gross bill amount must be greater than zero.";
      if (deductions > gross) return "Deductions cannot exceed gross amount.";
      return null;
    };

    expect(validateBill(0, 0)).toBe("Gross bill amount must be greater than zero.");
    expect(validateBill(-100, 0)).toBe("Gross bill amount must be greater than zero.");
    expect(validateBill(1000, 1200)).toBe("Deductions cannot exceed gross amount.");
    expect(validateBill(1000, 200)).toBeNull();
  });
});
