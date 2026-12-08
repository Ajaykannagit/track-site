import { MdInvestmentDialog } from "@/components/MdInvestmentDialog";
import { useAccountBalances } from "@/lib/db";
import { Landmark, AlertCircle } from "lucide-react";
import { ConfirmVoidDialog } from "@/components/ConfirmVoidDialog";
import { VoidToggle, VoidBadge } from "@/components/VoidControls";
import { Ban } from "lucide-react";
import { PrintableClientReceipt, type PrintableReceiptData } from "@/components/PrintableClientReceipt";
import { useSharedProjectFilter } from "@/hooks/useSharedProjectFilter";
import { useRowMarkers, getRowMarkerClass } from "@/hooks/useRowMarkers";
import { RowMarkerBadge, RowMarkerLegend } from "@/components/RowMarkerBadge";
import { RequirePermission } from "@/components/RequirePermission";
import { useCallback, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { BookOpen, HandCoins, Info, Pencil, Plus, Printer, RotateCcw, Trash2, BarChart3 } from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import { DataTable, StatCard, type Column } from "@/components/DataTable";
import { FormDialog, type Field } from "@/components/FormDialog";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { currency, dateFmt, monthStart, today } from "@/lib/format";
import { ChangeHistoryDialog } from "@/components/ChangeHistoryDialog";
import { logAuditEntry, logRecordFieldDiffs } from "@/lib/audit";
import { MultiExpenseDialog } from "@/components/MultiExpenseDialog";
import { AccountSummaryTab, type AccountHeadTransaction } from "@/components/AccountSummaryTab";
import { PassbookLedgerTab, type RawPassbookEvent } from "@/components/PassbookLedgerTab";
import { Party360Dialog, type Party360Type } from "@/components/Party360Dialog";
import { PrintableVoucherDialog, type PrintableVoucherData } from "@/components/PrintableVoucherDialog";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";

export const Route = createFileRoute("/_authenticated/accounts")({
  head: () => ({
    meta: [
      { title: "Accounts & Cash — Brickweld Pvt Ltd" },
      {
        name: "description",
        content:
          "Site expenses, petty cash closing and daily cash position for every construction project.",
      },
      { property: "og:title", content: "Accounts & Cash — Brickweld Pvt Ltd" },
      {
        property: "og:description",
        content: "Track site expenses and daily cash closing balances.",
      },
    ],
  }),
  component: AccountsPage,
});

type Expense = {
  id: string;
  expense_date: string;
  project_id: string | null;
  category: string;
  material_name?: string | null;
  description: string | null;
  amount: number;
  payment_method: string | null;
};

type Closing = {
  id: string;
  closing_date: string;
  project_id: string | null;
  account_type?: string | null;
  opening_cash: number;
  cash_received: number;
  cash_expenses: number;
  other_transactions: number;
  closing_cash: number;
  remarks: string | null;
};

type Transfer = {
  id: string;
  transfer_date: string;
  project_id: string | null;
  from_account: string;
  to_account: string;
  amount: number;
  reference_number: string | null;
  remarks: string | null;
};

type ClientPayment = {
  id: string;
  receipt_number: string;
  project_id: string;
  client_id: string | null;
  amount: number;
  payment_date: string;
  payment_method: string;
  payment_source?: string | null;
  reference_number: string | null;
  payment_category: string;
  invoice_reference: string | null;
  notes: string | null;
  status: string;
  account_type: string;
  created_at: string;
};


// ============================================================
// Opening Balances Tab (editable by MD or Accounts)
// ============================================================
function OpeningBalancesTab() {
  const { isMD, canWriteFinance } = useAuth();
  const canEdit = isMD || canWriteFinance;
  const { data: balances, isLoading, refetch } = useRows<{
    id: string;
    account_type: string;
    opening_balance: number;
    as_of_date: string;
  }>("account_opening_balances", { order: { col: "account_type" } });

  const saveBalance = useSaveRow("account_opening_balances", "Opening Balance");

  const [editingBalance, setEditingBalance] = useState<{ id: string; account_type: string; opening_balance: number; as_of_date: string } | null>(null);

  const balanceFields: Field[] = [
    {
      name: "account_type",
      label: "Account",
      type: "select",
      required: true,
      options: [
        { value: "bank", label: "Bank Account" },
        { value: "petty_cash", label: "Petty Cash" },
      ],
    },
    { name: "opening_balance", label: "Opening Balance (₹)", type: "number", required: true },
    { name: "as_of_date", label: "As of Date", type: "date", required: true },
  ];

  return (
    <TabsContent value="opening_balances" className="mt-4 space-y-4">
      <div>
        <h3 className="text-sm font-bold">Bank &amp; Petty Cash Opening Balances</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          Set the starting balance for Bank and Petty Cash. This is the initial amount before any transactions.
          The running balance (shown in stat cards) is calculated as: Opening + All Inflows − All Outflows.
        </p>
      </div>

      <div className="rounded-md border border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/30 p-3 text-xs text-blue-800 dark:text-blue-300">
        <strong>How Opening Balances relate to Cash Closing:</strong> Opening Balances are the system's starting point (set once at go-live).
        Cash Closing records are daily/periodic reconciliation entries for auditing purposes — they do not affect the running balance calculation.
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading...</p>
        ) : (
          (balances ?? []).map((bal) => (
            <div key={bal.id} className="rounded-lg border bg-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm flex items-center gap-1.5">
                  <Landmark className="size-4 text-primary" />
                  {bal.account_type === "bank" ? "Bank Account" : "Petty Cash"}
                </span>
                {canEdit && (
                  <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setEditingBalance(bal)}>
                    <Pencil className="size-3 mr-1" /> Edit
                  </Button>
                )}
              </div>
              <div className="text-2xl font-mono font-bold text-foreground">
                {currency(bal.opening_balance)}
              </div>
              <div className="text-[11px] text-muted-foreground">
                As of: {dateFmt(bal.as_of_date)}
              </div>
            </div>
          ))
        )}
      </div>

      {editingBalance && (
        <FormDialog
          open={!!editingBalance}
          onOpenChange={(v) => !v && setEditingBalance(null)}
          title={`Edit Opening Balance — ${editingBalance.account_type === "bank" ? "Bank Account" : "Petty Cash"}`}
          fields={balanceFields}
          submitting={saveBalance.isPending}
          initial={{
            account_type: editingBalance.account_type,
            opening_balance: editingBalance.opening_balance,
            as_of_date: editingBalance.as_of_date,
          }}
          onSubmit={async (values) => {
            await saveBalance.mutateAsync({
              id: editingBalance.id,
              values: {
                account_type: values["account_type"],
                opening_balance: Number(values["opening_balance"] ?? 0),
                as_of_date: values["as_of_date"],
                updated_at: new Date().toISOString(),
              },
            });
            setEditingBalance(null);
            refetch();
          }}
        />
      )}
    </TabsContent>
  );
}

