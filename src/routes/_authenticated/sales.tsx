import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { FileText, Plus, Receipt, Truck, FileMinus, Landmark } from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import { DataTable, StatCard, type Column } from "@/components/DataTable";
import { FormDialog, type Field } from "@/components/FormDialog";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRows, useSaveRow, useDeleteRow } from "@/lib/db";
import { currency, dateFmt, today } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/sales")({
  component: SalesPage,
});

function SalesPage() {
  const [tab, setTab] = useState("invoices");
  const clients = useRows<any>("clients", { order: { col: "name", asc: true } });
  const projects = useRows<any>("projects", { order: { col: "name", asc: true } });

  const invoices = useRows<any>("sales_invoices", { order: { col: "invoice_date", asc: false } });
  const orders = useRows<any>("sales_orders", { order: { col: "order_date", asc: false } });
  const challans = useRows<any>("delivery_challans", { order: { col: "challan_date", asc: false } });
  const creditNotes = useRows<any>("credit_notes", { order: { col: "credit_date", asc: false } });

  const saveInvoice = useSaveRow("sales_invoices", "Tax Invoice");
  const deleteInvoice = useDeleteRow("sales_invoices", "Tax Invoice");
  const saveOrder = useSaveRow("sales_orders", "Sales Order");
  const saveChallan = useSaveRow("delivery_challans", "Delivery Challan");
  const saveCredit = useSaveRow("credit_notes", "Credit Note");

  const clientOptions = useMemo(
    () => (clients.data ?? []).filter((c: any) => !c.deleted_at).map((c: any) => ({ value: c.id, label: c.name })),
    [clients.data]
  );
  const projectOptions = useMemo(
    () => (projects.data ?? []).filter((p: any) => !p.deleted_at).map((p: any) => ({ value: p.id, label: `${p.name} (${p.project_code})` })),
    [projects.data]
  );

  const cName = (id: string | null) => (clients.data ?? []).find((c: any) => c.id === id)?.name || "—";
  const pName = (id: string | null) => (projects.data ?? []).find((p: any) => p.id === id)?.name || "—";

  const activeInvoices = useMemo(() => (invoices.data ?? []).filter((r: any) => !r.deleted_at), [invoices.data]);
  const activeOrders = useMemo(() => (orders.data ?? []).filter((r: any) => !r.deleted_at), [orders.data]);
  const activeChallans = useMemo(() => (challans.data ?? []).filter((r: any) => !r.deleted_at), [challans.data]);
  const activeCredits = useMemo(() => (creditNotes.data ?? []).filter((r: any) => !r.deleted_at), [creditNotes.data]);

  const totalInvoiced = activeInvoices.reduce((s: number, r: any) => s + Number(r.total_amount || 0), 0);
  const totalOutputTax = activeInvoices.reduce((s: number, r: any) => s + Number(r.tax_amount || 0), 0);
  const totalCredits = activeCredits.reduce((s: number, r: any) => s + Number(r.total_amount || 0), 0);

  const invoiceFields: Field[] = [
    { name: "invoice_number", label: "Invoice No", required: true, placeholder: "e.g. INV-004" },
    { name: "invoice_date", label: "Invoice Date", type: "date", required: true },
    { name: "due_date", label: "Due Date", type: "date" },
    { name: "client_id", label: "Customer (Bill To)", type: "select", options: clientOptions, required: true },
    { name: "project_id", label: "Project / Site", type: "select", options: projectOptions },
    { name: "place_of_supply", label: "Place of Supply", placeholder: "e.g. Karnataka (29) or Tamil Nadu (33)" },
    {
      name: "tax_type",
      label: "Tax Type",
      type: "select",
      options: [
        { value: "cgst_sgst", label: "CGST + SGST (Tamil Nadu)" },
        { value: "igst", label: "IGST (Inter-State)" },
      ],
    },
    { name: "hsn_sac", label: "HSN / SAC", placeholder: "995414" },
    { name: "subtotal", label: "Sub Total (₹)", type: "number", required: true },
    { name: "tax_amount", label: "GST / IGST Amount (₹)", type: "number" },
    { name: "tds_amount", label: "TDS / Withheld (₹)", type: "number" },
    {
      name: "status",
      label: "Status",
      type: "select",
      options: [
        { value: "draft", label: "Draft" },
        { value: "sent", label: "Sent" },
        { value: "paid", label: "Paid" },
        { value: "overdue", label: "Overdue" },
      ],
    },
    { name: "notes", label: "Notes / Description", type: "textarea" },
  ];

  const orderFields: Field[] = [
    { name: "order_number", label: "Sales Order #", required: true, placeholder: "e.g. SO-001" },
    { name: "order_date", label: "Order Date", type: "date", required: true },
    { name: "client_id", label: "Customer", type: "select", options: clientOptions, required: true },
    { name: "project_id", label: "Project", type: "select", options: projectOptions },
    { name: "subtotal", label: "Sub Total (₹)", type: "number", required: true },
    { name: "tax_amount", label: "Tax Amount (₹)", type: "number" },
    {
      name: "status",
      label: "Status",
      type: "select",
      options: [
        { value: "draft", label: "Draft" },
        { value: "confirmed", label: "Confirmed" },
        { value: "closed", label: "Closed" },
      ],
    },
    { name: "notes", label: "Notes", type: "textarea" },
  ];

  const challanFields: Field[] = [
    { name: "challan_number", label: "Challan #", required: true, placeholder: "e.g. DC-001" },
    { name: "challan_date", label: "Challan Date", type: "date", required: true },
    { name: "client_id", label: "Customer", type: "select", options: clientOptions, required: true },
    { name: "project_id", label: "Project", type: "select", options: projectOptions },
    {
      name: "status",
      label: "Status",
      type: "select",
      options: [
        { value: "open", label: "Open" },
        { value: "delivered", label: "Delivered" },
        { value: "invoiced", label: "Invoiced" },
      ],
    },
    { name: "notes", label: "Items / Remarks", type: "textarea" },
  ];

  const creditFields: Field[] = [
    { name: "credit_note_number", label: "Credit Note #", required: true, placeholder: "e.g. CN-001" },
    { name: "credit_date", label: "Credit Date", type: "date", required: true },
    { name: "client_id", label: "Customer", type: "select", options: clientOptions, required: true },
    { name: "project_id", label: "Project", type: "select", options: projectOptions },
    { name: "amount", label: "Amount (₹)", type: "number", required: true },
    { name: "tax_amount", label: "Tax Amount (₹)", type: "number" },
    { name: "reason", label: "Reason", type: "textarea" },
  ];

  const invoiceCols: Column<any>[] = [
    { header: "Date", value: (r: any) => r.invoice_date, cell: (r: any) => dateFmt(r.invoice_date) },
    { header: "Invoice #", value: (r: any) => r.invoice_number, cell: (r: any) => <span className="font-mono font-semibold">{r.invoice_number}</span> },
    { header: "Customer", cell: (r: any) => cName(r.client_id) },
    { header: "Project", cell: (r: any) => pName(r.project_id) },
    { header: "Tax Type", cell: (r: any) => <span className="uppercase text-xs">{r.tax_type === "igst" ? "IGST" : "CGST+SGST"}</span> },
    { header: "Total", className: "text-right", cell: (r: any) => <span className="font-mono font-semibold">{currency(r.total_amount)}</span> },
    { header: "Status", cell: (r: any) => <StatusBadge status={r.status} /> },
    {
      header: "",
      cell: (r: any) => (
        <Button variant="ghost" size="sm" className="text-destructive" onClick={() => deleteInvoice.mutate(r.id)}>
          Delete
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales & GST"
        description="Tax Invoices, Sales Orders, Delivery Challans, Credit Notes, and GST Summary."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Total Invoiced" value={currency(totalInvoiced)} />
        <StatCard label="Output GST / IGST" value={currency(totalOutputTax)} />
        <StatCard label="Credit Notes" value={currency(totalCredits)} />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap h-auto gap-1">
          <TabsTrigger value="invoices"><Receipt className="mr-1.5 size-3.5" /> Tax Invoices ({activeInvoices.length})</TabsTrigger>
          <TabsTrigger value="orders"><FileText className="mr-1.5 size-3.5" /> Sales Orders ({activeOrders.length})</TabsTrigger>
          <TabsTrigger value="challans"><Truck className="mr-1.5 size-3.5" /> Delivery Challans ({activeChallans.length})</TabsTrigger>
          <TabsTrigger value="credits"><FileMinus className="mr-1.5 size-3.5" /> Credit Notes ({activeCredits.length})</TabsTrigger>
          <TabsTrigger value="gst"><Landmark className="mr-1.5 size-3.5" /> GST Summary</TabsTrigger>
        </TabsList>

        <TabsContent value="invoices" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <FormDialog
              title="New Tax Invoice"
              trigger={<Button size="sm"><Plus className="mr-1.5 size-4" /> New Tax Invoice</Button>}
              fields={invoiceFields}
              initial={{ invoice_date: today(), tax_type: "cgst_sgst", hsn_sac: "995414", status: "draft", tax_amount: 0, tds_amount: 0 }}
              submitting={saveInvoice.isPending}
              onSubmit={async (v) => {
                const sub = Number(v["subtotal"] || 0);
                const tax = Number(v["tax_amount"] || 0);
                const tds = Number(v["tds_amount"] || 0);
                await saveInvoice.mutateAsync({ values: { ...v, subtotal: sub, tax_amount: tax, tds_amount: tds, total_amount: sub + tax - tds } });
              }}
            />
          </div>
          <DataTable rows={activeInvoices} columns={invoiceCols} />
        </TabsContent>

        <TabsContent value="orders" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <FormDialog
              title="New Sales Order"
              trigger={<Button size="sm"><Plus className="mr-1.5 size-4" /> New Sales Order</Button>}
              fields={orderFields}
              initial={{ order_date: today(), status: "draft", tax_amount: 0 }}
              submitting={saveOrder.isPending}
              onSubmit={async (v) => {
                const sub = Number(v["subtotal"] || 0);
                const tax = Number(v["tax_amount"] || 0);
                await saveOrder.mutateAsync({ values: { ...v, subtotal: sub, tax_amount: tax, total_amount: sub + tax } });
              }}
            />
          </div>
          <DataTable
            rows={activeOrders}
            columns={[
              { header: "Date", cell: (r: any) => dateFmt(r.order_date) },
              { header: "Order #", cell: (r: any) => <span className="font-mono font-semibold">{r.order_number}</span> },
              { header: "Customer", cell: (r: any) => cName(r.client_id) },
              { header: "Total", className: "text-right", cell: (r: any) => <span className="font-mono">{currency(r.total_amount)}</span> },
              { header: "Status", cell: (r: any) => <StatusBadge status={r.status} /> },
            ]}
          />
        </TabsContent>

        <TabsContent value="challans" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <FormDialog
              title="New Delivery Challan"
              trigger={<Button size="sm"><Plus className="mr-1.5 size-4" /> New Delivery Challan</Button>}
              fields={challanFields}
              initial={{ challan_date: today(), status: "open" }}
              submitting={saveChallan.isPending}
              onSubmit={async (v) => {
                await saveChallan.mutateAsync({ values: v });
              }}
            />
          </div>
          <DataTable
            rows={activeChallans}
            columns={[
              { header: "Date", cell: (r: any) => dateFmt(r.challan_date) },
              { header: "Challan #", cell: (r: any) => <span className="font-mono font-semibold">{r.challan_number}</span> },
              { header: "Customer", cell: (r: any) => cName(r.client_id) },
              { header: "Project", cell: (r: any) => pName(r.project_id) },
              { header: "Status", cell: (r: any) => <StatusBadge status={r.status} /> },
            ]}
          />
        </TabsContent>

        <TabsContent value="credits" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <FormDialog
              title="New Credit Note"
              trigger={<Button size="sm"><Plus className="mr-1.5 size-4" /> New Credit Note</Button>}
              fields={creditFields}
              initial={{ credit_date: today(), tax_amount: 0 }}
              submitting={saveCredit.isPending}
              onSubmit={async (v) => {
                const amt = Number(v["amount"] || 0);
                const tax = Number(v["tax_amount"] || 0);
                await saveCredit.mutateAsync({ values: { ...v, amount: amt, tax_amount: tax, total_amount: amt + tax } });
              }}
            />
          </div>
          <DataTable
            rows={activeCredits}
            columns={[
              { header: "Date", cell: (r: any) => dateFmt(r.credit_date) },
              { header: "Credit Note #", cell: (r: any) => <span className="font-mono font-semibold">{r.credit_note_number}</span> },
              { header: "Customer", cell: (r: any) => cName(r.client_id) },
              { header: "Total", className: "text-right", cell: (r: any) => <span className="font-mono">{currency(r.total_amount)}</span> },
              { header: "Reason", cell: (r: any) => r.reason || "—" },
            ]}
          />
        </TabsContent>

        <TabsContent value="gst" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-bold">GST Summary (Output Tax Liability)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between border-b pb-2">
                <span>Total Taxable Sales (Invoices)</span>
                <span className="font-mono font-semibold">{currency(activeInvoices.reduce((s: number, r: any) => s + Number(r.subtotal || 0), 0))}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span>Output CGST + SGST</span>
                <span className="font-mono font-semibold">
                  {currency(activeInvoices.filter((r: any) => r.tax_type !== "igst").reduce((s: number, r: any) => s + Number(r.tax_amount || 0), 0))}
                </span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span>Output IGST</span>
                <span className="font-mono font-semibold">
                  {currency(activeInvoices.filter((r: any) => r.tax_type === "igst").reduce((s: number, r: any) => s + Number(r.tax_amount || 0), 0))}
                </span>
              </div>
              <div className="flex justify-between font-bold pt-1">
                <span>Total Output Tax</span>
                <span className="font-mono">{currency(totalOutputTax)}</span>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
