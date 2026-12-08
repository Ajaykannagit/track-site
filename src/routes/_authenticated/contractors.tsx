import { RequirePermission } from "@/components/RequirePermission";
import { GroupPaymentDialog } from "@/components/GroupPaymentDialog";
import { Badge } from "@/components/ui/badge";
import { Layers } from "lucide-react";
import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Pencil, Plus, Printer, RotateCcw, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import { DataTable, StatCard, type Column } from "@/components/DataTable";
import { FormDialog, type Field } from "@/components/FormDialog";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { StatusBadge } from "@/components/StatusBadge";
import { Party360Dialog } from "@/components/Party360Dialog";
import { PrintableVoucherDialog, type PrintableVoucherData } from "@/components/PrintableVoucherDialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/lib/auth";
import { useRows, useSaveRow, useDeleteRow, sum } from "@/lib/db";
import { currency, dateFmt, today } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/contractors")({
  head: () => ({
    meta: [
      { title: "Contractors — Brickweld Pvt Ltd" },
      {
        name: "description",
        content:
          "Work orders, measurement books, contractor bills and payments across all construction sites.",
      },
      { property: "og:title", content: "Contractors — Brickweld Pvt Ltd" },
      {
        property: "og:description",
        content: "Work order to measurement book to bill to payment, in one place.",
      },
    ],
  }),
  component: ContractorsPage,
});

type Wo = {
  id: string;
  job_type_id?: string | null;
  work_order_number: string;
  project_id: string;
  contractor_id: string;
  wo_date: string;
  contract_amount: number;
  rate?: number;
  quantity?: number;
  unit?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  status: string;
  work_description: string | null;
};

type Mb = {
  id: string;
  mb_number: string;
  project_id: string;
  contractor_id: string | null;
  work_order_id?: string | null;
  mb_date: string;
  total_amount: number;
  status: string;
  remarks?: string | null;
};

type Bill = {
  id: string;
  bill_number: string;
  project_id: string;
  contractor_id: string;
  work_order_id?: string | null;
  bill_date: string;
  gross_amount: number;
  deductions: number;
  net_amount: number;
  status: string;
  remarks?: string | null;
};

type Payment = {
  id: string;
  project_id: string;
  contractor_id: string;
  bill_id?: string | null;
  payment_date: string;
  amount: number;
  payment_method: string | null;
  reference_number: string | null;
  remarks?: string | null;
};

type SubPay = {
  id: string;
  name: string;
  work_description: string | null;
  amount: number;
  payment_date: string;
  week_start_date: string;
  project_id: string | null;
  status: string;
  payment_method?: string | null;
  reference_number?: string | null;
  remarks: string | null;
};

const docNumber = (prefix: string) => `${prefix}-${Date.now().toString().slice(-8)}`;

