import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Eye, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import { DataTable, type Column } from "@/components/DataTable";
import { FormDialog, type Field } from "@/components/FormDialog";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { StatusBadge } from "@/components/StatusBadge";
import { Party360Dialog } from "@/components/Party360Dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/lib/auth";
import { useRows, useSaveRow, useDeleteRow, sum } from "@/lib/db";
import { currency, dateFmt } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/projects/")({
  head: () => ({
    meta: [
      { title: "Projects — Brickweld Pvt Ltd" },
      {
        name: "description",
        content: "All construction projects with contract value, status and site details.",
      },
      { property: "og:title", content: "Projects — Brickweld Pvt Ltd" },
      {
        property: "og:description",
        content: "Track every construction project from planning to handover.",
      },
    ],
  }),
  component: ProjectsPage,
});

type Project = {
  id: string;
  name: string;
  project_code: string;
  status: string;
  quotation_amount: number;
  start_date: string | null;
  expected_completion_date: string | null;
  site_address: string | null;
  client_id: string | null;
  house_number: string | null;
  agreement_details: string | null;
  details: string | null;
};

function ProjectsPage() {
  const navigate = useNavigate();
  const { isMD, permissions } = useAuth();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [clientFilter, setClientFilter] = useState<string>("all");

  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deletingProject, setDeletingProject] = useState<Project | null>(null);
  const [client360Id, setClient360Id] = useState<string | null>(null);

  const projects = useRows<Project>("projects_view", { order: { col: "created_at", asc: false } });
  const clients = useRows<{ id: string; name: string }>("clients", { select: "id,name" });
  const allQuotations = useRows<{ project_id: string; amount: number; status: string }>("project_quotations", {
    select: "project_id,amount,status,deleted_at",
    enabled: permissions.canViewProjectFinancials || isMD,
  });

  const save = useSaveRow("projects", "Project");
  const deleteProject = useDeleteRow("projects", "Project");

  const clientName = (id: string | null) => clients.data?.find((c) => c.id === id)?.name ?? "—";

  const getProjectContractValue = (p: Project) => {
    const extra = sum(
      (allQuotations.data ?? []).filter(
        (q) =>
          q.project_id === p.id &&
          q.status === "approved" &&
          !(q as any).is_void &&
          !(q as any).deleted_at
      ),
      (q) => Number(q.amount || 0),
    );
    return Number(p.quotation_amount || 0) + extra;
  };

  const filteredProjects = useMemo(() => {
    let list = projects.data ?? [];
    if (statusFilter !== "all") {
      list = list.filter((p) => p.status === statusFilter);
    }
    if (clientFilter === "unassigned") {
      list = list.filter((p) => !p.client_id);
    } else if (clientFilter !== "all") {
      list = list.filter((p) => p.client_id === clientFilter);
    }
    return list;
  }, [projects.data, statusFilter, clientFilter]);

  const projectFields: Field[] = [
    { name: "name", label: "Project name", required: true },
    { name: "project_code", label: "Project code", required: true },
    {
      name: "client_id",
      label: "Client",
      type: "select",
      options: [
        { value: "", label: "— No Client Assigned —" },
        ...(clients.data ?? []).map((c) => ({ value: c.id, label: c.name })),
      ],
    },
    {
      name: "status",
      label: "Status",
      type: "select",
      options: ["planning", "active", "on_hold", "completed", "cancelled"].map((s) => ({
        value: s,
        label: s.replace("_", " "),
      })),
    },
    ...(permissions.canViewProjectFinancials
      ? [{ name: "quotation_amount", label: "Contract value (₹)", type: "number" as const }]
      : []),
    { name: "start_date", label: "Start date", type: "date" },
    { name: "expected_completion_date", label: "Expected completion", type: "date" },
    { name: "house_number", label: "House / plot number" },
    { name: "site_address", label: "Site address", type: "textarea" },
    { name: "agreement_details", label: "Agreement details", type: "textarea" },
    { name: "details", label: "Scope / notes", type: "textarea" },
  ];

  const columns: Column<Project>[] = [
    {
      header: "Project",
      cell: (r) => (
        <Link
          to="/projects/$projectId"
          params={{ projectId: r.id }}
          className="font-medium hover:underline"
        >
          {r.name}
        </Link>
      ),
      value: (r) => r.name,
    },
    { header: "Code", cell: (r) => r.project_code, value: (r) => r.project_code },
    {
      header: "Client",
      cell: (r) =>
        r.client_id ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setClient360Id(r.client_id);
            }}
            className="text-left font-semibold text-primary hover:underline"
            title="Open Buyer 360° Ledger & Statement PDF"
          >
            {clientName(r.client_id)}
          </button>
        ) : (
          "—"
        ),
      value: (r) => clientName(r.client_id),
    },
    { header: "Status", cell: (r) => <StatusBadge status={r.status} />, value: (r) => r.status },
    ...(permissions.canViewProjectFinancials
      ? [
          {
            header: "Contract value",
            cell: (r: Project) => currency(getProjectContractValue(r)),
            value: (r: Project) => getProjectContractValue(r),
            className: "text-right font-mono font-medium",
          },
        ]
      : []),
    { header: "Start", cell: (r) => dateFmt(r.start_date), value: (r) => r.start_date },
    {
      header: "Target",
      cell: (r) => dateFmt(r.expected_completion_date),
      value: (r) => r.expected_completion_date,
    },
    {
      header: "Actions",
      className: "text-right w-28",
      cell: (r: Project) => (
        <div
          className="flex items-center justify-end gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <Button asChild variant="ghost" size="icon" className="size-7" title="View details">
            <Link
              to="/projects/$projectId"
              params={{ projectId: r.id }}
              onClick={(e) => e.stopPropagation()}
            >
              <Eye className="size-3.5" />
            </Link>
          </Button>
          {(isMD || permissions.canManageQuotations) && (
            <>
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                title="Edit project"
                onClick={(e) => {
                  e.stopPropagation();
                  setEditingProject(r);
                }}
              >
                <Pencil className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 text-destructive hover:text-destructive"
                title="Delete project"
                onClick={(e) => {
                  e.stopPropagation();
                  setDeletingProject(r);
                }}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Projects"
        description="Every site with client, contract value and delivery dates."
        actions={
          (isMD || permissions.canManageQuotations) ? (
            <FormDialog
              title="New project"
              description="Create a project record with client, contract value and site details."
              trigger={
                <Button>
                  <Plus className="mr-2 size-4" /> New project
                </Button>
              }
              submitting={save.isPending}
              fields={projectFields}
              initial={{ status: "planning" }}
              onSubmit={async (values) => {
                await save.mutateAsync({
                  values: {
                    ...values,
                    quotation_amount: Number(values["quotation_amount"] ?? 0),
                  },
                });
              }}
            />
          ) : null
        }
      />

      {/* Edit Project Dialog */}
      {editingProject && (
        <FormDialog
          open={!!editingProject}
          onOpenChange={(v) => !v && setEditingProject(null)}
          title="Edit project"
          description="Update project details, contract value, timeline or client."
          submitting={save.isPending}
          initial={{
            name: editingProject.name,
            project_code: editingProject.project_code,
            client_id: editingProject.client_id ?? "",
            status: editingProject.status,
            quotation_amount: editingProject.quotation_amount,
            start_date: editingProject.start_date ?? "",
            expected_completion_date: editingProject.expected_completion_date ?? "",
            house_number: editingProject.house_number ?? "",
            site_address: editingProject.site_address ?? "",
            agreement_details: editingProject.agreement_details ?? "",
            details: editingProject.details ?? "",
          }}
          fields={projectFields}
          onSubmit={async (values) => {
            await save.mutateAsync({
              id: editingProject.id,
              values: {
                ...values,
                client_id: values["client_id"] ? String(values["client_id"]).trim() : null,
                start_date: values["start_date"] ? String(values["start_date"]).trim() : null,
                expected_completion_date: values["expected_completion_date"] ? String(values["expected_completion_date"]).trim() : null,
                quotation_amount: Number(values["quotation_amount"] ?? 0),
              },
            });
            setEditingProject(null);
          }}
        />
      )}

      {/* Confirm Delete Project Dialog */}
      {deletingProject && (
        <ConfirmDeleteDialog
          open={!!deletingProject}
          onOpenChange={(v) => !v && setDeletingProject(null)}
          title="Delete project"
          tableName="projects"
          recordId={deletingProject.id}
          recordTitle={`Project: ${deletingProject.name}`}
          recordData={deletingProject}
          description={`Delete project "${deletingProject.name}"? This action will be logged and the MD will be notified.`}
          onConfirm={async () => {
            await deleteProject.mutateAsync(deletingProject.id);
            setDeletingProject(null);
          }}
        />
      )}

      {/* Filters Bar */}
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={statusFilter} onValueChange={setStatusFilter}>
          <TabsList className="no-print flex-wrap h-auto gap-1">
            {(() => {
              const baseList = clientFilter === "all"
                ? (projects.data ?? [])
                : (projects.data ?? []).filter((p) => p.client_id === clientFilter);
              return (
                <>
                  <TabsTrigger value="all">All ({baseList.length})</TabsTrigger>
                  <TabsTrigger value="active">
                    Active ({baseList.filter((p) => p.status === "active").length})
                  </TabsTrigger>
                  <TabsTrigger value="planning">
                    Planning ({baseList.filter((p) => p.status === "planning").length})
                  </TabsTrigger>
                  <TabsTrigger value="completed">
                    Completed ({baseList.filter((p) => p.status === "completed").length})
                  </TabsTrigger>
                </>
              );
            })()}
          </TabsList>
        </Tabs>

        <div className="flex items-center gap-2">
          <div>
            <Select value={clientFilter} onValueChange={setClientFilter}>
              <SelectTrigger className="w-44 h-9 text-xs">
                <SelectValue placeholder="All Clients" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Clients</SelectItem>
                <SelectItem value="unassigned">— No Client Assigned —</SelectItem>
                {(clients.data ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {(statusFilter !== "all" || clientFilter !== "all") && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setStatusFilter("all");
                setClientFilter("all");
              }}
              className="h-9 px-2 text-xs"
            >
              <RotateCcw className="mr-1 size-3.5" /> Reset
            </Button>
          )}
        </div>
      </div>

      <DataTable
        rows={filteredProjects}
        columns={columns}
        loading={projects.isLoading}
        onRowClick={(r) => navigate({ to: "/projects/$projectId", params: { projectId: r.id } })}
        exportName="brickweld-projects"
        exportTitle="Projects Report"
        exportDescription="Construction Project Control System — Projects Report"
        appliedFilters={{
          ...(statusFilter !== "all" ? { Status: statusFilter } : {}),
          ...(clientFilter !== "all" ? { Client: clientName(clientFilter) } : {}),
        }}
        empty={statusFilter === "all" ? "No projects yet." : `No ${statusFilter} projects.`}
      />

      {client360Id && (
        <Party360Dialog
          open={!!client360Id}
          onOpenChange={(v) => !v && setClient360Id(null)}
          partyType="client"
          partyId={client360Id}
          initialTab="statement"
        />
      )}
    </div>
  );
}
