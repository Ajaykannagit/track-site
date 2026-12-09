import React, { useMemo, useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { currency, dateFmt } from "@/lib/format";
import {
  Printer,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Building2,
  TrendingUp,
  TrendingDown,
  Info,
} from "lucide-react";
import { downloadCsv, type CsvColumn } from "@/lib/csv";
import { ZOHO_CHART_OF_ACCOUNTS } from "@/lib/chartOfAccounts";

export interface ZohoPLExpenseItem {
  id: string;
  date: string;
  account: string;
  amount: number;
  project_id?: string | null;
  projectName?: string | undefined;
  party?: string | undefined;
  reference_number?: string;
  notes?: string;
  payment_source?: string;
}

interface ZohoProfitLossViewProps {
  from: string;
  to: string;
  onFromChange: (val: string) => void;
  onToChange: (val: string) => void;
  expenses: ZohoPLExpenseItem[];
  income?: {
    id: string;
    date: string;
    account: string;
    amount: number;
    projectName?: string | undefined;
    party?: string | undefined;
  }[];
  equitySummary?: {
    investments: number;
    drawings: number;
    net: number;
  };
  projectOptions?: { value: string; label: string }[];
}

export function ZohoProfitLossView({
  from,
  to,
  onFromChange,
  onToChange,
  expenses,
  income = [],
  equitySummary,
  projectOptions = [],
}: ZohoProfitLossViewProps) {
  const [selectedProject, setSelectedProject] = useState<string>("all");
  const [drilldownAccount, setDrilldownAccount] = useState<string | null>(null);

  // Filter items by project
  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (selectedProject !== "all" && e.project_id !== selectedProject) return false;
      return true;
    });
  }, [expenses, selectedProject]);

  const filteredIncome = useMemo(() => {
    return income.filter((inc) => {
      // Income can also be filtered if attached to project
      return true;
    });
  }, [income, selectedProject]);

  // Aggregate expenses by Account Name
  const accountTotals = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();

    for (const exp of filteredExpenses) {
      const acct = exp.account || "Other Expenses";
      const existing = map.get(acct) || { total: 0, count: 0 };
      existing.total += Number(exp.amount || 0);
      existing.count += 1;
      map.set(acct, existing);
    }

    // Sort accounts alphabetically matching Zoho Books style
    return Array.from(map.entries())
      .map(([account, data]) => ({
        account,
        total: data.total,
        count: data.count,
      }))
      .sort((a, b) => a.account.localeCompare(b.account));
  }, [filteredExpenses]);

  const totalExpense = useMemo(() => {
    return accountTotals.reduce((sum, item) => sum + item.total, 0);
  }, [accountTotals]);

  const totalIncome = useMemo(() => {
    return filteredIncome.reduce((sum, item) => sum + item.amount, 0);
  }, [filteredIncome]);

  const netProfitLoss = totalIncome - totalExpense;

  // Drilldown items for modal
  const drilldownItems = useMemo(() => {
    if (!drilldownAccount) return [];
    return filteredExpenses.filter(
      (e) => (e.account || "Other Expenses").trim().toLowerCase() === drilldownAccount.trim().toLowerCase()
    );
  }, [filteredExpenses, drilldownAccount]);

  const handleExportCsv = () => {
    const rows = accountTotals.map((item) => ({
      account: item.account,
      transactions: item.count,
      total: item.total,
    }));

    const cols: CsvColumn<(typeof rows)[0]>[] = [
      { header: "ACCOUNT", value: (r) => r.account },
      { header: "TRANSACTIONS", value: (r) => r.transactions },
      { header: "TOTAL (INR)", value: (r) => Number(r.total || 0).toFixed(2) },
    ];

    downloadCsv(`Zoho_Books_Profit_and_Loss_${from}_to_${to}.csv`, rows, cols);
  };

  return (
    <div className="space-y-4">
      {/* Zoho Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 rounded-xl border bg-card/60 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold">
            <Building2 className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Business Overview • Reports • Zoho Books Sync
              </span>
              <Badge variant="outline" className="text-[10px] font-mono border-primary/30 text-primary">
                Brickweld Private Limited
              </Badge>
            </div>
            <h2 className="text-xl font-bold tracking-tight">
              Profit and Loss
            </h2>
            <p className="text-xs text-muted-foreground font-mono">
              From {dateFmt(from)} To {dateFmt(to)} • Cash/Accrual
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            className="h-8 gap-1.5 text-xs"
          >
            <FileSpreadsheet className="size-3.5" /> Export CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="h-8 gap-1.5 text-xs no-print"
          >
            <Printer className="size-3.5" /> Print
          </Button>
        </div>
      </div>

      {/* Date & Project Filter Bar */}
      <div className="p-3 rounded-lg border bg-muted/20 flex flex-wrap items-center gap-3 no-print">
        <div className="flex items-center gap-2">
          <Label className="text-xs whitespace-nowrap">From:</Label>
          <Input
            type="date"
            value={from}
            onChange={(e) => onFromChange(e.target.value)}
            className="h-8 w-36 text-xs"
          />
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-xs whitespace-nowrap">To:</Label>
          <Input
            type="date"
            value={to}
            onChange={(e) => onToChange(e.target.value)}
            className="h-8 w-36 text-xs"
          />
        </div>
        {projectOptions.length > 0 && (
          <div className="flex items-center gap-2">
            <Label className="text-xs whitespace-nowrap">Project:</Label>
            <Select value={selectedProject} onValueChange={setSelectedProject}>
              <SelectTrigger className="h-8 w-48 text-xs">
                <SelectValue placeholder="All Projects" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Projects (Company Wide)</SelectItem>
                {projectOptions.map((p) => (
                  <SelectItem key={p.value} value={p.value}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="shadow-none">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground font-medium">Total Operating Revenue</div>
            <div className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
              {currency(totalIncome)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">Approved billings & client receipts</p>
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground font-medium">Total Operating Expenses</div>
            <div className="text-xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-1">
              {currency(totalExpense)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">Across {accountTotals.length} ledger accounts</p>
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground font-medium">Net Profit / (Loss)</div>
            <div
              className={`text-xl font-bold font-mono mt-1 ${
                netProfitLoss >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {currency(netProfitLoss)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {netProfitLoss >= 0 ? "Surplus for period" : "Operating deficit"}
            </p>
          </CardContent>
        </Card>
      </div>

      {equitySummary && (
        <Card className="shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold">
              Equity &amp; Capital Movements (Investments &amp; Drawings)
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3 text-sm">
            <div>
              <div className="text-xs text-muted-foreground">Investments (Capital Introduced)</div>
              <div className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                {currency(equitySummary.investments)}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Drawings (Owner Withdrawals)</div>
              <div className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                {currency(equitySummary.drawings)}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Net Equity Movement</div>
              <div className="font-mono font-semibold">{currency(equitySummary.net)}</div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Zoho Books Style Clean Profit & Loss Statement Table */}
      <div className="rounded-xl border bg-card overflow-hidden shadow-xs">
        <div className="p-3 border-b bg-muted/30 flex justify-between items-center">
          <div>
            <h3 className="font-semibold text-xs tracking-wider uppercase text-muted-foreground">
              Operating Expenses Statement
            </h3>
          </div>
          <div className="text-xs text-muted-foreground font-mono">
            Currency: INR (₹)
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50 text-xs font-semibold">
              <TableHead className="w-[60%] font-bold tracking-wider text-foreground">ACCOUNT</TableHead>
              <TableHead className="w-[15%] text-center font-bold tracking-wider text-foreground">VOUCHERS</TableHead>
              <TableHead className="w-[25%] text-right font-bold tracking-wider text-foreground">TOTAL (₹)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {accountTotals.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="text-center py-8 text-sm text-muted-foreground italic">
                  No expense records found for this period.
                </TableCell>
              </TableRow>
            ) : (
              accountTotals.map((item) => (
                <TableRow
                  key={item.account}
                  onClick={() => setDrilldownAccount(item.account)}
                  className="cursor-pointer hover:bg-muted/40 transition-colors"
                >
                  <TableCell className="py-2.5 font-medium text-xs sm:text-sm text-primary hover:underline flex items-center gap-2">
                    <ChevronRight className="size-3.5 text-muted-foreground" />
                    <span>{item.account}</span>
                  </TableCell>
                  <TableCell className="py-2.5 text-center text-xs font-mono text-muted-foreground">
                    {item.count}
                  </TableCell>
                  <TableCell className="py-2.5 text-right font-mono font-medium text-xs sm:text-sm">
                    {Number(item.total).toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </TableCell>
                </TableRow>
              ))
            )}

            {/* Total Expenses Row */}
            <TableRow className="border-t-2 font-bold bg-muted/40">
              <TableCell className="py-3 text-sm font-bold uppercase tracking-wider">
                Total Expenses
              </TableCell>
              <TableCell className="py-3 text-center text-xs font-mono">
                {filteredExpenses.length}
              </TableCell>
              <TableCell className="py-3 text-right font-mono text-base font-bold text-foreground">
                {Number(totalExpense).toLocaleString("en-IN", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>

      {/* Drilldown Modal */}
      <Dialog open={!!drilldownAccount} onOpenChange={(open) => !open && setDrilldownAccount(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <FileText className="size-4 text-primary" />
              <span>Account Ledger: {drilldownAccount}</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Transaction breakdown for {drilldownAccount} between {dateFmt(from)} and {dateFmt(to)}.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto mt-2 border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 text-xs">
                  <TableHead className="w-[18%]">Date</TableHead>
                  <TableHead className="w-[28%]">Project / Party</TableHead>
                  <TableHead className="w-[34%]">Notes / Remarks</TableHead>
                  <TableHead className="w-[20%] text-right">Amount (₹)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {drilldownItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-6 text-xs text-muted-foreground">
                      No voucher records.
                    </TableCell>
                  </TableRow>
                ) : (
                  drilldownItems.map((item) => (
                    <TableRow key={item.id} className="text-xs">
                      <TableCell className="font-mono">{dateFmt(item.date)}</TableCell>
                      <TableCell>
                        <div className="font-medium">{item.projectName || "General / Head Office"}</div>
                        {item.party && <div className="text-[11px] text-muted-foreground">{item.party}</div>}
                      </TableCell>
                      <TableCell className="text-muted-foreground max-w-[200px] truncate">
                        {item.notes || item.reference_number || "—"}
                      </TableCell>
                      <TableCell className="text-right font-mono font-medium">
                        {currency(item.amount)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex justify-between items-center pt-2 text-xs font-semibold">
            <span>Total for {drilldownAccount}:</span>
            <span className="font-mono text-sm">
              {currency(drilldownItems.reduce((acc, curr) => acc + curr.amount, 0))}
            </span>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
