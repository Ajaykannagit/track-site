import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { BookOpen, Lock, Plus } from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import { DataTable } from "@/components/DataTable";
import { FormDialog, type Field } from "@/components/FormDialog";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRows, useSaveRow } from "@/lib/db";
import { currency, dateFmt, today } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/journals")({
  component: JournalsPage,
});

function JournalsPage() {
  const [tab, setTab] = useState("journals");
  const journals = useRows<any>("manual_journals", { order: { col: "journal_date", asc: false } });
  const locks = useRows<any>("transaction_locks", { order: { col: "module_name", asc: true } });

  const saveJournal = useSaveRow("manual_journals", "Manual Journal");
  const saveLock = useSaveRow("transaction_locks", "Transaction Lock");

  const activeJournals = useMemo(() => (journals.data ?? []).filter((j: any) => !j.deleted_at), [journals.data]);

  const journalFields: Field[] = [
    { name: "journal_number", label: "Journal #", required: true, placeholder: "e.g. JRN-001" },
    { name: "journal_date", label: "Date", type: "date", required: true },
    { name: "debit_account", label: "Debit Account", required: true, placeholder: "e.g. Petty Cash" },
    { name: "credit_account", label: "Credit Account", required: true, placeholder: "e.g. Owner's Equity" },
    { name: "amount", label: "Amount (₹)", type: "number", required: true },
    { name: "reference_number", label: "Reference #" },
    { name: "notes", label: "Notes", type: "textarea" },
  ];

  const lockFields: Field[] = [
    {
      name: "module_name",
      label: "Module",
      type: "select",
      required: true,
      options: [
        { value: "sales", label: "Sales & Invoices" },
        { value: "purchases", label: "Purchases & Bills" },
        { value: "banking", label: "Banking & Cash" },
        { value: "accountant", label: "Accountant & Journals" },
      ],
    },
    { name: "locked_before_date", label: "Lock Transactions On or Before", type: "date", required: true },
    { name: "reason", label: "Reason", placeholder: "e.g. GST Return Filed / Audit Closed" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manual Journals & Transaction Locking"
        description="Record double-entry manual journals and lock past accounting periods."
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="journals"><BookOpen className="mr-1.5 size-3.5" /> Manual Journals ({activeJournals.length})</TabsTrigger>
          <TabsTrigger value="locks"><Lock className="mr-1.5 size-3.5" /> Transaction Locking ({(locks.data ?? []).length})</TabsTrigger>
        </TabsList>

        <TabsContent value="journals" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <FormDialog
              title="New Manual Journal"
              trigger={<Button size="sm"><Plus className="mr-1.5 size-4" /> New Journal</Button>}
              fields={journalFields}
              initial={{ journal_date: today(), status: "published" }}
              submitting={saveJournal.isPending}
              onSubmit={async (v) => {
                await saveJournal.mutateAsync({ values: { ...v, amount: Number(v["amount"] || 0) } });
              }}
            />
          </div>
          <DataTable
            rows={activeJournals}
            columns={[
              { header: "Date", cell: (r) => dateFmt(r.journal_date) },
              { header: "Journal #", cell: (r) => <span className="font-mono font-semibold">{r.journal_number}</span> },
              { header: "Debit", cell: (r) => r.debit_account },
              { header: "Credit", cell: (r) => r.credit_account },
              { header: "Amount", className: "text-right", cell: (r) => <span className="font-mono font-semibold">{currency(r.amount)}</span> },
              { header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
            ]}
          />
        </TabsContent>

        <TabsContent value="locks" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <FormDialog
              title="Set Transaction Lock"
              trigger={<Button size="sm"><Plus className="mr-1.5 size-4" /> Lock Period</Button>}
              fields={lockFields}
              initial={{ locked_before_date: today() }}
              submitting={saveLock.isPending}
              onSubmit={async (v) => {
                await saveLock.mutateAsync({ values: v });
              }}
            />
          </div>
          <DataTable
            rows={locks.data ?? []}
            columns={[
              { header: "Module", cell: (r) => <span className="capitalize font-semibold">{r.module_name}</span> },
              { header: "Locked On/Before", cell: (r) => dateFmt(r.locked_before_date) },
              { header: "Reason", cell: (r) => r.reason || "—" },
            ]}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
