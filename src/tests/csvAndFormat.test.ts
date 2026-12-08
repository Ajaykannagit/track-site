import { describe, it, expect } from "vitest";
import { toCsv, type CsvColumn } from "../lib/csv";
import { currency, dateFmt, today } from "../lib/format";

describe("CSV & Format Business Utilities", () => {
  it("toCsv handles null, undefined, quotes, commas, newlines, and formula characters", () => {
    const rows = [
      { name: 'Acme, "Steel" Co', note: "Line1\nLine2", amount: -250 },
      { name: null, note: undefined, amount: 0 },
      { name: "+1234", note: "@cmd", amount: 100.5 },
    ];
    const cols: CsvColumn<(typeof rows)[0]>[] = [
      { header: "Name", value: (r) => r.name },
      { header: "Note", value: (r) => r.note },
      { header: "Amount", value: (r) => r.amount },
    ];

    const out = toCsv(rows, cols);
    expect(out.startsWith("\uFEFFName,Note,Amount\n")).toBe(true);
    expect(out).toContain('"Acme, ""Steel"" Co","Line1\nLine2",-250');
    expect(out).toContain(",,0");
    expect(out).toContain("'+1234,'@cmd,100.5");
  });

  it("currency and dateFmt format INR and dates safely", () => {
    expect(currency(125000)).toContain("1,25,000");
    expect(currency(0)).toContain("0");
    expect(dateFmt("2026-12-01")).toBeTruthy();
    expect(today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