function AccountsPage() {
  const { canWriteFinance, isMD } = useAuth();
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());

  // Edit / Delete states
  const [multiExpenseOpen, setMultiExpenseOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [deletingExpense, setDeletingExpense] = useState<Expense | null>(null);

  const [editingClosing, setEditingClosing] = useState<Closing | null>(null);
  const [deletingClosing, setDeletingClosing] = useState<Closing | null>(null);

  const [editingTransfer, setEditingTransfer] = useState<Transfer | null>(null);
  const [mdInvestmentOpen, setMdInvestmentOpen] = useState(false);
  const { data: liveBalances, isError: balancesError } = useAccountBalances();
  const mdInvestments = useRows<any>("md_investments", {
    order: { col: "investment_date", asc: false },
  });
  const [deletingTransfer, setDeletingTransfer] = useState<Transfer | null>(null);

  const [editingPayment, setEditingPayment] = useState<ClientPayment | null>(null);
  const [voidingTarget, setVoidingTarget] = useState<{ table: string; id: string; title: string; isVoid: boolean; label: string } | null>(null);
  const [showVoided, setShowVoided] = useState(false);
  const [addPaymentOpen, setAddPaymentOpen] = useState(false);
  const [printingPayment, setPrintingPayment] = useState<PrintableReceiptData | null>(null);
  const [party360Target, setParty360Target] = useState<{ type: Party360Type; id: string } | null>(null);
  const [voucherModalData, setVoucherModalData] = useState<PrintableVoucherData | null>(null);

  const projects = useRows<{ id: string; name: string }>("projects_view", { select: "id,name" });
  const projectIds = useMemo(() => (projects.data ?? []).map((p) => p.id), [projects.data]);
  const [sharedProjectFilter, setSharedProjectFilter] = useSharedProjectFilter(projectIds);

  // Filters - project filter unified and synced across Materials & Accounts
  const expenseProjectFilter = sharedProjectFilter;
  const setExpenseProjectFilter = setSharedProjectFilter;
  const closingProjectFilter = sharedProjectFilter;
  const setClosingProjectFilter = setSharedProjectFilter;
  const transferProjectFilter = sharedProjectFilter;
  const setTransferProjectFilter = setSharedProjectFilter;
  const paymentProjectFilter = sharedProjectFilter;
  const setPaymentProjectFilter = setSharedProjectFilter;
  const ledgerProjectFilter = sharedProjectFilter;
  const setLedgerProjectFilter = setSharedProjectFilter;

  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<string>("all");
  const [showAllPayments, setShowAllPayments] = useState(false);
  const [closingAccountFilter, setClosingAccountFilter] = useState<string>("all");
  const [paymentCategoryFilter, setPaymentCategoryFilter] = useState<string>("all");
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<string>("all");


  const categories = useRows<{ id: string; name: string }>("expense_categories", {
    select: "id,name",
  });

  const expenses = useRows<Expense>("expenses", {
    filters: [
      { col: "expense_date", op: "gte", value: from },
      { col: "expense_date", op: "lte", value: to },
    ],
    order: { col: "expense_date" },
    limit: 500,
  });
  const expenseMarkers = useRowMarkers("expenses", (expenses.data ?? []).map((e) => e.id));
  const closings = useRows<Closing>("cash_closing", {
    filters: [
      { col: "closing_date", op: "gte", value: from },
      { col: "closing_date", op: "lte", value: to },
    ],
    order: { col: "closing_date" },
    limit: 500,
  });
  const transfers = useRows<Transfer>("account_transfers", {
    filters: [
      { col: "transfer_date", op: "gte", value: from },
      { col: "transfer_date", op: "lte", value: to },
    ],
    order: { col: "transfer_date" },
    limit: 500,
  });
  const clientPayments = useRows<ClientPayment>("client_payments", {
    filters: [
      { col: "payment_date", op: "gte", value: from },
      { col: "payment_date", op: "lte", value: to },
    ],
    order: { col: "payment_date", asc: false },
    limit: 500,
  });

  // Queries for Unified Ledger (R9)
  const contractors = useRows<{ id: string; name: string }>("contractors", { select: "id,name" });
  const suppliers = useRows<{ id: string; name: string }>("suppliers", { select: "id,name" });
  const teams = useRows<{ id: string; name: string }>("teams", { select: "id,name" });
  const employees = useRows<{ id: string; full_name: string }>("employees_view", { select: "id,full_name" });

  const supplierPayments = useRows<{
    id: string;
    project_id: string;
    supplier_id: string;
    payment_date: string;
    amount: number;
    payment_method: string | null;
    reference_number: string | null;
    remarks: string | null;
  payment_source: string;
  }>("supplier_payments", {
    filters: [
      { col: "payment_date", op: "gte", value: from },
      { col: "payment_date", op: "lte", value: to },
    ],
    order: { col: "payment_date", asc: false },
    limit: 500,
  });

  const contractorPayments = useRows<{
    id: string;
    project_id: string;
    contractor_id: string;
    payment_date: string;
    amount: number;
    payment_method: string | null;
    reference_number: string | null;
    remarks: string | null;
  payment_source: string;
  }>("contractor_payments", {
    filters: [
      { col: "payment_date", op: "gte", value: from },
      { col: "payment_date", op: "lte", value: to },
    ],
    order: { col: "payment_date", asc: false },
    limit: 500,
  });

  const subcontractorPayments = useRows<{
    id: string;
    name: string;
    project_id: string | null;
    payment_date: string;
    amount: number;
    payment_method: string | null;
    reference_number: string | null;
    remarks: string | null;
  payment_source: string;
  }>("subcontractor_payments", {
    filters: [
      { col: "payment_date", op: "gte", value: from },
      { col: "payment_date", op: "lte", value: to },
    ],
    order: { col: "payment_date", asc: false },
    limit: 500,
  });

  const wagePayments = useRows<{
    id: string;
    team_id: string;
    payment_date: string;
    amount: number;
    payment_method: string | null;
    reference_number: string | null;
    notes: string | null;
  payment_source: string;
  }>("wage_payments", {
    filters: [
      { col: "payment_date", op: "gte", value: from },
      { col: "payment_date", op: "lte", value: to },
    ],
    order: { col: "payment_date", asc: false },
    limit: 500,
  });

  const wageAdvances = useRows<{
    id: string;
    employee_id: string;
    week_start_date: string;
    advance_paid: number;
    payment_method: string | null;
    reference_number: string | null;
  }>("weekly_wage_adjustments", {
    filters: [
      { col: "week_start_date", op: "gte", value: from },
      { col: "week_start_date", op: "lte", value: to },
    ],
    order: { col: "week_start_date", asc: false },
    limit: 500,
  });

  const saveExpense = useSaveRow("expenses", "Expense");
  const deleteExpense = useDeleteRow("expenses", "Expense");

  const saveClosing = useSaveRow("cash_closing", "Cash closing");
  const deleteClosing = useDeleteRow("cash_closing", "Cash closing");

  const saveTransfer = useSaveRow("account_transfers", "Transfer");
  const deleteTransfer = useDeleteRow("account_transfers", "Transfer");
  const saveClientPayment = useSaveRow("client_payments", "Client Receipt");

  const projectName = useCallback((id: string | null) => projects.data?.find((p) => p.id === id)?.name ?? "—", [projects.data]);
  const projectOptions = (projects.data ?? []).map((p) => ({ value: p.id, label: p.name }));

  const canModify = canWriteFinance || isMD;

  
// Map categories to standardized client heads (Zoho Books Chart of Accounts parity)
const mapToAccountHead = (category: string): string => {
  const trimmed = (category || "").trim();
  const c = trimmed.toLowerCase();
  if (c === "petrol expenses" || c === "petrol") return "Petrol Expenses";
  if (c.includes("market") || c.includes("advertis")) return "Advertising and Marketing";
  if (c.includes("audit")) return "Audit Fees";
  if (c.includes("auto") || c.includes("vehicle")) return "Automobile Expense";
  if (c.includes("bad debt")) return "Bad Debt";
  if (c.includes("bank charge") || c.includes("bank fee")) return "Bank Fees and Charges";
  if (c.includes("commiss")) return "Commission";
  if (c.includes("consult")) return "Consultant Expense";
  if (c.includes("fuel") || c.includes("diesel") || c.includes("petrol") || c.includes("mileage")) return "Fuel/Mileage Expenses";
  if (c.includes("it") || c.includes("internet") || c.includes("software")) return "IT and Internet Expenses";
  if (c.includes("lodg") || c.includes("hotel") || c.includes("room")) return "Lodging";
  if (c.includes("food") || c.includes("meal") || c.includes("entertain")) return "Meals and Entertainment";
  if (c.includes("postage") || c.includes("courier")) return "Postage";
  if (c.includes("print") || c.includes("stationery")) return "Printing and Stationery Expense";
  if (c.includes("consumab") || c.includes("tool") || c.includes("raw material") || c.includes("material")) return "Raw Materials And Consumables";
  if (c.includes("salary") || c.includes("wage")) return "Salaries and Employee Wages";
  if (c.includes("rent") || c.includes("machin")) return "Rent Expense";
  if (c.includes("repair") || c.includes("maint")) return "Repairs and Maintenance";
  if (c.includes("tax") || c.includes("gst") || c.includes("tds")) return "Tax Paid Expense";
  if (c.includes("transport") || c.includes("loading") || c.includes("unloading")) return "Transportation Expense";
  if (c.includes("travel")) return "Travel Expense";
  if (c.includes("depreciation") || c.includes("amort")) return "Depreciation Expense";
  return category || "Other Expenses";
};

  // Filtered expenses (excludes voided unless showVoided is true)
  const filteredExpenses = useMemo(() => {
    let list = expenses.data ?? [];
    if (!showVoided) list = list.filter((e) => !(e as any).is_void);
    if (expenseProjectFilter !== "all") {
      list = list.filter((e) => e.project_id === expenseProjectFilter);
    }
    if (expenseCategoryFilter !== "all") {
      list = list.filter((e) => e.category === expenseCategoryFilter);
    }
    return list;
  }, [expenses.data, expenseProjectFilter, expenseCategoryFilter, showVoided]);

  // Filtered closings
  const filteredClosings = useMemo(() => {
    let list = closings.data ?? [];
    if (!showVoided) list = list.filter((c) => !(c as any).is_void);
    if (closingProjectFilter !== "all") {
      list = list.filter((c) => c.project_id === closingProjectFilter);
    }
    if (closingAccountFilter !== "all") {
      list = list.filter((c) => (c.account_type || "petty_cash") === closingAccountFilter);
    }
    return list;
  }, [closings.data, closingProjectFilter, closingAccountFilter, showVoided]);

  // Filtered transfers
  const filteredTransfers = useMemo(() => {
    let list = transfers.data ?? [];
    if (!showVoided) list = list.filter((t) => !(t as any).is_void);
    if (transferProjectFilter !== "all") {
      list = list.filter((t) => t.project_id === transferProjectFilter);
    }
    return list;
  }, [transfers.data, transferProjectFilter, showVoided]);

  // Filtered client payments
  const filteredClientPayments = useMemo(() => {
    let list = clientPayments.data ?? [];
    if (!showVoided) list = list.filter((p) => !(p as any).is_void);
    if (paymentProjectFilter !== "all") {
      list = list.filter((p) => p.project_id === paymentProjectFilter);
    }
    if (paymentCategoryFilter !== "all") {
      list = list.filter((p) => p.payment_category === paymentCategoryFilter);
    }
    return list;
  }, [clientPayments.data, paymentProjectFilter, paymentCategoryFilter, showVoided]);

  const voidedExpensesCount = (expenses.data ?? []).filter((e) => (e as any).is_void).length;
  const voidedPaymentsCount = (clientPayments.data ?? []).filter((p) => (p as any).is_void).length;
  const voidedTransfersCount = (transfers.data ?? []).filter((t) => (t as any).is_void).length;
  const voidedClosingsCount = (closings.data ?? []).filter((c) => (c as any).is_void).length;

  // ================= UNIFIED LEDGER (R9) =================
  type LedgerTransaction = {
    id: string;
    date: string;
    type: "Client Receipt" | "Client Receipt Reversal" | "Supplier Payment" | "Contractor Payment" | "Subcontractor" | "Expense" | "Wage Payment" | "Labour Advance" | "MD Investment" | "MD Drawing";
    direction: "inflow" | "outflow";
    party: string;
    project_id: string | null;
    projectName: string;
    amount: number;
    payment_method: string;
    payment_source?: string;
    reference_number: string;
    description: string;
  };

  const supplierName = useCallback((id: string | null) => suppliers.data?.find((s) => s.id === id)?.name ?? "—", [suppliers.data]);
  const contractorName = useCallback((id: string | null) => contractors.data?.find((c) => c.id === id)?.name ?? "—", [contractors.data]);
  const teamName = useCallback((id: string | null) => teams.data?.find((t) => t.id === id)?.name ?? "—", [teams.data]);
  const employeeName = useCallback((id: string | null) => employees.data?.find((e) => e.id === id)?.full_name ?? "—", [employees.data]);

  const rawLedgerTransactions = useMemo<LedgerTransaction[]>(() => {
    const list: LedgerTransaction[] = [];

    // 0. MD Investments & Drawings (excludes voided & soft-deleted)
    for (const inv of mdInvestments.data ?? []) {
      if ((inv as any).is_void || (inv as any).deleted_at) continue;
      const isDrawing = (inv as any).transaction_type === "drawing";
      list.push({
        id: `mdi-${inv.id}`,
        date: inv.investment_date,
        type: isDrawing ? "MD Drawing" : "MD Investment",
        direction: isDrawing ? "outflow" : "inflow",
        party: isDrawing ? "Managing Director (Capital Withdrawal)" : "Managing Director (Capital Infusion)",
        project_id: null,
        projectName: "Head Office / Equity",
        amount: Number(inv.amount || 0),
        payment_method: inv.payment_source === "bank" ? "Bank" : "Petty Cash",
        payment_source: inv.payment_source === "bank" ? "bank" : "petty_cash",
        reference_number: inv.reference_number || "—",
        description: inv.remarks || (isDrawing ? "Owner Drawing / Personal Withdrawal" : "MD Capital / Liquidity Infusion"),
      });
    }

    // 1. Client Receipts (Inflow - excludes voided; reversals are classified as Outflows)
    for (const cp of clientPayments.data ?? []) {
      if ((cp as any).is_void || (cp as any).deleted_at) continue;
      const isReversal = cp.payment_category === "reversal";
      list.push({
        id: `cp-${cp.id}`,
        date: cp.payment_date,
        type: isReversal ? "Client Receipt Reversal" : "Client Receipt",
        direction: isReversal ? "outflow" : "inflow",
        party: `Client (${projectName(cp.project_id)})`,
        project_id: cp.project_id,
        projectName: projectName(cp.project_id),
        amount: Number(cp.amount || 0),
        payment_method: cp.payment_method || "Not recorded",
        payment_source: (cp.payment_source || cp.account_type || "bank").toLowerCase() === "petty_cash" ? "petty_cash" : "bank",
        reference_number: cp.receipt_number || cp.reference_number || "—",
        description: cp.notes || (isReversal ? "Reversal of client receipt" : (cp.payment_category || "Client milestone payment")),
      });
    }

    // 2. Supplier Payments (Outflow - excludes voided & soft-deleted)
    for (const sp of supplierPayments.data ?? []) {
      if ((sp as any).is_void || (sp as any).deleted_at) continue;
      list.push({
        id: `sp-${sp.id}`,
        date: sp.payment_date,
        type: "Supplier Payment",
        direction: "outflow",
        party: supplierName(sp.supplier_id),
        project_id: sp.project_id,
        projectName: projectName(sp.project_id),
        amount: Number(sp.amount || 0),
        payment_method: sp.payment_method || (sp as any).payment_mode || "Not recorded",
        payment_source: ((sp as any).payment_source || "bank").toLowerCase() === "petty_cash" ? "petty_cash" : "bank",
        reference_number: sp.reference_number || "—",
        description: sp.remarks || "Material purchase payment",
      });
    }

    // 3. Contractor Payments (Outflow - excludes voided)
    for (const cp of contractorPayments.data ?? []) {
      if ((cp as any).is_void || (cp as any).deleted_at) continue;
      list.push({
        id: `conp-${cp.id}`,
        date: cp.payment_date,
        type: "Contractor Payment",
        direction: "outflow",
        party: contractorName(cp.contractor_id),
        project_id: cp.project_id,
        projectName: projectName(cp.project_id),
        amount: Number(cp.amount || 0),
        payment_method: cp.payment_method || (cp as any).payment_mode || "Not recorded",
        payment_source: ((cp as any).payment_source || "bank").toLowerCase() === "petty_cash" ? "petty_cash" : "bank",
        reference_number: cp.reference_number || "—",
        description: cp.remarks || "Contractor bill settlement",
      });
    }

    // 4. Subcontractor Payments (Outflow - excludes voided)
    for (const scp of subcontractorPayments.data ?? []) {
      if ((scp as any).is_void || (scp as any).deleted_at) continue;
      list.push({
        id: `subp-${scp.id}`,
        date: scp.payment_date,
        type: "Subcontractor",
        direction: "outflow",
        party: scp.name,
        project_id: scp.project_id,
        projectName: projectName(scp.project_id),
        amount: Number(scp.amount || 0),
        payment_method: scp.payment_method || "Not recorded",
        payment_source: ((scp as any).payment_source || "bank").toLowerCase() === "petty_cash" ? "petty_cash" : "bank",
        reference_number: scp.reference_number || "—",
        description: scp.remarks || "Ad-hoc subcontractor work",
      });
    }

    // 5. Site & Office Expenses (Outflow - excludes voided)
    for (const exp of expenses.data ?? []) {
      if ((exp as any).is_void || (exp as any).deleted_at) continue;
      list.push({
        id: `exp-${exp.id}`,
        date: exp.expense_date,
        type: "Expense",
        direction: "outflow",
        party: exp.project_id ? "Site Expense" : "Office Expense",
        project_id: exp.project_id,
        projectName: exp.project_id ? projectName(exp.project_id) : "Corporate / Head Office",
        amount: Number(exp.amount || 0),
        payment_method: exp.payment_method || "Not recorded",
        payment_source: ((exp as any).payment_source || "petty_cash").toLowerCase() === "bank" ? "bank" : "petty_cash",
        reference_number: "—",
        description: `${exp.category}${exp.description ? `: ${exp.description}` : ""}`,
      });
    }

    // 6. Wage Payments (Outflow - excludes voided)
    for (const wp of wagePayments.data ?? []) {
      if ((wp as any).is_void || (wp as any).deleted_at) continue;
      list.push({
        id: `wp-${wp.id}`,
        date: wp.payment_date,
        type: "Wage Payment",
        direction: "outflow",
        party: `Team: ${teamName(wp.team_id)}`,
        project_id: null,
        projectName: "Labour Payroll",
        amount: Number(wp.amount || 0),
        payment_method: wp.payment_method || "Not recorded",
        payment_source: ((wp as any).payment_source || "bank").toLowerCase() === "petty_cash" ? "petty_cash" : "bank",
        reference_number: wp.reference_number || "—",
        description: wp.notes || `Weekly team wages (week: ${dateFmt(wp.payment_date)})`,
      });
    }

    // 7. Labour Advance Payments (Outflow - excludes voided)
    for (const wa of wageAdvances.data ?? []) {
      if ((wa as any).is_void || (wa as any).deleted_at) continue;
      if (Number(wa.advance_paid || 0) > 0) {
        list.push({
          id: `wa-${wa.id}`,
          date: wa.week_start_date,
          type: "Labour Advance",
          direction: "outflow",
          party: employeeName(wa.employee_id),
          project_id: null,
          projectName: "Labour Payroll",
          amount: Number(wa.advance_paid),
          payment_method: wa.payment_method || "Not recorded",
          payment_source: ((wa as any).payment_source || "petty_cash").toLowerCase() === "bank" ? "bank" : "petty_cash",
          reference_number: wa.reference_number || "—",
          description: `Worker advance deduction (week: ${dateFmt(wa.week_start_date)})`,
        });
      }
    }

    // Sort chronologically descending
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [
    clientPayments.data,
    supplierPayments.data,
    contractorPayments.data,
    subcontractorPayments.data,
    expenses.data,
    wagePayments.data,
    wageAdvances.data,
    projects.data,
    suppliers.data,
    contractors.data,
    teams.data,
    employees.data,
    projectName,
    supplierName,
    contractorName,
    teamName,
    employeeName,
  ]);

  
  // Account Head Transactions for Trial Balance / Account Summary
  const accountSummaryTransactions = useMemo<AccountHeadTransaction[]>(() => {
    const list: AccountHeadTransaction[] = [];

    // 1. MD Investments & Drawings -> Equity: Investments / Drawings
    for (const inv of mdInvestments.data ?? []) {
      if ((inv as any).is_void || (inv as any).deleted_at) continue;
      const isDrawing = (inv as any).transaction_type === "drawing";
      list.push({
        id: `mdi-${inv.id}`,
        date: inv.investment_date,
        amount: Number(inv.amount || 0),
        payment_source: inv.payment_source === "bank" ? "bank" : "petty_cash",
        head: isDrawing ? "Drawings" : "Investments",
        category: "Equity",
        project_id: null,
        projectName: "Head Office / Equity",
        party: "Managing Director",
        reference_number: inv.reference_number || "—",
        remarks: inv.remarks || (isDrawing ? "Owner Drawing" : "Capital Infusion"),
      });
    }

    // 2. Client Receipts -> Income: Sales (Reversals -> Expense: Client Refunds / Reversals)
    for (const cp of clientPayments.data ?? []) {
      if ((cp as any).is_void || (cp as any).deleted_at) continue;
      const isReversal = cp.payment_category === "reversal";
      const rawSource = (cp.payment_source || cp.account_type || "bank").toLowerCase();
      const src = (rawSource === "petty_cash" || rawSource === "cash") ? "petty_cash" : "bank";
      if (isReversal) {
        list.push({
          id: `cp-${cp.id}`,
          date: cp.payment_date,
          amount: Number(cp.amount || 0),
          payment_source: src,
          head: "Client Refunds / Reversals",
          category: "Expense",
          project_id: cp.project_id,
          projectName: projectName(cp.project_id),
          party: `Client (${projectName(cp.project_id)})`,
          reference_number: cp.receipt_number || cp.reference_number || "—",
          remarks: cp.notes || "Receipt Reversal",
        });
      } else {
        list.push({
          id: `cp-${cp.id}`,
          date: cp.payment_date,
          amount: Number(cp.amount || 0),
          payment_source: src,
          head: cp.payment_category === "other" ? "Other Charges" : "Sales",
          category: "Income",
          project_id: cp.project_id,
          projectName: projectName(cp.project_id),
          party: `Client (${projectName(cp.project_id)})`,
          reference_number: cp.receipt_number || cp.reference_number || "—",
          remarks: cp.notes || "Client Receipt",
        });
      }
    }

    // 3. Supplier Payments -> Expense: Raw Materials and Consumables
    for (const sp of supplierPayments.data ?? []) {
      if ((sp as any).is_void || (sp as any).deleted_at) continue;
      const src = (sp.payment_source || "bank").toLowerCase() === "petty_cash" ? "petty_cash" : "bank";
      list.push({
        id: `sp-${sp.id}`,
        date: sp.payment_date,
        amount: Number(sp.amount || 0),
        payment_source: src,
        head: "Raw Materials and Consumables",
        category: "Expense",
        project_id: sp.project_id,
        projectName: projectName(sp.project_id),
        party: supplierName(sp.supplier_id),
        reference_number: sp.reference_number || "—",
        remarks: sp.remarks || "Material Supplier Bill",
      });
    }

    // 4. Contractor & Subcontractor Payments -> Expense: Subcontractor
    for (const cp of contractorPayments.data ?? []) {
      if ((cp as any).is_void || (cp as any).deleted_at) continue;
      const src = (cp.payment_source || "bank").toLowerCase() === "petty_cash" ? "petty_cash" : "bank";
      list.push({
        id: `conp-${cp.id}`,
        date: cp.payment_date,
        amount: Number(cp.amount || 0),
        payment_source: src,
        head: "Subcontractor",
        category: "Expense",
        project_id: cp.project_id,
        projectName: projectName(cp.project_id),
        party: contractorName(cp.contractor_id),
        reference_number: cp.reference_number || "—",
        remarks: cp.remarks || "Contractor Bill Settlement",
      });
    }
    for (const scp of subcontractorPayments.data ?? []) {
      if ((scp as any).is_void || (scp as any).deleted_at) continue;
      const src = (scp.payment_source || "bank").toLowerCase() === "petty_cash" ? "petty_cash" : "bank";
      list.push({
        id: `subp-${scp.id}`,
        date: scp.payment_date,
        amount: Number(scp.amount || 0),
        payment_source: src,
        head: "Subcontractor",
        category: "Expense",
        project_id: scp.project_id,
        projectName: projectName(scp.project_id),
        party: scp.name,
        reference_number: scp.reference_number || "—",
        remarks: scp.remarks || "Ad-hoc Subcontractor Payment",
      });
    }

    // 5. Wage Payments & Advances -> Expense: Salaries and Employee Wages
    for (const wp of wagePayments.data ?? []) {
      if ((wp as any).is_void || (wp as any).deleted_at) continue;
      const src = (wp.payment_source || "bank").toLowerCase() === "petty_cash" ? "petty_cash" : "bank";
      list.push({
        id: `wp-${wp.id}`,
        date: wp.payment_date,
        amount: Number(wp.amount || 0),
        payment_source: src,
        head: "Salaries and Employee Wages",
        category: "Expense",
        project_id: null,
        projectName: "Labour Payroll",
        party: `Team: ${teamName(wp.team_id)}`,
        reference_number: wp.reference_number || "—",
        remarks: wp.notes || "Weekly Labour Wages",
      });
    }
    for (const wa of wageAdvances.data ?? []) {
      if ((wa as any).is_void || (wa as any).deleted_at) continue;
      if (Number(wa.advance_paid || 0) > 0) {
        const src = ((wa as any).payment_source || "petty_cash").toLowerCase() === "bank" ? "bank" : "petty_cash";
        list.push({
          id: `wa-${wa.id}`,
          date: wa.week_start_date,
          amount: Number(wa.advance_paid),
          payment_source: src,
          head: "Salaries and Employee Wages",
          category: "Expense",
          project_id: null,
          projectName: "Labour Payroll",
          party: employeeName(wa.employee_id),
          reference_number: wa.reference_number || "—",
          remarks: "Wage Advance",
        });
      }
    }

    // 6. Expenses -> Mapped to Account Head
    for (const exp of expenses.data ?? []) {
      if ((exp as any).is_void || (exp as any).deleted_at) continue;
      const src = ((exp as any).payment_source || "petty_cash").toLowerCase() === "bank" ? "bank" : "petty_cash";
      list.push({
        id: `exp-${exp.id}`,
        date: exp.expense_date,
        amount: Number(exp.amount || 0),
        payment_source: src,
        head: mapToAccountHead(exp.category),
        category: "Expense",
        project_id: exp.project_id,
        projectName: exp.project_id ? projectName(exp.project_id) : "General / Head Office",
        party: exp.project_id ? "Site Expense" : "Office Expense",
        reference_number: "—",
        remarks: exp.description || exp.material_name || exp.category,
      });
    }

    return list;
  }, [
    mdInvestments.data,
    clientPayments.data,
    supplierPayments.data,
    contractorPayments.data,
    subcontractorPayments.data,
    wagePayments.data,
    wageAdvances.data,
    expenses.data,
    projectName,
    supplierName,
    contractorName,
    teamName,
    employeeName,
  ]);

  // Zoho Banking Passbook Events (includes Bank <-> Petty Cash contra transfers + all inflows/outflows)
  const passbookEvents = useMemo<RawPassbookEvent[]>(() => {
    const events: RawPassbookEvent[] = [];
    const defaultWallet = (src: "bank" | "petty_cash", custom?: string | null) =>
      custom ||
      (src === "bank"
        ? "Brickweld Private Limited (xxxx5909)"
        : "Kodak- Petty Cash");

    // 1. MD Investments & Drawings
    for (const inv of mdInvestments.data ?? []) {
      if ((inv as any).is_void || (inv as any).deleted_at) continue;
      const isDrawing = (inv as any).transaction_type === "drawing";
      const src: "bank" | "petty_cash" =
        inv.payment_source === "petty_cash" ? "petty_cash" : "bank";
      events.push({
        id: `mdi-${inv.id}`,
        date: inv.investment_date,
        refNumber: inv.reference_number || "EQUITY",
        type: isDrawing ? "Owner Drawing" : "Owner Contribution",
        subLabel: isDrawing
          ? "To Account: Drawings (Managing Director)"
          : "From Account: Investments (Managing Director)",
        projectName: "Corporate / Equity",
        projectId: null,
        accountSource: src,
        walletName: defaultWallet(src, (inv as any).wallet_name),
        deposit: isDrawing ? 0 : Number(inv.amount || 0),
        withdrawal: isDrawing ? Number(inv.amount || 0) : 0,
      });
    }

    // 2. Contra Account Transfers (Bank <-> Petty Cash)
    for (const tr of transfers.data ?? []) {
      if ((tr as any).is_void || (tr as any).deleted_at) continue;
      const fromSrc: "bank" | "petty_cash" =
        tr.from_account === "petty_cash" ? "petty_cash" : "bank";
      const toSrc: "bank" | "petty_cash" =
        tr.to_account === "petty_cash" ? "petty_cash" : "bank";
      const fromWallet = defaultWallet(fromSrc, (tr as any).from_wallet);
      const toWallet = defaultWallet(toSrc, (tr as any).to_wallet);

      // Outflow leg from source wallet
      events.push({
        id: `tr-out-${tr.id}`,
        date: tr.transfer_date,
        refNumber: tr.reference_number || "CONTRA",
        type: "Transfer To Another Account",
        subLabel: `To Account: ${toWallet}${tr.remarks ? ` · ${tr.remarks}` : ""}`,
        projectName: tr.project_id ? projectName(tr.project_id) : "Corporate / Contra",
        projectId: tr.project_id,
        accountSource: fromSrc,
        walletName: fromWallet,
        deposit: 0,
        withdrawal: Number(tr.amount || 0),
      });

      // Inflow leg into destination wallet
      events.push({
        id: `tr-in-${tr.id}`,
        date: tr.transfer_date,
        refNumber: tr.reference_number || "CONTRA",
        type: "Transfer From Another Account",
        subLabel: `From Account: ${fromWallet}${tr.remarks ? ` · ${tr.remarks}` : ""}`,
        projectName: tr.project_id ? projectName(tr.project_id) : "Corporate / Contra",
        projectId: tr.project_id,
        accountSource: toSrc,
        walletName: toWallet,
        deposit: Number(tr.amount || 0),
        withdrawal: 0,
      });
    }

    // 3. Client Receipts (Customer Payment)
    for (const cp of clientPayments.data ?? []) {
      if ((cp as any).is_void || (cp as any).deleted_at) continue;
      const isRev = cp.payment_category === "reversal";
      const src: "bank" | "petty_cash" =
        (cp.payment_source || cp.account_type || "bank").toLowerCase() === "petty_cash"
          ? "petty_cash"
          : "bank";
      events.push({
        id: `cp-${cp.id}`,
        date: cp.payment_date,
        refNumber: cp.receipt_number || cp.reference_number || "RCP",
        type: isRev
          ? "Customer Payment Reversal"
          : cp.payment_category === "advance"
          ? "Customer Advance"
          : "Customer Payment",
        subLabel: `Customer / Project: ${projectName(cp.project_id)}`,
        projectName: projectName(cp.project_id),
        projectId: cp.project_id,
        accountSource: src,
        walletName: defaultWallet(src, (cp as any).wallet_name),
        deposit: isRev ? 0 : Number(cp.amount || 0),
        withdrawal: isRev ? Number(cp.amount || 0) : 0,
        partyType: cp.client_id ? "client" : null,
        partyId: cp.client_id,
      });
    }

    // 4. Supplier Payments (Vendor Payment)
    for (const sp of supplierPayments.data ?? []) {
      if ((sp as any).is_void || (sp as any).deleted_at) continue;
      const src: "bank" | "petty_cash" =
        ((sp as any).payment_source || "bank").toLowerCase() === "petty_cash"
          ? "petty_cash"
          : "bank";
      events.push({
        id: `sp-${sp.id}`,
        date: sp.payment_date,
        refNumber: sp.reference_number || "VPAY",
        type: !(sp as any).po_id ? "Vendor Advance" : "Vendor Payment",
        subLabel: `Vendor: ${supplierName(sp.supplier_id)}`,
        projectName: projectName(sp.project_id),
        projectId: sp.project_id,
        accountSource: src,
        walletName: defaultWallet(src, (sp as any).wallet_name),
        deposit: 0,
        withdrawal: Number(sp.amount || 0),
        partyType: "supplier",
        partyId: sp.supplier_id,
      });
    }

    // 5. Contractor Payments (Vendor Payment) — consolidate group payments into 1 bank passbook entry
    const groupedConPayments = new Map<
      string,
      { first: any; total: number; count: number; projects: Set<string> }
    >();
    for (const cp of contractorPayments.data ?? []) {
      if ((cp as any).is_void || (cp as any).deleted_at) continue;
      const gpId = (cp as any).group_payment_id as string | null | undefined;
      if (gpId) {
        const existing = groupedConPayments.get(gpId);
        if (existing) {
          existing.total += Number(cp.amount || 0);
          existing.count += 1;
          if (cp.project_id) existing.projects.add(cp.project_id);
        } else {
          const projects = new Set<string>();
          if (cp.project_id) projects.add(cp.project_id);
          groupedConPayments.set(gpId, {
            first: cp,
            total: Number(cp.amount || 0),
            count: 1,
            projects,
          });
        }
        continue;
      }
      const src: "bank" | "petty_cash" =
        ((cp as any).payment_source || "bank").toLowerCase() === "petty_cash"
          ? "petty_cash"
          : "bank";
      events.push({
        id: `conp-${cp.id}`,
        date: cp.payment_date,
        refNumber: cp.reference_number || "CPAY",
        type: !(cp as any).bill_id ? "Contractor Advance" : "Vendor Payment (Contractor)",
        subLabel: `Vendor: ${contractorName(cp.contractor_id)}`,
        projectName: projectName(cp.project_id),
        projectId: cp.project_id,
        accountSource: src,
        walletName: defaultWallet(src, (cp as any).wallet_name),
        deposit: 0,
        withdrawal: Number(cp.amount || 0),
        partyType: "contractor",
        partyId: cp.contractor_id,
      });
    }
    for (const [gpId, grp] of groupedConPayments.entries()) {
      const cp = grp.first;
      const src: "bank" | "petty_cash" =
        ((cp as any).payment_source || "bank").toLowerCase() === "petty_cash"
          ? "petty_cash"
          : "bank";
      events.push({
        id: `conp-grp-${gpId}`,
        date: cp.payment_date,
        refNumber: cp.reference_number || "GPAY",
        type: "Group Vendor Payment (Contractor)",
        subLabel: `Vendor: ${contractorName(cp.contractor_id)} (${grp.count} allocations)`,
        projectName: grp.projects.size > 1 ? "Multiple Projects" : projectName(cp.project_id),
        projectId: grp.projects.size > 1 ? null : cp.project_id,
        accountSource: src,
        walletName: defaultWallet(src, (cp as any).wallet_name),
        deposit: 0,
        withdrawal: grp.total,
        partyType: "contractor",
        partyId: cp.contractor_id,
      });
    }

    // 6. Subcontractor Payments
    for (const scp of subcontractorPayments.data ?? []) {
      if ((scp as any).is_void || (scp as any).deleted_at) continue;
      const src: "bank" | "petty_cash" =
        ((scp as any).payment_source || "bank").toLowerCase() === "petty_cash"
          ? "petty_cash"
          : "bank";
      events.push({
        id: `subp-${scp.id}`,
        date: scp.payment_date,
        refNumber: scp.reference_number || "SUB",
        type: "Subcontractor Expense",
        subLabel: `Vendor: ${scp.name}`,
        projectName: projectName(scp.project_id),
        projectId: scp.project_id,
        accountSource: src,
        walletName: defaultWallet(src, null),
        deposit: 0,
        withdrawal: Number(scp.amount || 0),
      });
    }

    // 7. Site & Office Expenses
    for (const exp of expenses.data ?? []) {
      if ((exp as any).is_void || (exp as any).deleted_at) continue;
      const src: "bank" | "petty_cash" =
        ((exp as any).payment_source || "petty_cash").toLowerCase() === "bank"
          ? "bank"
          : "petty_cash";
      events.push({
        id: `exp-${exp.id}`,
        date: exp.expense_date,
        refNumber: (exp as any).receipt_path || "EXP",
        type: `Expense (${exp.category})`,
        subLabel: exp.description || exp.material_name || exp.category,
        projectName: exp.project_id ? projectName(exp.project_id) : "Corporate / Head Office",
        projectId: exp.project_id,
        accountSource: src,
        walletName: defaultWallet(src, (exp as any).wallet_name),
        deposit: 0,
        withdrawal: Number(exp.amount || 0),
      });
    }

    // 8. Wage Payments & Labour Advances
    for (const wp of wagePayments.data ?? []) {
      if ((wp as any).is_void || (wp as any).deleted_at) continue;
      const src: "bank" | "petty_cash" =
        ((wp as any).payment_source || "bank").toLowerCase() === "petty_cash"
          ? "petty_cash"
          : "bank";
      events.push({
        id: `wp-${wp.id}`,
        date: wp.payment_date,
        refNumber: wp.reference_number || "PAYROLL",
        type: "Expense (Salaries & Employee Wages)",
        subLabel: `Team: ${teamName(wp.team_id)}`,
        projectName: "Labour Payroll",
        projectId: null,
        accountSource: src,
        walletName: defaultWallet(src, null),
        deposit: 0,
        withdrawal: Number(wp.amount || 0),
      });
    }
    for (const wa of wageAdvances.data ?? []) {
      if ((wa as any).is_void || (wa as any).deleted_at) continue;
      if (Number(wa.advance_paid || 0) > 0) {
        const src: "bank" | "petty_cash" =
          ((wa as any).payment_source || "petty_cash").toLowerCase() === "bank"
            ? "bank"
            : "petty_cash";
        events.push({
          id: `wa-${wa.id}`,
          date: wa.week_start_date,
          refNumber: wa.reference_number || "ADV",
          type: "Employee Advance",
          subLabel: `Worker: ${employeeName(wa.employee_id)}`,
          projectName: "Labour Payroll",
          projectId: null,
          accountSource: src,
          walletName: defaultWallet(src, null),
          deposit: 0,
          withdrawal: Number(wa.advance_paid),
        });
      }
    }

    return events;
  }, [
    mdInvestments.data,
    transfers.data,
    clientPayments.data,
    supplierPayments.data,
    contractorPayments.data,
    subcontractorPayments.data,
    expenses.data,
    wagePayments.data,
    wageAdvances.data,
    projectName,
    supplierName,
    contractorName,
    teamName,
    employeeName,
  ]);

  const filteredLedger = useMemo(() => {
    let list = rawLedgerTransactions;
    if (ledgerProjectFilter !== "all") {
      list = list.filter((r) => r.project_id === ledgerProjectFilter);
    }
    if (ledgerTypeFilter !== "all") {
      list = list.filter((r) => r.type === ledgerTypeFilter);
    }
    return list;
  }, [rawLedgerTransactions, ledgerProjectFilter, ledgerTypeFilter]);

  const ledgerTotalInflow = useMemo(
    () => sum(filteredLedger.filter((t) => t.direction === "inflow"), (t) => t.amount),
    [filteredLedger]
  );
  const ledgerTotalOutflow = useMemo(
    () => sum(filteredLedger.filter((t) => t.direction === "outflow"), (t) => t.amount),
    [filteredLedger]
  );
  const ledgerNetCashFlow = ledgerTotalInflow - ledgerTotalOutflow;

  const ledgerColumns: Column<LedgerTransaction>[] = [
    {
      header: "Date",
      cell: (r) => dateFmt(r.date),
      value: (r) => r.date,
    },
    {
      header: "Type",
      cell: (r) => (
        <span
          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            r.direction === "inflow"
              ? "bg-emerald-100 text-emerald-800"
              : "bg-muted text-foreground"
          }`}
        >
          {r.type}
        </span>
      ),
      value: (r) => r.type,
    },
    {
      header: "Party / Payee",
      cell: (r) => <span className="font-semibold text-xs">{r.party}</span>,
      value: (r) => r.party,
    },
    {
      header: "Project / Department",
      cell: (r) => r.projectName,
      value: (r) => r.projectName,
    },
    {
      header: "Source",
      cell: (r) => (
        <span
          className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            r.payment_source === "bank"
              ? "bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300"
              : "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300"
          }`}
        >
          {r.payment_source === "bank" ? "🏦 Bank" : "💵 Petty Cash"}
        </span>
      ),
      value: (r) => (r.payment_source === "bank" ? "Bank" : "Petty Cash"),
    },
    {
      header: "Method",
      cell: (r) => (
        <span className={r.payment_method === "Not recorded" ? "text-muted-foreground italic text-xs" : "capitalize text-xs font-medium"}>
          {r.payment_method}
        </span>
      ),
      value: (r) => r.payment_method,
    },
    {
      header: "Reference",
      cell: (r) => <span className="font-mono text-xs">{r.reference_number}</span>,
      value: (r) => r.reference_number,
    },
    {
      header: "Description / Notes",
      cell: (r) => <span className="text-xs text-muted-foreground max-w-[200px] truncate block">{r.description}</span>,
      value: (r) => r.description,
    },
    {
      header: "Outflow (₹)",
      cell: (r) => (r.direction === "outflow" ? <span className="font-mono text-xs text-destructive font-semibold">-{currency(r.amount)}</span> : "—"),
      value: (r) => (r.direction === "outflow" ? r.amount : 0),
      className: "text-right tabular-nums",
    },
    {
      header: "Inflow (₹)",
      cell: (r) => (r.direction === "inflow" ? <span className="font-mono text-xs text-emerald-700 font-bold">+{currency(r.amount)}</span> : "—"),
      value: (r) => (r.direction === "inflow" ? r.amount : 0),
      className: "text-right tabular-nums",
    },
  ];

  // Auto-generate a receipt number
  const genReceiptNum = () => `RCP-${Date.now().toString().slice(-6)}`;

  const clientPaymentFields: Field[] = [
    { name: "receipt_number", label: "Receipt Number", type: "text", required: false, placeholder: "Auto-generated (e.g. RCP-123456)" },
    {
      name: "project_id",
      label: "Project *",
      type: "select",
      required: true,
      options: projectOptions,
    },
    { name: "payment_date", label: "Receipt Date *", type: "date", required: true },
    {
      name: "payment_method",
      label: "Payment Mode *",
      type: "select",
      required: true,
      options: [
        { value: "bank", label: "Bank Transfer (NEFT/RTGS/IMPS)" },
        { value: "upi", label: "UPI" },
        { value: "cheque", label: "Cheque" },
        { value: "cash", label: "Cash" },
        { value: "neft", label: "NEFT" },
        { value: "rtgs", label: "RTGS" },
      ],
    },
    { name: "reference_number", label: "Reference / Cheque / UTR No.", type: "text", placeholder: "Cheque no., UTR, transaction ID..." },
    { name: "amount", label: "Amount Received (Rs) *", type: "number", required: true },
    {
      name: "payment_category",
      label: "Payment Category *",
      type: "select",
      required: true,
      options: [
        { value: "advance", label: "Advance" },
        { value: "progress", label: "Progress Payment" },
        { value: "final", label: "Final Settlement" },
        { value: "reversal", label: "Reversal / Correction" },
        { value: "other", label: "Other" },
      ],
    },
    {
      name: "account_type",
      label: "Credited To *",
      type: "select",
      required: true,
      options: [
        { value: "bank", label: "Bank Account" },
        { value: "petty_cash", label: "Petty Cash" },
      ],
    },
    { name: "invoice_reference", label: "Invoice / Bill Reference", type: "text", placeholder: "Invoice no. this receipt is against..." },
    { name: "notes", label: "Remarks", type: "textarea", placeholder: "Any additional notes..." },
  ];

  const paymentColumns: Column<ClientPayment>[] = [
    {
      header: "Receipt #",
      cell: (r) => <span className="font-mono text-xs font-semibold">{r.receipt_number}</span>,
      value: (r) => r.receipt_number,
    },
    { header: "Date", cell: (r) => dateFmt(r.payment_date), value: (r) => r.payment_date },
    {
      header: "Project",
      cell: (r) => projectName(r.project_id),
      value: (r) => projectName(r.project_id),
    },
    {
      header: "Category",
      cell: (r) => {
        const isRev = r.payment_category === "reversal";
        return (
          <Badge variant={isRev ? "destructive" : "secondary"}>
            {r.payment_category}
          </Badge>
        );
      },
      value: (r) => r.payment_category,
    },
    {
      header: "Method / Ref",
      cell: (r) => (
        <div>
          <span className={r.payment_method ? "capitalize text-xs font-medium" : "text-muted-foreground italic text-xs"}>
            {r.payment_method || "Not recorded"}
          </span>
          {r.reference_number && (
            <span className="block text-[10px] font-mono text-muted-foreground">{r.reference_number}</span>
          )}
        </div>
      ),
      value: (r) => `${r.payment_method || "Not recorded"} ${r.reference_number || ""}`,
    },
    {
      header: "Account",
      cell: (r) => (
        <Badge variant="outline" className="text-[10px]">
          {r.account_type === "bank" ? "Bank Account" : "Petty Cash"}
        </Badge>
      ),
      value: (r) => r.account_type,
    },
    {
      header: "Amount",
      cell: (r) => {
        const isRev = r.payment_category === "reversal";
        return (
          <span className={`font-mono font-semibold ${isRev ? "text-destructive" : "text-emerald-600 dark:text-emerald-400"}`}>
            {isRev ? `-${currency(r.amount)}` : currency(r.amount)}
          </span>
        );
      },
      value: (r) => r.amount,
      className: "text-right",
    },
    ...(canModify
      ? [
          {
            header: "",
            cell: (r: ClientPayment) => (
              <div className="flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-primary hover:text-primary"
                  onClick={() =>
                    setPrintingPayment({
                      receipt_number: r.receipt_number,
                      payment_date: r.payment_date,
                      project_name: projectName(r.project_id),
                      amount: r.amount,
                      payment_method: r.payment_method,
                      reference_number: r.reference_number,
                      payment_category: r.payment_category,
                      account_type: r.account_type,
                      invoice_reference: r.invoice_reference,
                      notes: r.notes,
                    })
                  }
                  title="Print receipt voucher"
                >
                  <Printer className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                  title={(r as any).is_void ? "Restore voided receipt (MD)" : "Void receipt"}
                  onClick={() =>
                    setVoidingTarget({
                      table: "client_payments",
                      id: r.id,
                      title: `Receipt ${r.receipt_number}`,
                      isVoid: Boolean((r as any).is_void),
                      label: "Client Receipt",
                    })
                  }
                >
                  <Ban className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  onClick={() => setEditingPayment(r)}
                  title="Edit receipt"
                >
                  <Pencil className="size-3.5" />
                </Button>
              </div>
            ),
          } satisfies Column<ClientPayment>,
        ]
      : []),
  ];

  const expenseColumns: Column<Expense>[] = [
    { header: "Date", cell: (r) => dateFmt(r.expense_date), value: (r) => r.expense_date },
    {
      header: "Project",
      cell: (r) => projectName(r.project_id),
      value: (r) => projectName(r.project_id),
    },
    {
      header: "Category",
      cell: (r) => (
        <div className="flex items-center gap-1.5">
          <span>{r.category}</span>
          <VoidBadge isVoid={(r as any).is_void} reason={(r as any).void_reason} />
        </div>
      ),
      value: (r) => r.category,
    },
    {
      header: "Material",
      cell: (r) => r.material_name || "—",
      value: (r) => r.material_name,
    },
    {
      header: "Method",
      cell: (r) => (
        <span className={r.payment_method ? "capitalize" : "text-muted-foreground italic text-xs"}>
          {r.payment_method || "Not recorded"}
        </span>
      ),
      value: (r) => r.payment_method || "Not recorded",
    },
    {
      header: "Source",
      cell: (r) => (
        <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
          (r as any).payment_source === "bank"
            ? "bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300"
            : "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300"
        }`}>
          {(r as any).payment_source === "bank" ? "Bank" : (r as any).payment_source === "petty_cash" ? "Petty Cash" : "—"}
        </span>
      ),
      value: (r) => (r as any).payment_source || "—",
    },
    {
      header: "Amount",
      cell: (r) => currency(r.amount),
      value: (r) => r.amount,
      className: "text-right",
    },
    ...(canModify
      ? [
          {
            header: "Actions",
            className: "text-right w-36",
            cell: (r: Expense) => (
              <div className="flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-slate-700 hover:text-primary"
                  title="Print Expense Voucher A4 PDF"
                  onClick={() =>
                    setVoucherModalData({
                      type: "expense_voucher",
                      voucherNumber: `EXP-${r.id.slice(0, 6).toUpperCase()}`,
                      date: r.expense_date,
                      statusBadge: "Paid",
                      partyLabel: "Expense Category / Head",
                      partyName: r.category,
                      projectName: r.project_id ? projectName(r.project_id) : "Corporate / Head Office",
                      paymentMode: r.payment_method,
                      paymentSource: (r as any).payment_source,
                      amount: Number(r.amount || 0),
                      notes: `${r.material_name ? `Material: ${r.material_name}. ` : ""}${r.description || ""}`,
                    })
                  }
                >
                  <Printer className="size-3.5" />
                </Button>
                <ChangeHistoryDialog
                  tableName="expenses"
                  recordId={r.id}
                  title={`Expense Audit History — ${r.category}`}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  onClick={() => setEditingExpense(r)}
                >
                  <Pencil className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                  title={(r as any).is_void ? "Restore voided expense (MD)" : "Void expense"}
                  onClick={() =>
                    setVoidingTarget({
                      table: "expenses",
                      id: r.id,
                      title: `${r.category} (${currency(r.amount)})`,
                      isVoid: Boolean((r as any).is_void),
                      label: "Expense",
                    })
                  }
                >
                  <Ban className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-destructive hover:text-destructive"
                  onClick={() => setDeletingExpense(r)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  const closingColumns: Column<Closing>[] = [
    { header: "Date", cell: (r) => dateFmt(r.closing_date), value: (r) => r.closing_date },
    {
      header: "Account",
      cell: (r) => (
        <Badge variant={r.account_type === "bank" ? "secondary" : "outline"}>
          {r.account_type === "bank" ? "Bank Account" : "Petty Cash"}
        </Badge>
      ),
      value: (r) => (r.account_type === "bank" ? "Bank Account" : "Petty Cash"),
    },
    {
      header: "Project",
      cell: (r) => projectName(r.project_id),
      value: (r) => projectName(r.project_id),
    },
    {
      header: "Opening",
      cell: (r) => currency(r.opening_cash),
      value: (r) => r.opening_cash,
      className: "text-right",
    },
    {
      header: "Received",
      cell: (r) => currency(r.cash_received),
      value: (r) => r.cash_received,
      className: "text-right",
    },
    {
      header: "Spent",
      cell: (r) => currency(r.cash_expenses),
      value: (r) => r.cash_expenses,
      className: "text-right",
    },
    {
      header: "Other",
      cell: (r) => currency(r.other_transactions),
      value: (r) => r.other_transactions,
      className: "text-right",
    },
    {
      header: "Closing",
      cell: (r) => currency(r.closing_cash),
      value: (r) => r.closing_cash,
      className: "text-right",
    },
    ...(canModify
      ? [
          {
            header: "Actions",
            className: "text-right w-28",
            cell: (r: Closing) => (
              <div className="flex items-center justify-end gap-1">
                <ChangeHistoryDialog
                  tableName="cash_closing"
                  recordId={r.id}
                  title="Cash Closing Audit History"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  onClick={() => setEditingClosing(r)}
                >
                  <Pencil className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                  title={(r as any).is_void ? "Restore voided closing (MD)" : "Void closing"}
                  onClick={() =>
                    setVoidingTarget({
                      table: "cash_closing",
                      id: r.id,
                      title: `Closing ${dateFmt(r.closing_date)}`,
                      isVoid: Boolean((r as any).is_void),
                      label: "Cash Closing",
                    })
                  }
                >
                  <Ban className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-destructive hover:text-destructive"
                  onClick={() => setDeletingClosing(r)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  const categoryOptions = useMemo(() => {
    const dbNames = (categories.data ?? []).map((c) => c.name);
    const defaults = [
      "Fuel",
      "Transport",
      "Site Consumables",
      "Food",
      "Tools",
      "Machinery Rent",
      "Miscellaneous",
    ];
    const merged = Array.from(new Set([...dbNames, ...defaults]));
    return merged.map((name) => ({ value: name, label: name }));
  }, [categories.data]);

  const expenseFields: Field[] = [
    { name: "expense_date", label: "Date", type: "date", required: true },
    { name: "project_id", label: "Project", type: "select", options: projectOptions },
    {
      name: "category",
      label: "Category",
      type: "select",
      required: true,
      options: categoryOptions,
    },
    { name: "material_name", label: "Material name / description (optional)", type: "text" },
    {
      name: "payment_method",
      label: "Payment method",
      type: "select",
      options: ["cash", "bank", "upi", "cheque"].map((m) => ({ value: m, label: m })),
    },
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
    { name: "amount", label: "Amount (₹)", type: "number", required: true },
    { name: "description", label: "Description", type: "textarea" },
  ];

  const closingFields: Field[] = [
    { name: "closing_date", label: "Date", type: "date", required: true },
    {
      name: "account_type",
      label: "Account",
      type: "select",
      required: true,
      options: [
        { value: "petty_cash", label: "Petty Cash" },
        { value: "bank", label: "Bank Account" },
      ],
    },
    { name: "project_id", label: "Project", type: "select", options: projectOptions },
    { name: "opening_cash", label: "Opening balance (₹)", type: "number" },
    { name: "cash_received", label: "Cash / money received (₹)", type: "number" },
    { name: "cash_expenses", label: "Expenses paid (₹)", type: "number" },
    { name: "other_transactions", label: "Other transactions (₹)", type: "number" },
    { name: "remarks", label: "Remarks", type: "textarea" },
  ];

  const transferColumns: Column<Transfer>[] = [
    { header: "Date", cell: (r) => dateFmt(r.transfer_date), value: (r) => r.transfer_date },
    {
      header: "Project",
      cell: (r) => projectName(r.project_id),
      value: (r) => projectName(r.project_id),
    },
    {
      header: "From Account",
      cell: (r) => (
        <Badge variant={r.from_account === "bank" ? "secondary" : "outline"}>
          {r.from_account === "bank" ? "Bank Account" : "Petty Cash"}
        </Badge>
      ),
      value: (r) => (r.from_account === "bank" ? "Bank Account" : "Petty Cash"),
    },
    {
      header: "To Account",
      cell: (r) => (
        <Badge variant={r.to_account === "bank" ? "secondary" : "outline"}>
          {r.to_account === "bank" ? "Bank Account" : "Petty Cash"}
        </Badge>
      ),
      value: (r) => (r.to_account === "bank" ? "Bank Account" : "Petty Cash"),
    },
    {
      header: "Amount",
      cell: (r) => currency(r.amount),
      value: (r) => r.amount,
      className: "text-right",
    },
    { header: "Ref #", cell: (r) => r.reference_number || "—", value: (r) => r.reference_number },
    { header: "Remarks", cell: (r) => r.remarks || "—", value: (r) => r.remarks },
    ...(canModify
      ? [
          {
            header: "Actions",
            className: "text-right w-28",
            cell: (r: Transfer) => (
              <div className="flex items-center justify-end gap-1">
                <ChangeHistoryDialog
                  tableName="account_transfers"
                  recordId={r.id}
                  title="Transfer Audit History"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  onClick={() => setEditingTransfer(r)}
                >
                  <Pencil className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                  title={(r as any).is_void ? "Restore voided transfer (MD)" : "Void transfer"}
                  onClick={() =>
                    setVoidingTarget({
                      table: "account_transfers",
                      id: r.id,
                      title: `Transfer of ${currency(r.amount)}`,
                      isVoid: Boolean((r as any).is_void),
                      label: "Account Transfer",
                    })
                  }
                >
                  <Ban className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-destructive hover:text-destructive"
                  onClick={() => setDeletingTransfer(r)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  const transferFields: Field[] = [
    { name: "transfer_date", label: "Date", type: "date", required: true },
    { name: "project_id", label: "Project", type: "select", options: projectOptions },
    {
      name: "from_account",
      label: "From Account",
      type: "select",
      required: true,
      options: [
        { value: "bank", label: "Bank Account" },
        { value: "petty_cash", label: "Petty Cash" },
      ],
    },
    {
      name: "to_account",
      label: "To Account",
      type: "select",
      required: true,
      options: [
        { value: "petty_cash", label: "Petty Cash" },
        { value: "bank", label: "Bank Account" },
      ],
    },
    { name: "amount", label: "Transfer Amount (₹)", type: "number", required: true },
    { name: "reference_number", label: "Reference / Cheque / UTR #", type: "text" },
    { name: "remarks", label: "Remarks", type: "textarea" },
  ];

  // Sort filtered closings descending to find the latest within selected date range
  const closingsDesc = useMemo(() => {
    return [...(closings.data ?? [])].sort((a, b) => (b.closing_date || "").localeCompare(a.closing_date || ""));
  }, [closings.data]);

  const latestPettyClosing = useMemo(
    () => closingsDesc.find((c) => (c.account_type || "petty_cash") === "petty_cash"),
    [closingsDesc]
  );
  const latestBankClosing = useMemo(
    () => closingsDesc.find((c) => c.account_type === "bank"),
    [closingsDesc]
  );

  return (
    <RequirePermission permission="canViewMaterialContractorCosts" label="Accounts & Cash">
    <div>
      <PageHeader
        title="Accounts & Cash"
        description="Site expenses, petty cash movement and daily closing balances."
        actions={
          <Button variant="outline" size="sm" onClick={() => setMultiExpenseOpen(true)}>
            <Plus className="mr-1.5 size-4" /> Multi-Item Expense
          </Button>
        }
      />

      <div className="no-print mb-4 flex flex-wrap items-end gap-3">
        <div>
          <Label className="mb-1.5 block text-xs">From</Label>
          <Input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="w-40"
          />
        </div>
        <div>
          <Label className="mb-1.5 block text-xs">To</Label>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
        </div>
      </div>

      {/* Notice if Opening Balances are not yet configured */}
      {liveBalances && liveBalances.bank.opening === 0 && liveBalances.petty_cash.opening === 0 && (
        <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/30 p-3.5 flex items-start gap-3">
          <AlertCircle className="size-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 dark:text-amber-200 flex-1">
            <span className="font-bold">Initial Setup Required:</span> Bank and Petty Cash opening balances are currently ₹0.00.
            Please go to the <strong>Opening Balances</strong> tab to enter your true starting balances as of your go-live date.
          </div>
        </div>
      )}

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total expenses"
          value={currency(
            sum(
              (expenses.data ?? []).filter(
                (e) =>
                  !(e as any).is_void &&
                  !(e as any).deleted_at &&
                  (expenseProjectFilter === "all" || e.project_id === expenseProjectFilter) &&
                  (expenseCategoryFilter === "all" || e.category === expenseCategoryFilter)
              ),
              (r) => r.amount
            )
          )}
          tone="destructive"
          {...(showVoided ? { hint: "Active expenses (voided excluded from total)" } : {})}
        />
        <StatCard
          label="Money received"
          value={currency(
            sum(
              (clientPayments.data ?? []).filter(
                (p) => !(p as any).deleted_at && !(p as any).is_void && (p.payment_category !== "reversal")
              ),
              (r) => r.amount
            ) -
            sum(
              (clientPayments.data ?? []).filter(
                (p) => !(p as any).deleted_at && !(p as any).is_void && p.payment_category === "reversal"
              ),
              (r) => r.amount
            )
          )}
          tone="success"
          hint="Active client receipts (net of reversals)"
        />
        <StatCard
          label="Petty Cash Running Balance"
          value={currency(liveBalances?.petty_cash?.balance ?? (latestPettyClosing ? latestPettyClosing.closing_cash : 0))}
          hint={`In: ${currency(liveBalances?.petty_cash?.inflows ?? 0)} | Out: ${currency(liveBalances?.petty_cash?.outflows ?? 0)}`}
        />
        <StatCard
          label="Bank Account Running Balance"
          value={currency(liveBalances?.bank?.balance ?? (latestBankClosing ? latestBankClosing.closing_cash : 0))}
          tone="warning"
          hint={`In: ${currency(liveBalances?.bank?.inflows ?? 0)} | Out: ${currency(liveBalances?.bank?.outflows ?? 0)}`}
        />
      </div>

      <Tabs defaultValue="passbook">
        <div className="no-print overflow-x-auto pb-1">
          <TabsList className="w-max min-w-full">
            <TabsTrigger value="passbook">
              <Landmark className="mr-1.5 size-3.5 text-primary" /> Passbook (Zoho Banking)
            </TabsTrigger>
            <TabsTrigger value="summary">
              <BarChart3 className="mr-1.5 size-3.5" /> Account Summary
            </TabsTrigger>
            <TabsTrigger value="ledger">
              <BookOpen className="mr-1.5 size-3.5" /> Unified Ledger ({filteredLedger.length})
            </TabsTrigger>
            <TabsTrigger value="expenses">Expenses ({filteredExpenses.length})</TabsTrigger>
            <TabsTrigger value="client_receipts">
              <HandCoins className="mr-1.5 size-3.5" /> Client Receipts ({filteredClientPayments.length})
            </TabsTrigger>
            <TabsTrigger value="cash">Cash closing ({filteredClosings.length})</TabsTrigger>
            <TabsTrigger value="transfers">Transfers (Contra) ({filteredTransfers.length})</TabsTrigger>
            {(isMD || canWriteFinance) && (
              <TabsTrigger value="md_investments">
                <Landmark className="mr-1.5 size-3.5" /> MD Investments & Drawings ({(mdInvestments.data ?? []).length})
              </TabsTrigger>
            )}
            {(isMD || canWriteFinance) && (
              <TabsTrigger value="opening_balances">Opening Balances</TabsTrigger>
            )}
          </TabsList>
        </div>

        {/* ================= PASSBOOK (ZOHO BANKING RUNNING LEDGER) ================= */}
        <TabsContent value="passbook" className="mt-4 space-y-4">
          <PassbookLedgerTab
            events={passbookEvents}
            openingBalances={{
              bank: liveBalances?.bank?.opening ?? 0,
              petty_cash: liveBalances?.petty_cash?.opening ?? 0,
            }}
            projectOptions={projectOptions}
            onOpenParty360={(type, id) => setParty360Target({ type, id })}
            onOpenMdCapitalModal={isMD || canWriteFinance ? () => setMdInvestmentOpen(true) : undefined}
          />
        </TabsContent>

        {/* ================= ACCOUNT SUMMARY / TRIAL BALANCE ================= */}
        <TabsContent value="summary" className="mt-4 space-y-4">
          {balancesError && (
        <div className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm text-destructive font-medium">
          ⚠ Failed to load account balances. Figures shown may be incorrect. Please refresh or check your connection.
        </div>
      )}
      <AccountSummaryTab
            from={from}
            to={to}
            onFromChange={setFrom}
            onToChange={setTo}
            projectOptions={projectOptions}
            transactions={accountSummaryTransactions}
            transfers={(transfers.data ?? []).filter((t) => !(t as any).is_void && !(t as any).deleted_at)}
            openingBalances={{
              bank: liveBalances?.bank?.opening ?? 0,
              petty_cash: liveBalances?.petty_cash?.opening ?? 0,
            }}
          />
        </TabsContent>

        {/* ================= UNIFIED LEDGER ================= */}
        <TabsContent value="ledger" className="mt-4 space-y-4">
          {/* Summary Stat Cards */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border bg-card p-3">
              <span className="text-xs font-medium text-muted-foreground">Total Inflows (Client Receipts)</span>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-700">+{currency(ledgerTotalInflow)}</p>
            </div>
            <div className="rounded-lg border bg-card p-3">
              <span className="text-xs font-medium text-muted-foreground">Total Outflows (Wages, Materials, Subs, Expenses)</span>
              <p className="mt-1 font-mono text-xl font-bold text-destructive">-{currency(ledgerTotalOutflow)}</p>
            </div>
            <div className="rounded-lg border bg-card p-3">
              <span className="text-xs font-medium text-muted-foreground">Net Ledger Cash Movement</span>
              <p className={`mt-1 font-mono text-xl font-bold ${ledgerNetCashFlow >= 0 ? "text-emerald-700" : "text-destructive"}`}>
                {ledgerNetCashFlow >= 0 ? "+" : ""}{currency(ledgerNetCashFlow)}
              </p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="no-print rounded-lg border bg-card p-3 flex flex-wrap items-end gap-3">
            <div>
              <Label className="mb-1 block text-xs font-medium">Filter by Project</Label>
              <Select value={ledgerProjectFilter} onValueChange={setLedgerProjectFilter}>
                <SelectTrigger className="w-48 h-8 text-xs">
                  <SelectValue placeholder="All Projects" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Projects & Office</SelectItem>
                  {projectOptions.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="mb-1 block text-xs font-medium">Filter by Transaction Type</Label>
              <Select value={ledgerTypeFilter} onValueChange={setLedgerTypeFilter}>
                <SelectTrigger className="w-48 h-8 text-xs">
                  <SelectValue placeholder="All Types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Transaction Types</SelectItem>
                  <SelectItem value="Client Receipt">Client Receipt (Inflow)</SelectItem>
                  <SelectItem value="Supplier Payment">Supplier Payment (Outflow)</SelectItem>
                  <SelectItem value="Contractor Payment">Contractor Payment (Outflow)</SelectItem>
                  <SelectItem value="Subcontractor">Subcontractor Payment (Outflow)</SelectItem>
                  <SelectItem value="Expense">Office & Site Expense (Outflow)</SelectItem>
                  <SelectItem value="Wage Payment">Team Wages Paid (Outflow)</SelectItem>
                  <SelectItem value="Labour Advance">Labour Advance Paid (Outflow)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {(ledgerProjectFilter !== "all" || ledgerTypeFilter !== "all") && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setLedgerProjectFilter("all");
                  setLedgerTypeFilter("all");
                }}
                className="h-8 px-2 text-xs"
              >
                <RotateCcw className="mr-1 size-3" /> Reset
              </Button>
            )}
          </div>

          <div className="rounded-md bg-muted/40 p-2.5 text-xs text-muted-foreground border">
            <strong>Unified Ledger:</strong> Combines all actual money transactions (Client payments, Supplier payments, Contractor & Subcontractor payments, Expenses, Team Wages and Worker Advances) without double-counting.
          </div>

          <DataTable
            rows={filteredLedger}
            columns={ledgerColumns}
            loading={
              expenses.isLoading ||
              clientPayments.isLoading ||
              supplierPayments.isLoading ||
              contractorPayments.isLoading ||
              subcontractorPayments.isLoading ||
              wagePayments.isLoading ||
              wageAdvances.isLoading
            }
            exportName="brickweld-unified-ledger"
            exportTitle="Unified Financial Ledger Report"
            exportDescription="Consolidated money movements across all projects and departments"
            appliedFilters={{
              "Date Range": `${from} to ${to}`,
              ...(ledgerProjectFilter !== "all" ? { Project: projectName(ledgerProjectFilter) } : {}),
              ...(ledgerTypeFilter !== "all" ? { "Type": ledgerTypeFilter } : {}),
            }}
          />
        </TabsContent>

        {/* ================= EXPENSES ================= */}
        <TabsContent value="expenses" className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {canModify && (
              <div className="flex items-center gap-2">
                <Button onClick={() => setMultiExpenseOpen(true)} className="bg-primary hover:bg-primary/90">
                  <Plus className="mr-1.5 size-4" /> + Add More Expenses (Bulk)
                </Button>
                <FormDialog
                  title="Add Single Expense"
                  description="Record a site or office expense against a project."
                  trigger={
                    <Button variant="outline">
                      <Plus className="mr-1.5 size-4" /> Single Expense
                    </Button>
                  }
                  submitting={saveExpense.isPending}
                  initial={{ expense_date: today(), payment_method: "cash", material_name: "" }}
                  fields={expenseFields}
                  onSubmit={async (values) => {
                    await saveExpense.mutateAsync({
                      values: {
                        ...values,
                        project_id: values["project_id"] || null,
                        material_name: values["material_name"] || null,
                        amount: Number(values["amount"] ?? 0),
                        payment_source: values["payment_source"],
                      },
                    });
                  }}
                />
              </div>
            )}

            {/* Multi-expense Dialog */}
            <MultiExpenseDialog
              open={multiExpenseOpen}
              onOpenChange={setMultiExpenseOpen}
              projectOptions={projectOptions}
              categoryOptions={categoryOptions}
              onSuccess={() => expenses.refetch()}
            />

            {/* Expense Filters */}
            <div className="no-print flex flex-wrap items-end gap-2">
              <div className="flex items-center gap-2 px-2 py-1 rounded border bg-card text-xs">
                <Switch id="show-all-payments" checked={showAllPayments} onCheckedChange={setShowAllPayments} />
                <Label htmlFor="show-all-payments" className="text-xs cursor-pointer font-medium">
                  Show all payments (suppliers, contractors, wages, bank charges)
                </Label>
              </div>
              <VoidToggle showVoided={showVoided} onToggle={setShowVoided} voidCount={voidedExpensesCount} />
              <div>
                <Select value={expenseProjectFilter} onValueChange={setExpenseProjectFilter}>
                  <SelectTrigger className="w-40 h-8 text-xs">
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
                <Select value={expenseCategoryFilter} onValueChange={setExpenseCategoryFilter}>
                  <SelectTrigger className="w-36 h-8 text-xs">
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    {categoryOptions.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {(expenseProjectFilter !== "all" || expenseCategoryFilter !== "all") && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setExpenseProjectFilter("all");
                    setExpenseCategoryFilter("all");
                  }}
                  className="h-8 px-2 text-xs"
                >
                  <RotateCcw className="mr-1 size-3" /> Reset
                </Button>
              )}
            </div>
          </div>

          {editingExpense && (
            <FormDialog
              open={!!editingExpense}
              onOpenChange={(v) => !v && setEditingExpense(null)}
              title="Edit expense"
              fields={[
                ...expenseFields,
                { name: "edit_reason", label: "Reason for edit *", type: "text", required: true },
                {
                  name: "audit_status",
                  label: "Verification status",
                  type: "select",
                  options: [
                    { value: "verified", label: "Verified" },
                    { value: "pending_verification", label: "Pending Verification" },
                    { value: "corrected", label: "Corrected Entry" },
                  ],
                },
              ]}
              submitting={saveExpense.isPending}
              initial={{
                expense_date: editingExpense.expense_date,
                project_id: editingExpense.project_id ?? "",
                category: editingExpense.category,
                material_name: editingExpense.material_name ?? "",
                payment_method: editingExpense.payment_method ?? "cash",
                payment_source: (editingExpense as any).payment_source ?? "",
                amount: editingExpense.amount,
                description: editingExpense.description ?? "",
                edit_reason: "",
                audit_status: "corrected",
              }}
              onSubmit={async (values) => {
                const reason = String(values["edit_reason"] || "Expense updated");
                const auditStatus = String(values["audit_status"] || "corrected");
                const newVals = {
                  ...values,
                  project_id: values["project_id"] || null,
                  material_name: values["material_name"] || null,
                  amount: Number(values["amount"] ?? 0),
                };
                delete (newVals as any)["edit_reason"];
                delete (newVals as any)["audit_status"];
                await logRecordFieldDiffs(
                  "expenses",
                  editingExpense.id,
                  "expenses",
                  editingExpense as any,
                  newVals,
                  ["amount", "category", "material_name", "payment_method", "description", "expense_date"],
                  reason,
                  auditStatus
                );
                await saveExpense.mutateAsync({
                  id: editingExpense.id,
                  values: newVals,
                });
                setEditingExpense(null);
              }}
            />
          )}

          {deletingExpense && (
            <ConfirmDeleteDialog
              open={!!deletingExpense}
              onOpenChange={(v) => !v && setDeletingExpense(null)}
              tableName="expenses"
              recordId={deletingExpense.id}
              recordTitle={`Expense: ${deletingExpense.category} (${currency(deletingExpense.amount)})`}
              recordData={deletingExpense}
              title="Delete Expense"
              description={`Delete expense of ${currency(deletingExpense.amount)} (${deletingExpense.category})? This action will be logged and the MD will be notified.`}
              onConfirm={async () => {
                await deleteExpense.mutateAsync(deletingExpense.id);
                setDeletingExpense(null);
              }}
            />
          )}

          <DataTable
            rows={filteredExpenses}
            columns={expenseColumns}
            loading={expenses.isLoading}
            rowClassName={(r) => getRowMarkerClass(expenseMarkers.data?.[r.id])}
            exportName="brickweld-expenses"
            exportTitle="Expenses Report"
            exportDescription="Construction Project Control System — Expenses Report"
            appliedFilters={{
              "Date Range": `${from} to ${to}`,
              ...(expenseProjectFilter !== "all"
                ? { Project: projectName(expenseProjectFilter) }
                : {}),
              ...(expenseCategoryFilter !== "all" ? { Category: expenseCategoryFilter } : {}),
            }}
          />
        </TabsContent>

        {/* ================= CLIENT RECEIPTS ================= */}
        <TabsContent value="client_receipts" className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <HandCoins className="size-4 text-emerald-600" /> Client Receipts &amp; Inward Payments
              </h3>
              <p className="text-xs text-muted-foreground">
                All client remittances across projects credited to company bank accounts or petty cash.
              </p>
            </div>

            {canModify && (
              <Button size="sm" onClick={() => { setAddPaymentOpen(true); }} className="no-print">
                <Plus className="mr-1.5 size-3.5" /> Add Client Receipt
              </Button>
            )}

            <div className="no-print flex flex-wrap items-end gap-2">
              <VoidToggle showVoided={showVoided} onToggle={setShowVoided} voidCount={voidedPaymentsCount} />
              <div>
                <Select value={paymentProjectFilter} onValueChange={setPaymentProjectFilter}>
                  <SelectTrigger className="w-40 h-8 text-xs">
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
                <Select value={paymentCategoryFilter} onValueChange={setPaymentCategoryFilter}>
                  <SelectTrigger className="w-36 h-8 text-xs">
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    <SelectItem value="advance">Advance</SelectItem>
                    <SelectItem value="progress">Progress Payment</SelectItem>
                    <SelectItem value="final">Final Settlement</SelectItem>
                    <SelectItem value="reversal">Reversals</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {(paymentProjectFilter !== "all" || paymentCategoryFilter !== "all") && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setPaymentProjectFilter("all");
                    setPaymentCategoryFilter("all");
                  }}
                  className="h-8 px-2 text-xs"
                >
                  <RotateCcw className="mr-1 size-3" /> Reset
                </Button>
              )}
            </div>
          </div>

          <DataTable
            rows={filteredClientPayments}
            columns={paymentColumns}
            loading={clientPayments.isLoading}
            exportName="brickweld-client-receipts"
            exportTitle="Client Receipts Report"
            exportDescription="Construction Project Control System — Client Receipts Report"
            empty="No client receipts found for the selected date range."
            appliedFilters={{
              "Date Range": `${from} to ${to}`,
              ...(paymentProjectFilter !== "all"
                ? { Project: projectName(paymentProjectFilter) }
                : {}),
              ...(paymentCategoryFilter !== "all" ? { Category: paymentCategoryFilter } : {}),
            }}
          />

          {/* Help note for Accounts data-entry operator */}
          <div className="no-print rounded-lg border border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/30 p-3 flex gap-2">
            <Info className="size-4 mt-0.5 shrink-0 text-blue-600 dark:text-blue-400" />
            <div className="text-xs text-blue-800 dark:text-blue-300">
              <span className="font-semibold">How to enter a Client Receipt:</span>{" "}
              Click <strong>+ Add Client Receipt</strong>, then fill in: <strong>Project</strong>, <strong>Receipt Date</strong>,
              <strong>Amount</strong>, <strong>Payment Mode</strong> (Bank / Cheque / UPI / Cash), and the
              <strong>Reference No.</strong> (UTR / cheque number / transaction ID).
              The Receipt Number is auto-generated. Click <strong>Save</strong> to record. Use the
              <Pencil className="inline size-3 mx-0.5" /> button to edit a saved receipt.
            </div>
          </div>

          {/* Add Client Receipt dialog */}
          {addPaymentOpen && (
            <FormDialog
              open={addPaymentOpen}
              onOpenChange={(v) => !v && setAddPaymentOpen(false)}
              title="Add Client Receipt"
              fields={clientPaymentFields}
              submitting={saveClientPayment.isPending}
              initial={{
                receipt_number: genReceiptNum(),
                payment_date: today(),
                payment_method: "bank",
                payment_category: "progress",
                account_type: "bank",
              }}
              onSubmit={async (values) => {
                const recNum = (values["receipt_number"] as string)?.trim() || genReceiptNum();
                await saveClientPayment.mutateAsync({
                  values: {
                    receipt_number: recNum,
                    project_id: values["project_id"] || null,
                    payment_date: values["payment_date"],
                    payment_method: values["payment_method"] || "bank",
                    reference_number: values["reference_number"] || null,
                    amount: Number(values["amount"] ?? 0),
                    payment_category: values["payment_category"] || "progress",
                    account_type: values["account_type"] || "bank",
                    payment_source: values["account_type"] || "bank",
                    invoice_reference: values["invoice_reference"] || null,
                    notes: values["notes"] || null,
                    status: "confirmed",
                  },
                });
                setAddPaymentOpen(false);
              }}
            />
          )}

          {/* Edit Client Receipt dialog */}
          {editingPayment && (
            <FormDialog
              open={!!editingPayment}
              onOpenChange={(v) => !v && setEditingPayment(null)}
              title="Edit Client Receipt"
              fields={clientPaymentFields}
              submitting={saveClientPayment.isPending}
              initial={{
                receipt_number: editingPayment.receipt_number,
                project_id: editingPayment.project_id ?? "",
                payment_date: editingPayment.payment_date,
                payment_method: editingPayment.payment_method,
                reference_number: editingPayment.reference_number ?? "",
                amount: editingPayment.amount,
                payment_category: editingPayment.payment_category,
                account_type: editingPayment.account_type,
                invoice_reference: editingPayment.invoice_reference ?? "",
                notes: editingPayment.notes ?? "",
              }}
              onSubmit={async (values) => {
                await logRecordFieldDiffs(
                  "client_payments",
                  editingPayment.id,
                  "accounts",
                  editingPayment as Record<string, unknown>,
                  {
                    receipt_number: values["receipt_number"],
                    project_id: values["project_id"],
                    payment_date: values["payment_date"],
                    payment_method: values["payment_method"],
                    reference_number: values["reference_number"] || null,
                    amount: Number(values["amount"] ?? 0),
                    payment_category: values["payment_category"],
                    account_type: values["account_type"],
                    invoice_reference: values["invoice_reference"] || null,
                    notes: values["notes"] || null,
                  },
                  ["receipt_number", "project_id", "payment_date", "payment_method", "reference_number", "amount", "payment_category", "account_type", "invoice_reference", "notes"]
                );
                await saveClientPayment.mutateAsync({
                  id: editingPayment.id,
                  values: {
                    receipt_number: (values["receipt_number"] as string)?.trim() || editingPayment.receipt_number,
                    project_id: values["project_id"] || null,
                    payment_date: values["payment_date"],
                    payment_method: values["payment_method"] || "bank",
                    reference_number: values["reference_number"] || null,
                    amount: Number(values["amount"] ?? 0),
                    payment_category: values["payment_category"] || "progress",
                    account_type: values["account_type"] || "bank",
                    payment_source: values["account_type"] || "bank",
                    invoice_reference: values["invoice_reference"] || null,
                    notes: values["notes"] || null,
                  },
                });
                setEditingPayment(null);
              }}
            />
          )}

          {/* Printable Receipt Voucher Modal */}
          <PrintableClientReceipt
            receipt={printingPayment}
            open={!!printingPayment}
            onOpenChange={(v) => !v && setPrintingPayment(null)}
          />

        </TabsContent>

        {/* ================= CASH CLOSING ================= */}
        <TabsContent value="cash" className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {canModify && (
              <FormDialog
                title="Cash closing"
                description="Close the day's cash position for a project site."
                trigger={
                  <Button>
                    <Plus className="mr-2 size-4" /> Close cash
                  </Button>
                }
                submitting={saveClosing.isPending}
                initial={{
                  closing_date: today(),
                  account_type: "petty_cash",
                  opening_cash: 0,
                  cash_received: 0,
                  cash_expenses: 0,
                  other_transactions: 0,
                }}
                fields={closingFields}
                onSubmit={async (values) => {
                  const opening = Number(values["opening_cash"] ?? 0);
                  const received = Number(values["cash_received"] ?? 0);
                  const spent = Number(values["cash_expenses"] ?? 0);
                  const other = Number(values["other_transactions"] ?? 0);
                  await saveClosing.mutateAsync({
                    values: {
                      ...values,
                      project_id: values["project_id"] || null,
                      account_type: values["account_type"] || "petty_cash",
                      opening_cash: opening,
                      cash_received: received,
                      cash_expenses: spent,
                      other_transactions: other,
                      closing_cash: opening + received - spent + other,
                    },
                  });
                }}
              />
            )}

            {/* Closing Filters */}
            <div className="no-print flex flex-wrap items-center gap-2">
              <div>
                <Select value={closingProjectFilter} onValueChange={setClosingProjectFilter}>
                  <SelectTrigger className="w-44 h-8 text-xs">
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
                <Select value={closingAccountFilter} onValueChange={setClosingAccountFilter}>
                  <SelectTrigger className="w-36 h-8 text-xs">
                    <SelectValue placeholder="All Accounts" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Accounts</SelectItem>
                    <SelectItem value="petty_cash">Petty Cash</SelectItem>
                    <SelectItem value="bank">Bank Account</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {(closingProjectFilter !== "all" || closingAccountFilter !== "all") && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setClosingProjectFilter("all");
                    setClosingAccountFilter("all");
                  }}
                  className="h-8 px-2 text-xs"
                >
                  <RotateCcw className="mr-1 size-3" /> Reset
                </Button>
              )}
            </div>
          </div>

          {editingClosing && (
            <FormDialog
              open={!!editingClosing}
              onOpenChange={(v) => !v && setEditingClosing(null)}
              title="Edit cash closing"
              fields={[
                ...closingFields,
                { name: "edit_reason", label: "Reason for edit *", type: "text", required: true },
                {
                  name: "audit_status",
                  label: "Verification status",
                  type: "select",
                  options: [
                    { value: "verified", label: "Verified" },
                    { value: "pending_verification", label: "Pending Verification" },
                    { value: "corrected", label: "Corrected Entry" },
                  ],
                },
              ]}
              submitting={saveClosing.isPending}
              initial={{
                closing_date: editingClosing.closing_date,
                project_id: editingClosing.project_id ?? "",
                account_type: editingClosing.account_type || "petty_cash",
                opening_cash: editingClosing.opening_cash,
                cash_received: editingClosing.cash_received,
                cash_expenses: editingClosing.cash_expenses,
                other_transactions: editingClosing.other_transactions,
                remarks: editingClosing.remarks ?? "",
                edit_reason: "",
                audit_status: "corrected",
              }}
              onSubmit={async (values) => {
                const reason = String(values["edit_reason"] || "Closing updated");
                const auditStatus = String(values["audit_status"] || "corrected");
                const opening = Number(values["opening_cash"] ?? 0);
                const received = Number(values["cash_received"] ?? 0);
                const spent = Number(values["cash_expenses"] ?? 0);
                const other = Number(values["other_transactions"] ?? 0);
                await logRecordFieldDiffs(
                  "cash_closing",
                  editingClosing.id,
                  "accounts",
                  editingClosing as Record<string, unknown>,
                  {
                    closing_date: values["closing_date"],
                    account_type: values["account_type"] || "petty_cash",
                    opening_cash: opening,
                    cash_received: received,
                    cash_expenses: spent,
                    other_transactions: other,
                  },
                  ["closing_date", "account_type", "opening_cash", "cash_received", "cash_expenses", "other_transactions"],
                  reason,
                  auditStatus
                );
                const saveVals = {
                  ...values,
                  project_id: values["project_id"] || null,
                  account_type: values["account_type"] || "petty_cash",
                  opening_cash: opening,
                  cash_received: received,
                  cash_expenses: spent,
                  other_transactions: other,
                  closing_cash: opening + received - spent + other,
                };
                delete (saveVals as any)["edit_reason"];
                delete (saveVals as any)["audit_status"];
                await saveClosing.mutateAsync({
                  id: editingClosing.id,
                  values: saveVals,
                });
                setEditingClosing(null);
              }}
            />
          )}

          {deletingClosing && (
            <ConfirmDeleteDialog
              open={!!deletingClosing}
              onOpenChange={(v) => !v && setDeletingClosing(null)}
              tableName="cash_closing"
              recordId={deletingClosing.id}
              recordTitle={`Cash Closing: ${dateFmt(deletingClosing.closing_date)} (${deletingClosing.account_type || "Petty Cash"})`}
              recordData={deletingClosing}
              title="Delete Cash Closing"
              description={`Delete cash closing for ${dateFmt(deletingClosing.closing_date)}? This action will be logged and the MD will be notified.`}
              onConfirm={async () => {
                await deleteClosing.mutateAsync(deletingClosing.id);
                setDeletingClosing(null);
              }}
            />
          )}

          <DataTable
            rows={filteredClosings}
            columns={closingColumns}
            loading={closings.isLoading}
            exportName="brickweld-cash-closing"
            exportTitle="Cash Closing Report"
            exportDescription="Construction Project Control System — Cash Closing Report"
            appliedFilters={{
              "Date Range": `${from} to ${to}`,
              ...(closingProjectFilter !== "all"
                ? { Project: projectName(closingProjectFilter) }
                : {}),
              ...(closingAccountFilter !== "all"
                ? { Account: closingAccountFilter === "bank" ? "Bank Account" : "Petty Cash" }
                : {}),
            }}
          />
        </TabsContent>

        {/* ================= TRANSFERS ================= */}
        <TabsContent value="transfers" className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {canModify && (
              <FormDialog
                title="Transfer Funds (Contra)"
                description="Transfer funds between Bank Account and Petty Cash."
                trigger={
                  <Button>
                    <Plus className="mr-2 size-4" /> New Transfer
                  </Button>
                }
                submitting={saveTransfer.isPending}
                initial={{
                  transfer_date: today(),
                  from_account: "bank",
                  to_account: "petty_cash",
                  amount: 0,
                  reference_number: "",
                  remarks: "",
                }}
                fields={transferFields}
                onSubmit={async (values) => {
                  const fromAcc = values["from_account"] || "bank";
                  const toAcc = values["to_account"] || "petty_cash";
                  if (fromAcc === toAcc) {
                    toast.error("Source and destination accounts must be different for a transfer.");
                    return;
                  }
                  const amount = Number(values["amount"] ?? 0);
                  if (amount <= 0) {
                    toast.error("Transfer amount must be greater than zero.");
                    return;
                  }
                  await saveTransfer.mutateAsync({
                    values: {
                      ...values,
                      project_id: values["project_id"] || null,
                      from_account: fromAcc,
                      to_account: toAcc,
                      amount,
                      reference_number: values["reference_number"] || null,
                      remarks: values["remarks"] || null,
                    },
                  });
                }}
              />
            )}

            {/* Transfer Filters */}
            <div className="no-print flex flex-wrap items-end gap-2">
              <div>
                <Select value={transferProjectFilter} onValueChange={setTransferProjectFilter}>
                  <SelectTrigger className="w-40 h-8 text-xs">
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

              {transferProjectFilter !== "all" && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setTransferProjectFilter("all")}
                  className="h-8 px-2 text-xs"
                >
                  <RotateCcw className="mr-1 size-3" /> Reset
                </Button>
              )}
            </div>
          </div>

          {editingTransfer && (
            <FormDialog
              open={!!editingTransfer}
              onOpenChange={(v) => !v && setEditingTransfer(null)}
              title="Edit Transfer"
              fields={transferFields}
              submitting={saveTransfer.isPending}
              initial={{
                transfer_date: editingTransfer.transfer_date,
                project_id: editingTransfer.project_id ?? "",
                from_account: editingTransfer.from_account,
                to_account: editingTransfer.to_account,
                amount: editingTransfer.amount,
                reference_number: editingTransfer.reference_number ?? "",
                remarks: editingTransfer.remarks ?? "",
              }}
              onSubmit={async (values) => {
                const amount = Number(values["amount"] ?? 0);
                await logRecordFieldDiffs(
                  "account_transfers",
                  editingTransfer.id,
                  "accounts",
                  editingTransfer as Record<string, unknown>,
                  {
                    transfer_date: values["transfer_date"],
                    from_account: values["from_account"],
                    to_account: values["to_account"],
                    amount,
                    reference_number: values["reference_number"] || null,
                    remarks: values["remarks"] || null,
                  },
                  ["transfer_date", "from_account", "to_account", "amount", "reference_number", "remarks"]
                );
                await saveTransfer.mutateAsync({
                  id: editingTransfer.id,
                  values: {
                    ...values,
                    project_id: values["project_id"] || null,
                    from_account: values["from_account"] || "bank",
                    to_account: values["to_account"] || "petty_cash",
                    amount,
                    reference_number: values["reference_number"] || null,
                    remarks: values["remarks"] || null,
                  },
                });
                setEditingTransfer(null);
              }}
            />
          )}

          {deletingTransfer && (
            <ConfirmDeleteDialog
              open={!!deletingTransfer}
              onOpenChange={(v) => !v && setDeletingTransfer(null)}
              tableName="account_transfers"
              recordId={deletingTransfer.id}
              recordTitle={`Transfer: ${currency(deletingTransfer.amount)} (${deletingTransfer.from_account} → ${deletingTransfer.to_account})`}
              recordData={deletingTransfer}
              title="Delete Transfer"
              description={`Delete transfer of ${currency(deletingTransfer.amount)} (${dateFmt(deletingTransfer.transfer_date)})? This action will be logged and the MD will be notified.`}
              onConfirm={async () => {
                await deleteTransfer.mutateAsync(deletingTransfer.id);
                setDeletingTransfer(null);
              }}
            />
          )}

          <DataTable
            rows={filteredTransfers}
            columns={transferColumns}
            loading={transfers.isLoading}
            exportName="brickweld-transfers"
            exportTitle="Account Transfers Report"
            exportDescription="Construction Project Control System — Account Transfers Report"
            appliedFilters={{
              "Date Range": `${from} to ${to}`,
              ...(transferProjectFilter !== "all"
                ? { Project: projectName(transferProjectFilter) }
                : {}),
            }}
          />
        </TabsContent>
        {/* ================= MD INVESTMENTS ================= */}
        {(isMD || canWriteFinance) && (
          <TabsContent value="md_investments" className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  <Landmark className="size-4 text-primary" /> MD Capital Investments
                </h3>
                <p className="text-xs text-muted-foreground">
                  Managing Director capital infusions credited to Bank or Petty Cash.
                </p>
              </div>
              <Button size="sm" onClick={() => setMdInvestmentOpen(true)} className="no-print">
                <Plus className="mr-1.5 size-3.5" /> MD Investment
              </Button>
            </div>
            <DataTable
              rows={(mdInvestments.data ?? []).filter((inv: any) => !inv.is_void)}
              columns={[
                { header: "Date", cell: (r: any) => dateFmt(r.investment_date), value: (r: any) => r.investment_date },
                {
                  header: "Source",
                  cell: (r: any) => (
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${r.payment_source === "bank" ? "bg-sky-100 text-sky-800" : "bg-amber-100 text-amber-800"}`}>
                      {r.payment_source === "bank" ? "Bank Account" : "Petty Cash"}
                    </span>
                  ),
                  value: (r: any) => r.payment_source,
                },
                { header: "Reference", cell: (r: any) => r.reference_number || "—", value: (r: any) => r.reference_number },
                { header: "Remarks", cell: (r: any) => r.remarks || "—", value: (r: any) => r.remarks },
                {
                  header: "Type",
                  cell: (r: any) => (
                    <Badge variant={r.transaction_type === "drawing" ? "destructive" : "default"}>
                      {r.transaction_type === "drawing"
                        ? "Owner Drawing (Outflow)"
                        : "Owner Contribution (Inflow)"}
                    </Badge>
                  ),
                  value: (r: any) =>
                    r.transaction_type === "drawing" ? "Owner Drawing" : "Owner Contribution",
                },
                {
                  header: "Amount",
                  cell: (r: any) =>
                    r.transaction_type === "drawing" ? (
                      <span className="font-mono font-bold text-destructive">
                        -{currency(r.amount)}
                      </span>
                    ) : (
                      <span className="font-mono font-bold text-emerald-700">
                        +{currency(r.amount)}
                      </span>
                    ),
                  value: (r: any) => r.amount,
                  className: "text-right",
                },
              ]}
              loading={mdInvestments.isLoading}
              exportName="brickweld-md-investments"
              exportTitle="MD Capital Investments & Drawings"
            />
          </TabsContent>
        )}

        {/* ================= OPENING BALANCES ================= */}
        {(isMD || canWriteFinance) && (
          <OpeningBalancesTab />
        )}
      </Tabs>
      {/* Void Confirmation Modal */}
      {voidingTarget && (
        <ConfirmVoidDialog
          open={!!voidingTarget}
          onOpenChange={(v) => !v && setVoidingTarget(null)}
          tableName={voidingTarget.table}
          recordId={voidingTarget.id}
          recordTitle={voidingTarget.title}
          isAlreadyVoid={voidingTarget.isVoid}
          label={voidingTarget.label}
        />
      )}

      {/* Universal Zoho Buyer & Vendor 360° Workspace Dialog */}
      {party360Target && (
        <Party360Dialog
          open={!!party360Target}
          onOpenChange={(v) => !v && setParty360Target(null)}
          partyType={party360Target.type}
          partyId={party360Target.id}
          initialTab="statement"
        />
      )}

      {/* Printable A4 Expense & Document Voucher Modal */}
      <PrintableVoucherDialog
        open={!!voucherModalData}
        onOpenChange={(v) => !v && setVoucherModalData(null)}
        data={voucherModalData}
      />
    </div>
    </RequirePermission>
  );
}