function ContractorsPage() {
  const { canWriteSite, canWriteFinance, isMD } = useAuth();

  // Selected for Edit and Delete
  const [editingWo, setEditingWo] = useState<Wo | null>(null);
  const [deletingWo, setDeletingWo] = useState<Wo | null>(null);

  const [editingMb, setEditingMb] = useState<Mb | null>(null);
  const [deletingMb, setDeletingMb] = useState<Mb | null>(null);

  const [editingBill, setEditingBill] = useState<Bill | null>(null);
  const [deletingBill, setDeletingBill] = useState<Bill | null>(null);

  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);
  const [deletingPayment, setDeletingPayment] = useState<Payment | null>(null);

  const [editingSubPay, setEditingSubPay] = useState<SubPay | null>(null);
  const [deletingSubPay, setDeletingSubPay] = useState<SubPay | null>(null);

  // Zoho Books Contractor 360° Workspace & Printable A4 Voucher Dialog states
  const [contractor360Id, setContractor360Id] = useState<string | null>(null);
  const [voucherModalData, setVoucherModalData] = useState<PrintableVoucherData | null>(null);

  // Common Filters
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [contractorFilter, setContractorFilter] = useState<string>("all");
  const [jobTypeFilter, setJobTypeFilter] = useState<string>("all");

  const jobTypes = useRows<{ id: string; name: string }>("job_types", { order: { col: "name" } });
  const groupPayments = useRows<any>("group_payments", { order: { col: "payment_date", asc: false } });
  const jobTypeName = (id: string | null) => jobTypes.data?.find((j: any) => j.id === id)?.name ?? "—";

  const projects = useRows<{ id: string; name: string }>("projects_view", { select: "id,name" });
  const contractors = useRows<{ id: string; name: string }>("contractors", { select: "id,name" });

  const wos = useRows<Wo>("work_orders", { order: { col: "wo_date" }, limit: 300 });
  const mbs = useRows<Mb>("measurement_books", { order: { col: "mb_date" }, limit: 300 });
  const bills = useRows<Bill>("contractor_bills", { order: { col: "bill_date" }, limit: 300 });
  const payments = useRows<Payment>("contractor_payments", {
    order: { col: "payment_date" },
    limit: 300,
  });
  const subPays = useRows<SubPay>("subcontractor_payments", {
    order: { col: "payment_date" },
    limit: 300,
    enabled: canWriteFinance || isMD,
  });

  const saveWo = useSaveRow("work_orders", "Work order");
  const deleteWo = useDeleteRow("work_orders", "Work order");

  const saveMb = useSaveRow("measurement_books", "Measurement book");
  const deleteMb = useDeleteRow("measurement_books", "Measurement book");

  const saveBill = useSaveRow("contractor_bills", "Contractor bill");
  const deleteBill = useDeleteRow("contractor_bills", "Contractor bill");

  const savePayment = useSaveRow("contractor_payments", "Payment");
  const deletePayment = useDeleteRow("contractor_payments", "Payment");

  const projectName = (id: string | null) => projects.data?.find((p) => p.id === id)?.name ?? "—";
  const contractorName = (id: string | null) =>
    contractors.data?.find((c) => c.id === id)?.name ?? "—";
  const projectOptions = (projects.data ?? []).map((p) => ({ value: p.id, label: p.name }));
  const contractorOptions = (contractors.data ?? []).map((c) => ({ value: c.id, label: c.name }));

  const canModifySite = canWriteSite || isMD;
  const canModifyFinance = canWriteFinance || isMD;

  const saveSubPay = useSaveRow("subcontractor_payments", "Subcontractor payment");
  const deleteSubPay = useDeleteRow("subcontractor_payments", "Subcontractor payment");

  // Filtered lists (strictly excluding deleted and voided records)
  const filteredWos = useMemo(() => {
    let list = (wos.data ?? []).filter((r) => !(r as any).deleted_at && !(r as any).is_void);
    if (projectFilter !== "all") list = list.filter((r) => r.project_id === projectFilter);
    if (contractorFilter !== "all") list = list.filter((r) => r.contractor_id === contractorFilter);
    if (jobTypeFilter !== "all") list = list.filter((r) => r.job_type_id === jobTypeFilter);
    return list;
  }, [wos.data, projectFilter, contractorFilter, jobTypeFilter]);

  const filteredMbs = useMemo(() => {
    let list = (mbs.data ?? []).filter((r) => !(r as any).deleted_at && !(r as any).is_void);
    if (projectFilter !== "all") list = list.filter((r) => r.project_id === projectFilter);
    if (contractorFilter !== "all") list = list.filter((r) => r.contractor_id === contractorFilter);
    return list;
  }, [mbs.data, projectFilter, contractorFilter]);

  const filteredBills = useMemo(() => {
    let list = (bills.data ?? []).filter((r) => !(r as any).deleted_at && !(r as any).is_void);
    if (projectFilter !== "all") list = list.filter((r) => r.project_id === projectFilter);
    if (contractorFilter !== "all") list = list.filter((r) => r.contractor_id === contractorFilter);
    return list;
  }, [bills.data, projectFilter, contractorFilter]);

  const filteredPayments = useMemo(() => {
    let list = (payments.data ?? []).filter((r) => !(r as any).deleted_at && !(r as any).is_void);
    if (projectFilter !== "all") list = list.filter((r) => r.project_id === projectFilter);
    if (contractorFilter !== "all") list = list.filter((r) => r.contractor_id === contractorFilter);
    return list;
  }, [payments.data, projectFilter, contractorFilter]);

  const filteredSubPays = useMemo(() => {
    return (subPays.data ?? []).filter((r) => !(r as any).deleted_at && !(r as any).is_void);
  }, [subPays.data]);

  // Columns
  const woColumns: Column<Wo>[] = [
    { header: "WO #", cell: (r) => r.work_order_number, value: (r) => r.work_order_number },
    {
      header: "Job Type",
      cell: (r) => (
        <span className="font-medium text-xs text-primary">
          {jobTypeName(r.job_type_id ?? null)}
        </span>
      ),
      value: (r) => jobTypeName(r.job_type_id ?? null),
    },
    {
      header: "Project",
      cell: (r) => projectName(r.project_id),
      value: (r) => projectName(r.project_id),
    },
    {
      header: "Contractor",
      cell: (r) => (
        <button
          type="button"
          onClick={() => setContractor360Id(r.contractor_id)}
          className="text-left font-semibold text-primary hover:underline"
          title="Open Contractor 360° Ledger & Statement PDF"
        >
          {contractorName(r.contractor_id)}
        </button>
      ),
      value: (r) => contractorName(r.contractor_id),
    },
    { header: "Date", cell: (r) => dateFmt(r.wo_date), value: (r) => r.wo_date },
    { header: "Status", cell: (r) => <StatusBadge status={r.status} />, value: (r) => r.status },
    {
      header: "Value",
      cell: (r) => currency(r.contract_amount),
      value: (r) => r.contract_amount,
      className: "text-right",
    },
    ...(canModifyFinance
      ? [
          {
            header: "Actions",
            className: "text-right w-32",
            cell: (r: Wo) => (
              <div className="flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-slate-700 hover:text-primary"
                  title="Print Work Order A4 PDF"
                  onClick={() =>
                    setVoucherModalData({
                      type: "work_order",
                      voucherNumber: r.work_order_number,
                      date: r.wo_date,
                      statusBadge: r.status,
                      partyLabel: "Contractor / Subcontractor",
                      partyName: contractorName(r.contractor_id),
                      projectName: projectName(r.project_id),
                      amount: Number(r.contract_amount || 0),
                      notes: r.work_description,
                      lineItems:
                        r.quantity && r.rate
                          ? [
                              {
                                description: r.work_description || jobTypeName(r.job_type_id ?? null),
                                unit: r.unit,
                                quantity: r.quantity,
                                rate: r.rate,
                                amount: Number(r.contract_amount || 0),
                              },
                            ]
                          : undefined,
                    })
                  }
                >
                  <Printer className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  onClick={() => setEditingWo(r)}
                >
                  <Pencil className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-destructive hover:text-destructive"
                  onClick={() => setDeletingWo(r)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  const mbColumns: Column<Mb>[] = [
    { header: "MB #", cell: (r) => r.mb_number, value: (r) => r.mb_number },
    {
      header: "Project",
      cell: (r) => projectName(r.project_id),
      value: (r) => projectName(r.project_id),
    },
    {
      header: "Contractor",
      cell: (r) => contractorName(r.contractor_id),
      value: (r) => contractorName(r.contractor_id),
    },
    { header: "Date", cell: (r) => dateFmt(r.mb_date), value: (r) => r.mb_date },
    { header: "Status", cell: (r) => <StatusBadge status={r.status} />, value: (r) => r.status },
    {
      header: "Value",
      cell: (r) => currency(r.total_amount),
      value: (r) => r.total_amount,
      className: "text-right",
    },
    ...(canModifySite
      ? [
          {
            header: "Actions",
            className: "text-right w-24",
            cell: (r: Mb) => (
              <div className="flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  onClick={() => setEditingMb(r)}
                >
                  <Pencil className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-destructive hover:text-destructive"
                  onClick={() => setDeletingMb(r)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  const billColumns: Column<Bill>[] = [
    { header: "Bill #", cell: (r) => r.bill_number, value: (r) => r.bill_number },
    {
      header: "Project",
      cell: (r) => projectName(r.project_id),
      value: (r) => projectName(r.project_id),
    },
    {
      header: "Contractor",
      cell: (r) => (
        <button
          type="button"
          onClick={() => setContractor360Id(r.contractor_id)}
          className="text-left font-semibold text-primary hover:underline"
          title="Open Contractor 360° Ledger & Statement PDF"
        >
          {contractorName(r.contractor_id)}
        </button>
      ),
      value: (r) => contractorName(r.contractor_id),
    },
    { header: "Date", cell: (r) => dateFmt(r.bill_date), value: (r) => r.bill_date },
    { header: "Status", cell: (r) => <StatusBadge status={r.status} />, value: (r) => r.status },
    {
      header: "Gross",
      cell: (r) => currency(r.gross_amount),
      value: (r) => r.gross_amount,
      className: "text-right",
    },
    {
      header: "Net",
      cell: (r) => currency(r.net_amount),
      value: (r) => r.net_amount,
      className: "text-right font-medium",
    },
    {
      header: "Paid",
      cell: (r) => {
        const paidForBill = (payments.data ?? [])
          .filter((p) => p.bill_id === r.id && !(p as any).is_void && !(p as any).deleted_at)
          .reduce((sum, p) => sum + (p.amount || 0), 0);
        return currency(paidForBill);
      },
      value: (r) => {
        return (payments.data ?? [])
          .filter((p) => p.bill_id === r.id && !(p as any).is_void && !(p as any).deleted_at)
          .reduce((sum, p) => sum + (p.amount || 0), 0);
      },
      className: "text-right tabular-nums text-emerald-700",
    },
    {
      header: "Balance due",
      cell: (r) => {
        const paidForBill = (payments.data ?? [])
          .filter((p) => p.bill_id === r.id && !(p as any).is_void && !(p as any).deleted_at)
          .reduce((sum, p) => sum + (p.amount || 0), 0);
        const bal = r.net_amount - paidForBill;
        if (bal < 0) {
          return (
            <span
              className="inline-flex items-center rounded-full bg-purple-100 px-2 py-0.5 text-[11px] font-semibold text-purple-800 dark:bg-purple-950/50 dark:text-purple-300"
              title={`Paid ₹${paidForBill.toLocaleString()} exceeds Bill value ₹${r.net_amount.toLocaleString()}`}
            >
              Overpaid ({currency(Math.abs(bal))})
            </span>
          );
        }
        if (bal === 0) {
          return (
            <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
              Paid
            </span>
          );
        }
        return (
          <span className="font-semibold text-destructive tabular-nums">
            {currency(bal)}
          </span>
        );
      },
      value: (r) => {
        const paidForBill = (payments.data ?? [])
          .filter((p) => p.bill_id === r.id && !(p as any).is_void && !(p as any).deleted_at)
          .reduce((sum, p) => sum + (p.amount || 0), 0);
        return r.net_amount - paidForBill;
      },
      className: "text-right",
    },
    ...(canModifyFinance
      ? [
          {
            header: "Actions",
            className: "text-right w-32",
            cell: (r: Bill) => (
              <div className="flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-slate-700 hover:text-primary"
                  title="Print Contractor RA Bill A4 PDF"
                  onClick={() =>
                    setVoucherModalData({
                      type: "contractor_bill",
                      voucherNumber: r.bill_number,
                      date: r.bill_date,
                      statusBadge: r.status,
                      partyLabel: "Contractor / Subcontractor",
                      partyName: contractorName(r.contractor_id),
                      projectName: projectName(r.project_id),
                      grossAmount: Number(r.gross_amount || 0),
                      tdsAmount: Number(r.deductions || 0),
                      amount: Number(r.net_amount || 0),
                      notes: r.remarks,
                    })
                  }
                >
                  <Printer className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  onClick={() => setEditingBill(r)}
                >
                  <Pencil className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-destructive hover:text-destructive"
                  onClick={() => setDeletingBill(r)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  const paymentColumns: Column<Payment>[] = [
    { header: "Date", cell: (r) => dateFmt(r.payment_date), value: (r) => r.payment_date },
    {
      header: "Project",
      cell: (r) => projectName(r.project_id),
      value: (r) => projectName(r.project_id),
    },
    {
      header: "Contractor",
      cell: (r) => (
        <button
          type="button"
          onClick={() => setContractor360Id(r.contractor_id)}
          className="text-left font-semibold text-primary hover:underline"
          title="Open Contractor 360° Ledger & Statement PDF"
        >
          {contractorName(r.contractor_id)}
        </button>
      ),
      value: (r) => contractorName(r.contractor_id),
    },
    {
      header: "Against Bill / Status",
      cell: (r) => {
        if (r.bill_id) {
          const b = bills.data?.find((x) => x.id === r.bill_id);
          return <span className="font-mono font-medium">{b?.bill_number ?? "—"}</span>;
        }
        return (
          <Badge
            variant="outline"
            className="bg-amber-50 text-amber-800 border-amber-300 text-[10px]"
          >
            Advance / Unused Credit
          </Badge>
        );
      },
      value: (r) => r.bill_id || "Advance",
    },
    {
      header: "Source",
      cell: (r) => (
        <span
          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            (r as any).payment_source === "bank"
              ? "bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300"
              : "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300"
          }`}
        >
          {(r as any).payment_source === "bank" ? "🏦 Bank" : "💵 Petty Cash"}
        </span>
      ),
      value: (r) => ((r as any).payment_source === "bank" ? "Bank" : "Petty Cash"),
    },
    {
      header: "Method",
      cell: (r) => {
        const method = r.payment_method || (r as any).payment_mode;
        return (
          <span className={method ? "capitalize text-xs font-medium" : "text-muted-foreground italic text-xs"}>
            {method || "Not recorded"}
          </span>
        );
      },
      value: (r) => r.payment_method || (r as any).payment_mode || "Not recorded",
    },
    {
      header: "Reference",
      cell: (r) => (
        <span className={r.reference_number ? "font-mono text-xs" : "text-muted-foreground italic text-xs"}>
          {r.reference_number || "Not recorded"}
        </span>
      ),
      value: (r) => r.reference_number || "Not recorded",
    },
    {
      header: "Amount",
      cell: (r) => currency(r.amount),
      value: (r) => r.amount,
      className: "text-right",
    },
    ...(canModifyFinance
      ? [
          {
            header: "Actions",
            className: "text-right w-32",
            cell: (r: Payment) => (
              <div className="flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-slate-700 hover:text-primary"
                  title="Print Payment Made Voucher PDF"
                  onClick={() => {
                    const linkedBill = bills.data?.find((b) => b.id === r.bill_id);
                    setVoucherModalData({
                      type: "contractor_payment",
                      voucherNumber:
                        r.reference_number || `CPAY-${r.id.slice(0, 6).toUpperCase()}`,
                      date: r.payment_date,
                      statusBadge: linkedBill ? "Paid" : "Advance",
                      statusTone: linkedBill ? "emerald" : "amber",
                      partyLabel: "Paid To (Contractor)",
                      partyName: contractorName(r.contractor_id),
                      projectName: projectName(r.project_id),
                      paymentMode: r.payment_method || (r as any).payment_mode,
                      paymentSource: (r as any).payment_source,
                      referenceNumber: r.reference_number,
                      linkedDocLabel: linkedBill ? "Contractor Bill #" : null,
                      linkedDocNumber: linkedBill?.bill_number ?? null,
                      linkedDocDate: linkedBill?.bill_date ?? null,
                      linkedDocTotal: linkedBill ? Number(linkedBill.net_amount || 0) : null,
                      amount: Number(r.amount || 0),
                      overPaymentAmount: !linkedBill ? Number(r.amount || 0) : null,
                      notes: r.remarks,
                    });
                  }}
                >
                  <Printer className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  onClick={() => setEditingPayment(r)}
                >
                  <Pencil className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-destructive hover:text-destructive"
                  onClick={() => setDeletingPayment(r)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  // Forms
  const woFields: Field[] = [
    { name: "work_order_number", label: "WO number", required: true },
    {
      name: "project_id",
      label: "Project",
      type: "select",
      required: true,
      options: projectOptions,
    },
    {
      name: "contractor_id",
      label: "Contractor",
      type: "select",
      required: true,
      options: contractorOptions,
    },
    {
      name: "job_type_id",
      label: "Job Type / Specification",
      type: "select",
      options: [
        { value: "", label: "None / Standard" },
        ...(jobTypes.data ?? []).map((j) => ({ value: j.id, label: j.name })),
      ],
    },
    { name: "wo_date", label: "WO date", type: "date", required: true },
    { name: "contract_amount", label: "Contract amount (₹)", type: "number", required: true },
    { name: "rate", label: "Rate (₹)", type: "number" },
    { name: "quantity", label: "Quantity", type: "number" },
    { name: "unit", label: "Unit" },
    { name: "start_date", label: "Start date", type: "date" },
    { name: "end_date", label: "End date", type: "date" },
    {
      name: "status",
      label: "Status",
      type: "select",
      options: ["draft", "approved", "md_approved", "closed", "rejected"].map((s) => ({
        value: s,
        label: s.replace(/_/g, " "),
      })),
    },
    { name: "work_description", label: "Scope of work", type: "textarea" },
  ];

  const mbFields: Field[] = [
    { name: "mb_number", label: "MB number", required: true },
    {
      name: "project_id",
      label: "Project",
      type: "select",
      required: true,
      options: projectOptions,
    },
    { name: "contractor_id", label: "Contractor", type: "select", options: contractorOptions },
    {
      name: "work_order_id",
      label: "Against work order",
      type: "select",
      options: (wos.data ?? [])
        .filter((w) => !(w as any).is_void && !(w as any).deleted_at)
        .map((w) => ({ value: w.id, label: w.work_order_number })),
    },
    { name: "mb_date", label: "MB date", type: "date", required: true },
    { name: "total_amount", label: "Measured value (₹)", type: "number" },
    {
      name: "status",
      label: "Status",
      type: "select",
      options: ["draft", "submitted", "verified", "approved", "rejected"].map((s) => ({
        value: s,
        label: s,
      })),
    },
    { name: "remarks", label: "Remarks", type: "textarea" },
  ];

  const billFields: Field[] = [
    { name: "bill_number", label: "Bill number", required: true },
    {
      name: "project_id",
      label: "Project",
      type: "select",
      required: true,
      options: projectOptions,
    },
    {
      name: "contractor_id",
      label: "Contractor",
      type: "select",
      required: true,
      options: contractorOptions,
    },
    {
      name: "work_order_id",
      label: "Against work order",
      type: "select",
      options: (wos.data ?? [])
        .filter((w) => !(w as any).is_void && !(w as any).deleted_at)
        .map((w) => ({ value: w.id, label: w.work_order_number })),
    },
    { name: "bill_date", label: "Bill date", type: "date", required: true },
    { name: "gross_amount", label: "Gross amount (₹)", type: "number", required: true },
    { name: "deductions", label: "Deductions (₹)", type: "number" },
    {
      name: "status",
      label: "Status",
      type: "select",
      options: [
        "draft",
        "submitted",
        "verified",
        "approved",
        "md_approved",
        "payment_approved",
        "paid",
        "rejected",
      ].map((s) => ({ value: s, label: s.replace(/_/g, " ") })),
    },
    { name: "remarks", label: "Remarks", type: "textarea" },
  ];

  const paymentFields: Field[] = [
    {
      name: "project_id",
      label: "Project",
      type: "select",
      required: true,
      options: projectOptions,
    },
    {
      name: "contractor_id",
      label: "Contractor",
      type: "select",
      required: true,
      options: contractorOptions,
    },
    {
      name: "bill_id",
      label: "Against bill",
      type: "select",
      options: (bills.data ?? [])
        .filter((b) => !(b as any).is_void && !(b as any).deleted_at && b.status !== "rejected")
        .map((b) => ({ value: b.id, label: b.bill_number })),
    },
    { name: "payment_date", label: "Payment date", type: "date", required: true },
    { name: "amount", label: "Amount (₹)", type: "number", required: true },
    {
      name: "payment_source",
      label: "Pay from (Bank or Petty Cash) *",
      type: "select",
      required: true,
      options: [
        { value: "bank", label: "Bank Account" },
        { value: "petty_cash", label: "Petty Cash" },
      ],
    },
    {
      name: "payment_method",
      label: "Method",
      type: "select",
      options: ["bank", "cash", "upi", "cheque"].map((m) => ({ value: m, label: m })),
    },
    { name: "reference_number", label: "Reference number" },
    { name: "remarks", label: "Remarks", type: "textarea" },
  ];

  const billed = sum(filteredBills, (r) => r.net_amount);
  const paid = sum(filteredPayments, (r) => r.amount);

  return (
    <RequirePermission permission="canViewMaterialsAndContractors" label="Contractors">
    <div>
      <PageHeader
        title="Contractors"
        description="Work orders, measurement books, bills and payments."
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <StatCard
          label="Work order value"
          value={currency(sum(filteredWos, (r) => r.contract_amount))}
        />
        <StatCard label="Billed (net)" value={currency(billed)} tone="warning" />
        <StatCard label="Paid" value={currency(paid)} tone="success" />
        <StatCard label="Outstanding" value={currency(billed - paid)} tone="destructive" />
      </div>

      {/* Shared Filter Bar */}
      <div className="no-print mb-4 rounded-lg border bg-card p-3 flex flex-wrap items-end gap-3">
        <div>
          <Label className="mb-1.5 block text-xs font-medium">Project</Label>
          <Select value={projectFilter} onValueChange={setProjectFilter}>
            <SelectTrigger className="w-48 h-8 text-xs">
              <SelectValue placeholder="All Projects" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Projects</SelectItem>
              {projectOptions.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="mb-1.5 block text-xs font-medium">Contractor</Label>
          <Select value={contractorFilter} onValueChange={setContractorFilter}>
            <SelectTrigger className="w-48 h-8 text-xs">
              <SelectValue placeholder="All Contractors" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Contractors</SelectItem>
              {contractorOptions.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

                <div>
          <Label className="mb-1.5 block text-xs font-medium">Job Type</Label>
          <Select value={jobTypeFilter} onValueChange={setJobTypeFilter}>
            <SelectTrigger className="w-44 h-8 text-xs">
              <SelectValue placeholder="All Job Types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Job Types</SelectItem>
              {(jobTypes.data ?? []).map((j) => (
                <SelectItem key={j.id} value={j.id}>
                  {j.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {(projectFilter !== "all" || contractorFilter !== "all" || jobTypeFilter !== "all") && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setProjectFilter("all");
              setContractorFilter("all");
              setJobTypeFilter("all");
            }}
            className="h-8 px-2 text-xs"
          >
            <RotateCcw className="mr-1 size-3.5" /> Reset
          </Button>
        )}
      </div>

      <Tabs defaultValue="wo">
        <TabsList className="no-print">
          <TabsTrigger value="wo">Work orders</TabsTrigger>
          <TabsTrigger value="mb">Measurement books</TabsTrigger>
          <TabsTrigger value="bills">Bills</TabsTrigger>
          <TabsTrigger value="pending">
            Pending payments
            {(() => {
              const pendingCount = filteredBills.filter((b) => {
                const paid = filteredPayments
                  .filter((p) => p.bill_id === b.id)
                  .reduce((sum, p) => sum + (p.amount || 0), 0);
                return b.net_amount - paid > 0;
              }).length;
              return pendingCount > 0 ? (
                <span className="ml-1.5 rounded-full bg-destructive/10 px-1.5 py-0.2 text-[10px] font-semibold text-destructive">
                  {pendingCount}
                </span>
              ) : null;
            })()}
          </TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
          <TabsTrigger value="flow">Flow</TabsTrigger>
          {canModifyFinance && <TabsTrigger value="subpay">Other Payments</TabsTrigger>}
        </TabsList>

        {/* ================= WORK ORDERS ================= */}
        <TabsContent value="wo" className="mt-4 space-y-3">
          {canModifyFinance && (
            <FormDialog
              title="Issue work order"
              description="Award scope of work to a contractor for a project."
              trigger={
                <Button>
                  <Plus className="mr-2 size-4" /> New work order
                </Button>
              }
              submitting={saveWo.isPending}
              initial={{
                work_order_number: docNumber("WO"),
                wo_date: today(),
                status: "draft",
                rate: 0,
                quantity: 0,
              }}
              fields={woFields}
              onSubmit={async (values) => {
                await saveWo.mutateAsync({
                  values: {
                    ...values,
                    start_date: values["start_date"] || null,
                    end_date: values["end_date"] || null,
                    contract_amount: Number(values["contract_amount"] ?? 0),
                    job_type_id: values["job_type_id"] || null,
                    rate: Number(values["rate"] ?? 0),
                    quantity: Number(values["quantity"] ?? 0),
                  },
                });
              }}
            />
          )}

          {editingWo && (
            <FormDialog
              open={!!editingWo}
              onOpenChange={(v) => !v && setEditingWo(null)}
              title="Edit work order"
              fields={woFields}
              submitting={saveWo.isPending}
              initial={{
                work_order_number: editingWo.work_order_number,
                project_id: editingWo.project_id,
                contractor_id: editingWo.contractor_id,
                wo_date: editingWo.wo_date,
                contract_amount: editingWo.contract_amount,
                rate: editingWo.rate ?? 0,
                quantity: editingWo.quantity ?? 0,
                unit: editingWo.unit ?? "",
                start_date: editingWo.start_date ?? "",
                end_date: editingWo.end_date ?? "",
                status: editingWo.status,
                work_description: editingWo.work_description ?? "",
              }}
              onSubmit={async (values) => {
                await saveWo.mutateAsync({
                  id: editingWo.id,
                  values: {
                    ...values,
                    start_date: values["start_date"] || null,
                    end_date: values["end_date"] || null,
                    contract_amount: Number(values["contract_amount"] ?? 0),
                    rate: Number(values["rate"] ?? 0),
                    quantity: Number(values["quantity"] ?? 0),
                  },
                });
                setEditingWo(null);
              }}
            />
          )}

          {deletingWo && (
            <ConfirmDeleteDialog
              open={!!deletingWo}
              onOpenChange={(v) => !v && setDeletingWo(null)}
              title="Delete work order"
              tableName="work_orders"
              recordId={deletingWo.id}
              recordTitle={`Work Order: ${deletingWo.work_order_number}`}
              recordData={deletingWo}
              description={`Delete work order "${deletingWo.work_order_number}"? This action will be logged and the MD will be notified.`}
              onConfirm={async () => {
                await deleteWo.mutateAsync(deletingWo.id);
                setDeletingWo(null);
              }}
            />
          )}

          <DataTable
            rows={filteredWos}
            columns={woColumns}
            loading={wos.isLoading}
            exportName="brickweld-work-orders"
            exportTitle="Work Orders Report"
            exportDescription="Construction Project Control System — Work Orders Report"
            appliedFilters={{
              ...(projectFilter !== "all" ? { Project: projectName(projectFilter) } : {}),
              ...(contractorFilter !== "all"
                ? { Contractor: contractorName(contractorFilter) }
                : {}),
            }}
          />
        </TabsContent>

        {/* ================= MEASUREMENT BOOKS ================= */}
        <TabsContent value="mb" className="mt-4 space-y-3">
          {canModifySite && (
            <FormDialog
              title="Record measurement book"
              description="Capture measured work executed by a contractor."
              trigger={
                <Button>
                  <Plus className="mr-2 size-4" /> New MB
                </Button>
              }
              submitting={saveMb.isPending}
              initial={{
                mb_number: docNumber("MB"),
                mb_date: today(),
                status: "draft",
                total_amount: 0,
              }}
              fields={mbFields}
              onSubmit={async (values) => {
                await saveMb.mutateAsync({
                  values: {
                    ...values,
                    contractor_id: values["contractor_id"] || null,
                    work_order_id: values["work_order_id"] || null,
                    total_amount: Number(values["total_amount"] ?? 0),
                  },
                });
              }}
            />
          )}

          {editingMb && (
            <FormDialog
              open={!!editingMb}
              onOpenChange={(v) => !v && setEditingMb(null)}
              title="Edit measurement book"
              fields={mbFields}
              submitting={saveMb.isPending}
              initial={{
                mb_number: editingMb.mb_number,
                project_id: editingMb.project_id,
                contractor_id: editingMb.contractor_id ?? "",
                work_order_id: editingMb.work_order_id ?? "",
                mb_date: editingMb.mb_date,
                total_amount: editingMb.total_amount,
                status: editingMb.status,
                remarks: editingMb.remarks ?? "",
              }}
              onSubmit={async (values) => {
                await saveMb.mutateAsync({
                  id: editingMb.id,
                  values: {
                    ...values,
                    contractor_id: values["contractor_id"] || null,
                    work_order_id: values["work_order_id"] || null,
                    total_amount: Number(values["total_amount"] ?? 0),
                  },
                });
                setEditingMb(null);
              }}
            />
          )}

          {deletingMb && (
            <ConfirmDeleteDialog
              open={!!deletingMb}
              onOpenChange={(v) => !v && setDeletingMb(null)}
              title="Delete measurement book"
              tableName="measurement_books"
              recordId={deletingMb.id}
              recordTitle={`MB: ${deletingMb.mb_number}`}
              recordData={deletingMb}
              description={`Delete MB "${deletingMb.mb_number}"? This action will be logged and the MD will be notified.`}
              onConfirm={async () => {
                await deleteMb.mutateAsync(deletingMb.id);
                setDeletingMb(null);
              }}
            />
          )}

          <DataTable
            rows={filteredMbs}
            columns={mbColumns}
            loading={mbs.isLoading}
            exportName="brickweld-measurement-books"
            exportTitle="Measurement Books Report"
            exportDescription="Construction Project Control System — Measurement Books Report"
            appliedFilters={{
              ...(projectFilter !== "all" ? { Project: projectName(projectFilter) } : {}),
              ...(contractorFilter !== "all"
                ? { Contractor: contractorName(contractorFilter) }
                : {}),
            }}
          />
        </TabsContent>

        {/* ================= BILLS ================= */}
        <TabsContent value="bills" className="mt-4 space-y-3">
          {canModifyFinance && (
            <FormDialog
              title="Raise contractor bill"
              description="Bill approved measurements with deductions and retention."
              trigger={
                <Button>
                  <Plus className="mr-2 size-4" /> New bill
                </Button>
              }
              submitting={saveBill.isPending}
              initial={{
                bill_number: docNumber("CB"),
                bill_date: today(),
                status: "draft",
                deductions: 0,
              }}
              fields={billFields}
              onSubmit={async (values) => {
                const gross = Number(values["gross_amount"] ?? 0);
                const deductions = Number(values["deductions"] ?? 0);
                if (gross <= 0) {
                  toast.error("Gross bill amount must be greater than zero.");
                  return;
                }
                if (deductions > gross) {
                  toast.error("Deductions cannot exceed gross amount.");
                  return;
                }
                await saveBill.mutateAsync({
                  values: {
                    ...values,
                    work_order_id: values["work_order_id"] || null,
                    mb_ids: [],
                    gross_amount: gross,
                    deductions,
                    net_amount: gross - deductions,
                  },
                });
              }}
            />
          )}

          {editingBill && (
            <FormDialog
              open={!!editingBill}
              onOpenChange={(v) => !v && setEditingBill(null)}
              title="Edit contractor bill"
              fields={billFields}
              submitting={saveBill.isPending}
              initial={{
                bill_number: editingBill.bill_number,
                project_id: editingBill.project_id,
                contractor_id: editingBill.contractor_id,
                work_order_id: editingBill.work_order_id ?? "",
                bill_date: editingBill.bill_date,
                gross_amount: editingBill.gross_amount,
                deductions: editingBill.deductions,
                status: editingBill.status,
                remarks: editingBill.remarks ?? "",
              }}
              onSubmit={async (values) => {
                const gross = Number(values["gross_amount"] ?? 0);
                const deductions = Number(values["deductions"] ?? 0);
                await saveBill.mutateAsync({
                  id: editingBill.id,
                  values: {
                    ...values,
                    work_order_id: values["work_order_id"] || null,
                    gross_amount: gross,
                    deductions,
                    net_amount: gross - deductions,
                  },
                });
                setEditingBill(null);
              }}
            />
          )}

          {deletingBill && (
            <ConfirmDeleteDialog
              open={!!deletingBill}
              onOpenChange={(v) => !v && setDeletingBill(null)}
              title="Delete bill"
              tableName="contractor_bills"
              recordId={deletingBill.id}
              recordTitle={`Bill: ${deletingBill.bill_number}`}
              recordData={deletingBill}
              description={`Delete bill "${deletingBill.bill_number}"? This action will be logged and the MD will be notified.`}
              onConfirm={async () => {
                await deleteBill.mutateAsync(deletingBill.id);
                setDeletingBill(null);
              }}
            />
          )}

          <DataTable
            rows={filteredBills}
            columns={billColumns}
            loading={bills.isLoading}
            exportName="brickweld-contractor-bills"
            exportTitle="Contractor Bills Report"
            exportDescription="Construction Project Control System — Contractor Bills Report"
            appliedFilters={{
              ...(projectFilter !== "all" ? { Project: projectName(projectFilter) } : {}),
              ...(contractorFilter !== "all"
                ? { Contractor: contractorName(contractorFilter) }
                : {}),
            }}
          />
        </TabsContent>

        {/* ================= PENDING PAYMENTS ================= */}
        <TabsContent value="pending" className="mt-4 space-y-3">
          <div className="rounded-md bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200 border border-amber-500/20">
            Bills with an outstanding balance due, prioritized by age. Showing party name, project, bill details, and age in days.
          </div>
          <DataTable
            rows={(() => {
              const todayTime = new Date().getTime();
              return filteredBills
                .map((bill) => {
                  const paid = (payments.data ?? [])
                    .filter((p) => p.bill_id === bill.id && !(p as any).is_void && !(p as any).deleted_at)
                    .reduce((sum, p) => sum + (p.amount || 0), 0);
                  const balanceDue = bill.net_amount - paid;
                  const billTime = new Date(bill.bill_date).getTime();
                  const ageInDays = isNaN(billTime)
                    ? 0
                    : Math.max(0, Math.floor((todayTime - billTime) / (1000 * 60 * 60 * 24)));
                  return {
                    ...bill,
                    paidAmount: paid,
                    balanceDue,
                    ageInDays,
                  };
                })
                .filter((b) => b.balanceDue > 0)
                .sort((a, b) => b.ageInDays - a.ageInDays);
            })()}
            columns={[
              {
                header: "Contractor (Party)",
                cell: (r) => (
                  <div>
                    <button
                      type="button"
                      onClick={() => setContractor360Id(r.contractor_id)}
                      className="font-semibold text-primary hover:underline text-left"
                      title="Open Contractor 360° Ledger & Statement PDF"
                    >
                      {contractorName(r.contractor_id)}
                    </button>
                    <span className="block text-[11px] text-muted-foreground font-mono">
                      {r.bill_number}
                    </span>
                  </div>
                ),
                value: (r) => contractorName(r.contractor_id),
              },
              {
                header: "Project",
                cell: (r) => projectName(r.project_id),
                value: (r) => projectName(r.project_id),
              },
              {
                header: "Bill Date",
                cell: (r) => dateFmt(r.bill_date),
                value: (r) => r.bill_date,
              },
              {
                header: "Age",
                cell: (r) => (
                  <span
                    className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold ${
                      r.ageInDays > 30
                        ? "bg-destructive/10 text-destructive"
                        : r.ageInDays > 14
                        ? "bg-amber-100 text-amber-800"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {r.ageInDays} {r.ageInDays === 1 ? "day" : "days"}
                  </span>
                ),
                value: (r) => r.ageInDays,
              },
              {
                header: "Net Bill",
                cell: (r) => currency(r.net_amount),
                value: (r) => r.net_amount,
                className: "text-right",
              },
              {
                header: "Paid",
                cell: (r) => currency(r.paidAmount),
                value: (r) => r.paidAmount,
                className: "text-right tabular-nums text-emerald-700",
              },
              {
                header: "Balance Due",
                cell: (r) => (
                  <span className="font-bold text-destructive tabular-nums">
                    {currency(r.balanceDue)}
                  </span>
                ),
                value: (r) => r.balanceDue,
                className: "text-right",
              },
            ]}
            loading={bills.isLoading}
            exportName="brickweld-contractor-pending-payments"
            exportTitle="Pending Contractor Payments Report"
            exportDescription="Aged outstanding balances due to contractors"
            appliedFilters={{
              Status: "Unpaid / Part-paid only",
              ...(projectFilter !== "all" ? { Project: projectName(projectFilter) } : {}),
              ...(contractorFilter !== "all"
                ? { Contractor: contractorName(contractorFilter) }
                : {}),
            }}
          />
        </TabsContent>

        {/* ================= PAYMENTS ================= */}
        <TabsContent value="payments" className="mt-4 space-y-3">
          {canModifyFinance && (
            <div className="flex flex-wrap items-center gap-2">
              <FormDialog
                title="Record payment"
                description="Log a payment released against a contractor bill."
                trigger={
                  <Button>
                    <Plus className="mr-2 size-4" /> New payment
                  </Button>
                }
                submitting={savePayment.isPending}
                initial={{ payment_date: today(), payment_method: "bank", payment_source: "bank" }}
                fields={paymentFields}
                onSubmit={async (values) => {
                  await savePayment.mutateAsync({
                    values: {
                      ...values,
                      bill_id: values["bill_id"] || null,
                      amount: Number(values["amount"] ?? 0),
                      payment_source: values["payment_source"],
                    },
                  });
                }}
              />
              <GroupPaymentDialog
                contractors={contractors.data ?? []}
                projects={projects.data ?? []}
                workOrders={wos.data ?? []}
                bills={bills.data ?? []}
                existingPayments={payments.data ?? []}
                jobTypes={jobTypes.data ?? []}
                defaultMode="multi_project"
              />
            </div>
          )}

          {editingPayment && (
            <FormDialog
              open={!!editingPayment}
              onOpenChange={(v) => !v && setEditingPayment(null)}
              title="Edit payment"
              fields={paymentFields}
              submitting={savePayment.isPending}
              initial={{
                project_id: editingPayment.project_id,
                contractor_id: editingPayment.contractor_id,
                bill_id: editingPayment.bill_id ?? "",
                payment_date: editingPayment.payment_date,
                amount: editingPayment.amount,
                payment_method: editingPayment.payment_method ?? "bank",
                payment_source: (editingPayment as any).payment_source ?? "bank",
                reference_number: editingPayment.reference_number ?? "",
                remarks: editingPayment.remarks ?? "",
              }}
              onSubmit={async (values) => {
                await savePayment.mutateAsync({
                  id: editingPayment.id,
                  values: {
                    ...values,
                    bill_id: values["bill_id"] || null,
                    amount: Number(values["amount"] ?? 0),
                  },
                });
                setEditingPayment(null);
              }}
            />
          )}

          {deletingPayment && (
            <ConfirmDeleteDialog
              open={!!deletingPayment}
              onOpenChange={(v) => !v && setDeletingPayment(null)}
              title="Delete payment"
              tableName="contractor_payments"
              recordId={deletingPayment.id}
              recordTitle={`Contractor Payment: ${currency(deletingPayment.amount)}`}
              recordData={deletingPayment}
              description={`Delete payment of ${currency(deletingPayment.amount)}? This action will be logged and the MD will be notified.`}
              onConfirm={async () => {
                await deletePayment.mutateAsync(deletingPayment.id);
                setDeletingPayment(null);
              }}
            />
          )}

          <DataTable
            rows={filteredPayments}
            columns={paymentColumns}
            loading={payments.isLoading}
            exportName="brickweld-contractor-payments"
            exportTitle="Contractor Payments Report"
            exportDescription="Construction Project Control System — Contractor Payments Report"
            appliedFilters={{
              ...(projectFilter !== "all" ? { Project: projectName(projectFilter) } : {}),
              ...(contractorFilter !== "all"
                ? { Contractor: contractorName(contractorFilter) }
                : {}),
            }}
          />
        </TabsContent>

        {/* ================= FLOW TRACKER ================= */}
        <TabsContent value="flow" className="mt-4">
          <div className="rounded-lg border bg-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/50">
                <tr>
                  <th className="p-3 text-left font-medium">Work Order</th>
                  <th className="p-3 text-left font-medium">Project</th>
                  <th className="p-3 text-left font-medium">Contractor</th>
                  <th className="p-3 text-right font-medium">WO Value</th>
                  <th className="p-3 text-right font-medium">MB Measured</th>
                  <th className="p-3 text-right font-medium">Billed (Net)</th>
                  <th className="p-3 text-right font-medium">Paid</th>
                  <th className="p-3 text-right font-medium">Outstanding</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredWos.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-muted-foreground">
                      No work orders found. Add work orders to see the flow.
                    </td>
                  </tr>
                ) : (
                  filteredWos.map((wo) => {
                    const woMbs = (mbs.data ?? []).filter(
                      (m) => m.work_order_id === wo.id && !(m as any).deleted_at && !(m as any).is_void
                    );
                    const woBills = (bills.data ?? []).filter(
                      (b) =>
                        b.work_order_id === wo.id &&
                        !(b as any).deleted_at &&
                        !(b as any).is_void &&
                        b.status !== "rejected"
                    );
                    const woPaid = (payments.data ?? [])
                      .filter(
                        (p) =>
                          !(p as any).deleted_at &&
                          !(p as any).is_void &&
                          (woBills.some((b) => b.id === p.bill_id) || (p as any).work_order_id === wo.id)
                      )
                      .reduce((acc, p) => acc + p.amount, 0);
                    const mbTotal = woMbs.reduce((acc, m) => acc + m.total_amount, 0);
                    const billTotal = woBills.reduce((acc, b) => acc + b.net_amount, 0);
                    const outstanding = billTotal - woPaid;
                    return (
                      <tr key={wo.id} className="hover:bg-muted/30">
                        <td className="p-3 font-mono text-xs">{wo.work_order_number}</td>
                        <td className="p-3">{projectName(wo.project_id)}</td>
                        <td className="p-3">{contractorName(wo.contractor_id)}</td>
                        <td className="p-3 text-right tabular-nums">{currency(wo.contract_amount)}</td>
                        <td className="p-3 text-right tabular-nums">{currency(mbTotal)}</td>
                        <td className="p-3 text-right tabular-nums">{currency(billTotal)}</td>
                        <td className="p-3 text-right tabular-nums text-emerald-700">{currency(woPaid)}</td>
                        <td className={`p-3 text-right tabular-nums font-medium ${outstanding > 0 ? "text-destructive" : outstanding < 0 ? "text-purple-700" : "text-muted-foreground"}`}>
                          {outstanding < 0 ? `Overpaid (${currency(Math.abs(outstanding))})` : currency(outstanding)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {filteredWos.length > 0 && (
                <tfoot className="border-t bg-muted/50 font-semibold">
                  <tr>
                    <td colSpan={3} className="p-3">Total</td>
                    <td className="p-3 text-right tabular-nums">
                      {currency(filteredWos.reduce((a, w) => a + w.contract_amount, 0))}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {currency(
                        filteredWos.reduce((a, wo) => {
                          const woMbs = (mbs.data ?? []).filter(
                            (m) => m.work_order_id === wo.id && !(m as any).deleted_at && !(m as any).is_void
                          );
                          return a + woMbs.reduce((s, m) => s + m.total_amount, 0);
                        }, 0)
                      )}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {currency(
                        filteredWos.reduce((a, wo) => {
                          const woBills = (bills.data ?? []).filter(
                            (b) =>
                              b.work_order_id === wo.id &&
                              !(b as any).deleted_at &&
                              !(b as any).is_void &&
                              b.status !== "rejected"
                          );
                          return a + woBills.reduce((s, b) => s + b.net_amount, 0);
                        }, 0)
                      )}
                    </td>
                    <td className="p-3 text-right tabular-nums text-emerald-700">
                      {currency(
                        filteredWos.reduce((a, wo) => {
                          const woBills = (bills.data ?? []).filter(
                            (b) =>
                              b.work_order_id === wo.id &&
                              !(b as any).deleted_at &&
                              !(b as any).is_void &&
                              b.status !== "rejected"
                          );
                          const woPaid = (payments.data ?? [])
                            .filter(
                              (p) =>
                                !(p as any).deleted_at &&
                                !(p as any).is_void &&
                                (woBills.some((b) => b.id === p.bill_id) || (p as any).work_order_id === wo.id)
                            )
                            .reduce((s, p) => s + p.amount, 0);
                          return a + woPaid;
                        }, 0)
                      )}
                    </td>
                    <td className="p-3 text-right tabular-nums text-destructive">
                      {currency(
                        filteredWos.reduce((a, wo) => {
                          const woBills = (bills.data ?? []).filter(
                            (b) =>
                              b.work_order_id === wo.id &&
                              !(b as any).deleted_at &&
                              !(b as any).is_void &&
                              b.status !== "rejected"
                          );
                          const billTotal = woBills.reduce((s, b) => s + b.net_amount, 0);
                          const woPaid = (payments.data ?? [])
                            .filter(
                              (p) =>
                                !(p as any).deleted_at &&
                                !(p as any).is_void &&
                                (woBills.some((b) => b.id === p.bill_id) || (p as any).work_order_id === wo.id)
                            )
                            .reduce((s, p) => s + p.amount, 0);
                          return a + (billTotal - woPaid);
                        }, 0)
                      )}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </TabsContent>
        {/* ================= OTHER PAYMENTS (SUBCONTRACTORS) ================= */}
        {canModifyFinance && (
          <TabsContent value="subpay" className="mt-4 space-y-3">
            <FormDialog
              title="Add other payment"
              description="Record a payment to a painter, electrician, vendor or any ad-hoc subcontractor."
              trigger={
                <Button>
                  <Plus className="mr-2 size-4" /> New other payment
                </Button>
              }
              submitting={saveSubPay.isPending}
              initial={{ payment_date: today(), status: "pending", week_start_date: today(), payment_source: "bank" }}
              fields={[
                { name: "name", label: "Name / Description", required: true },
                { name: "work_description", label: "Work details", type: "textarea" },
                { name: "payment_date", label: "Payment date", type: "date", required: true },
                {
                  name: "week_start_date",
                  label: "Week start (Monday)",
                  type: "date",
                  required: true,
                },
                { name: "project_id", label: "Project", type: "select", options: projectOptions },
                { name: "amount", label: "Amount (₹)", type: "number", required: true },
    {
      name: "payment_source",
      label: "Pay from (Bank or Petty Cash) *",
      type: "select",
      required: true,
      options: [
        { value: "bank", label: "Bank Account" },
        { value: "petty_cash", label: "Petty Cash" },
      ],
    },
                {
                  name: "payment_method",
                  label: "Method",
                  type: "select",
                  options: ["cash", "bank", "upi", "cheque", "other"].map((m) => ({ value: m, label: m.toUpperCase() })),
                },
                { name: "reference_number", label: "Reference number (Cheque # / UTR)" },
                {
                  name: "status",
                  label: "Status",
                  type: "select",
                  options: [
                    { value: "pending", label: "Pending" },
                    { value: "job_done", label: "Job done" },
                  ],
                },
                { name: "remarks", label: "Remarks", type: "textarea" },
              ]}
              onSubmit={async (values) => {
                await saveSubPay.mutateAsync({
                  values: {
                    ...values,
                    project_id: values["project_id"] || null,
                    amount: Number(values["amount"] ?? 0),
                    payment_source: values["payment_source"],
                  },
                });
              }}
            />

            {editingSubPay && (
              <FormDialog
                open={!!editingSubPay}
                onOpenChange={(v) => !v && setEditingSubPay(null)}
                title="Edit other payment"
                submitting={saveSubPay.isPending}
                fields={[
                  { name: "name", label: "Name / Description", required: true },
                  { name: "work_description", label: "Work details", type: "textarea" },
                  { name: "payment_date", label: "Payment date", type: "date", required: true },
                  {
                    name: "week_start_date",
                    label: "Week start (Monday)",
                    type: "date",
                    required: true,
                  },
                  {
                    name: "project_id",
                    label: "Project",
                    type: "select",
                    options: projectOptions,
                  },
                  { name: "amount", label: "Amount (₹)", type: "number", required: true },
    {
      name: "payment_source",
      label: "Pay from (Bank or Petty Cash) *",
      type: "select",
      required: true,
      options: [
        { value: "bank", label: "Bank Account" },
        { value: "petty_cash", label: "Petty Cash" },
      ],
    },
                  {
                    name: "payment_method",
                    label: "Method",
                    type: "select",
                    options: ["cash", "bank", "upi", "cheque", "other"].map((m) => ({ value: m, label: m.toUpperCase() })),
                  },
                  { name: "reference_number", label: "Reference number (Cheque # / UTR)" },
                  {
                    name: "status",
                    label: "Status",
                    type: "select",
                    options: [
                      { value: "pending", label: "Pending" },
                      { value: "job_done", label: "Job done" },
                    ],
                  },
                  { name: "remarks", label: "Remarks", type: "textarea" },
                ]}
                initial={{
                  name: editingSubPay.name,
                  work_description: editingSubPay.work_description ?? "",
                  payment_date: editingSubPay.payment_date,
                  week_start_date: editingSubPay.week_start_date,
                  project_id: editingSubPay.project_id ?? "",
                  amount: editingSubPay.amount,
                  payment_method: editingSubPay.payment_method ?? "cash",
                  reference_number: editingSubPay.reference_number ?? "",
                  status: editingSubPay.status,
                  remarks: editingSubPay.remarks ?? "",
                }}
                onSubmit={async (values) => {
                  await saveSubPay.mutateAsync({
                    id: editingSubPay.id,
                    values: {
                      ...values,
                      project_id: values["project_id"] || null,
                    amount: Number(values["amount"] ?? 0),
                    payment_source: values["payment_source"],
                    },
                  });
                  setEditingSubPay(null);
                }}
              />
            )}

            {deletingSubPay && (
              <ConfirmDeleteDialog
                open={!!deletingSubPay}
                onOpenChange={(v) => !v && setDeletingSubPay(null)}
                title="Delete other payment"
              tableName="subcontractor_payments"
              recordId={deletingSubPay.id}
              recordTitle={`Subcontractor Payment: ${deletingSubPay.name} (${currency(deletingSubPay.amount)})`}
              recordData={deletingSubPay}
              description={`Delete payment "${deletingSubPay.name}" (${currency(deletingSubPay.amount)})? This action will be logged and the MD will be notified.`}
                onConfirm={async () => {
                  await deleteSubPay.mutateAsync(deletingSubPay.id);
                  setDeletingSubPay(null);
                }}
              />
            )}

            <DataTable
              rows={filteredSubPays}
              loading={subPays.isLoading}
              exportName="brickweld-other-payments"
              exportTitle="Other Payments Report"
              exportDescription="Subcontractor & vendor ad-hoc payments"
              columns={[
                {
                  header: "Date",
                  cell: (r: SubPay) => dateFmt(r.payment_date),
                  value: (r: SubPay) => r.payment_date,
                },
                {
                  header: "Week start",
                  cell: (r: SubPay) => dateFmt(r.week_start_date),
                  value: (r: SubPay) => r.week_start_date,
                },
                {
                  header: "Name / Description",
                  cell: (r: SubPay) => (
                    <div>
                      <p className="font-medium">{r.name}</p>
                      {r.work_description && (
                        <p className="text-[11px] text-muted-foreground">{r.work_description}</p>
                      )}
                    </div>
                  ),
                  value: (r: SubPay) => r.name,
                },
                {
                  header: "Project",
                  cell: (r: SubPay) => projectName(r.project_id),
                  value: (r: SubPay) => projectName(r.project_id),
                },
                {
                  header: "Method",
                  cell: (r: SubPay) => (
                    <span className={r.payment_method ? "capitalize text-xs font-medium" : "text-muted-foreground italic text-xs"}>
                      {r.payment_method || "Not recorded"}
                    </span>
                  ),
                  value: (r: SubPay) => r.payment_method || "Not recorded",
                },
                {
                  header: "Reference",
                  cell: (r: SubPay) => (
                    <span className={r.reference_number ? "font-mono text-xs" : "text-muted-foreground italic text-xs"}>
                      {r.reference_number || "Not recorded"}
                    </span>
                  ),
                  value: (r: SubPay) => r.reference_number || "Not recorded",
                },
                {
                  header: "Status",
                  cell: (r: SubPay) => (
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        r.status === "job_done"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {r.status === "job_done" ? "Job done" : "Pending"}
                    </span>
                  ),
                  value: (r: SubPay) => r.status,
                },
                {
                  header: "Amount",
                  cell: (r: SubPay) => currency(r.amount),
                  value: (r: SubPay) => r.amount,
                  className: "text-right font-semibold",
                },
                {
                  header: "Actions",
                  className: "text-right w-24",
                  cell: (r: SubPay) => (
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        onClick={() => setEditingSubPay(r)}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 text-destructive hover:text-destructive"
                        onClick={() => setDeletingSubPay(r)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  ),
                },
              ]}
            />

            {filteredSubPays.length > 0 && (
              <div className="flex justify-end rounded-lg border bg-muted/40 px-4 py-2">
                <span className="text-sm font-semibold">
                  Grand total:{" "}
                  <span className="font-mono">{currency(sum(filteredSubPays, (r) => r.amount))}</span>
                </span>
              </div>
            )}
          </TabsContent>
        )}
      </Tabs>

      {/* Zoho Books Contractor 360° Workspace & Statement PDF Dialog */}
      {contractor360Id && (
        <Party360Dialog
          open={!!contractor360Id}
          onOpenChange={(v) => !v && setContractor360Id(null)}
          partyType="contractor"
          partyId={contractor360Id}
          initialTab="statement"
        />
      )}

      {/* Zoho Books Printable A4 Document & Payment Voucher Modal */}
      <PrintableVoucherDialog
        open={!!voucherModalData}
        onOpenChange={(v) => !v && setVoucherModalData(null)}
        data={voucherModalData}
      />
    </div>
    </RequirePermission>
  );
}
