import { useEffect, useState } from "react";
import { Plus, Send, LifeBuoy } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { Card, Badge, Spinner, EmptyState, Select, Input, Button, Modal, StatCard, Avatar } from "../components/ui/ui";
import { formatDateTime } from "../lib/format";
import type { Ticket, TicketComment, TicketCategory, TicketPriority, TicketStatus } from "../types";

interface EmployeeOption {
  id: string;
  first_name: string;
  last_name: string;
  role: string;
  photo_url: string | null;
}

const CATEGORY_LABEL: Record<TicketCategory, string> = {
  it: "IT",
  hr: "HR",
  payroll: "Payroll",
  facilities: "Facilities",
  other: "Other",
};

export default function Helpdesk() {
  const { profile: me } = useAuth();
  const { push } = useToast();
  const canManage = me?.role === "admin" || me?.role === "hr";

  const [rows, setRows] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formCategory, setFormCategory] = useState<TicketCategory>("it");
  const [formPriority, setFormPriority] = useState<TicketPriority>("medium");
  const [formSubject, setFormSubject] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formOnBehalfOf, setFormOnBehalfOf] = useState("");

  const [comments, setComments] = useState<TicketComment[]>([]);
  const [commentAuthors, setCommentAuthors] = useState<Map<string, { first_name: string; last_name: string; photo_url: string | null }>>(new Map());
  const [loadingComments, setLoadingComments] = useState(false);
  const [newComment, setNewComment] = useState("");
  const [posting, setPosting] = useState(false);

  const selected = rows.find((r) => r.id === selectedId) ?? null;
  const adminHrOptions = employees.filter((e) => e.role === "admin" || e.role === "hr");

  async function load() {
    setLoading(true);
    let query = supabase
      .from("tickets")
      .select("*, requester:profiles!tickets_requester_id_fkey(first_name, last_name, photo_url), assignee:profiles!tickets_assigned_to_fkey(first_name, last_name, photo_url)")
      .order("created_at", { ascending: false });
    if (statusFilter !== "all") query = query.eq("status", statusFilter);
    if (categoryFilter !== "all") query = query.eq("category", categoryFilter);
    if (priorityFilter !== "all") query = query.eq("priority", priorityFilter);
    const { data, error } = await query;
    if (error) push("error", error.message);
    setRows((data as unknown as Ticket[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    supabase.rpc("company_directory").then(({ data }) => setEmployees((data as EmployeeOption[]) ?? []));
  }, []);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, categoryFilter, priorityFilter]);

  const visible = rows.filter((r) => !search.trim() || r.subject.toLowerCase().includes(search.trim().toLowerCase()));
  const openCount = rows.filter((r) => r.status === "open").length;
  const inProgressCount = rows.filter((r) => r.status === "in_progress").length;
  const resolvedCount = rows.filter((r) => r.status === "resolved" || r.status === "closed").length;

  function openNew() {
    setFormCategory("it");
    setFormPriority("medium");
    setFormSubject("");
    setFormDescription("");
    setFormOnBehalfOf("");
    setOpen(true);
  }

  async function notifyAdminHr(title: string, message: string, excludeId?: string) {
    const targets = adminHrOptions.filter((e) => e.id !== excludeId);
    if (targets.length === 0) return;
    await supabase.from("notifications").insert(targets.map((t) => ({ user_id: t.id, title, message, type: "info" })));
  }

  async function submit() {
    if (!formSubject.trim()) return push("error", "Subject is required.");
    setSaving(true);
    const requesterId = canManage && formOnBehalfOf ? formOnBehalfOf : me!.id;
    const { error } = await supabase.from("tickets").insert({
      company_id: me!.company_id,
      requester_id: requesterId,
      category: formCategory,
      priority: formPriority,
      subject: formSubject.trim(),
      description: formDescription.trim() || null,
    });
    setSaving(false);
    if (error) return push("error", error.message);
    await supabase.from("audit_logs").insert({
      company_id: me!.company_id, actor_id: me!.id, actor_name: `${me!.first_name} ${me!.last_name}`,
      action: "Ticket Submitted", module: "Helpdesk", target: formSubject.trim(),
      details: { category: formCategory, priority: formPriority, requester_id: requesterId },
    });
    if (requesterId !== me!.id) {
      await supabase.from("notifications").insert({
        user_id: requesterId, title: "Ticket Submitted On Your Behalf",
        message: `"${formSubject.trim()}" was submitted for you by ${me!.first_name} ${me!.last_name}.`, type: "info",
      });
    }
    await notifyAdminHr("New Helpdesk Ticket", `${formSubject.trim()} (${CATEGORY_LABEL[formCategory]})`, me!.id);
    push("success", "Ticket submitted.");
    setOpen(false);
    load();
  }

  async function selectTicket(t: Ticket) {
    setSelectedId(t.id);
    setLoadingComments(true);
    const { data, error } = await supabase
      .from("ticket_comments")
      .select("*, author:profiles!ticket_comments_author_id_fkey(first_name, last_name, photo_url)")
      .eq("ticket_id", t.id)
      .order("created_at", { ascending: true });
    setLoadingComments(false);
    if (error) return push("error", error.message);
    const list = (data as any[]) ?? [];
    setComments(list);
    const map = new Map<string, { first_name: string; last_name: string; photo_url: string | null }>();
    list.forEach((c) => { if (c.author) map.set(c.author_id, c.author); });
    setCommentAuthors(map);
  }

  async function updateStatus(status: TicketStatus) {
    if (!selected) return;
    const { error } = await supabase
      .from("tickets")
      .update({ status, resolved_at: status === "resolved" || status === "closed" ? new Date().toISOString() : null, updated_at: new Date().toISOString() })
      .eq("id", selected.id);
    if (error) return push("error", error.message);
    await supabase.from("audit_logs").insert({
      company_id: me!.company_id, actor_id: me!.id, actor_name: `${me!.first_name} ${me!.last_name}`,
      action: "Ticket Status Updated", module: "Helpdesk", target: selected.subject, details: { status },
    });
    if (selected.requester_id !== me!.id) {
      await supabase.from("notifications").insert({
        user_id: selected.requester_id, title: "Ticket Updated",
        message: `Your ticket "${selected.subject}" is now ${status.replace("_", " ")}.`, type: "info",
      });
    }
    load();
  }

  async function updateAssignee(assignedTo: string) {
    if (!selected) return;
    const { error } = await supabase
      .from("tickets")
      .update({ assigned_to: assignedTo || null, updated_at: new Date().toISOString() })
      .eq("id", selected.id);
    if (error) return push("error", error.message);
    if (assignedTo && assignedTo !== me!.id) {
      const assignee = employees.find((e) => e.id === assignedTo);
      await supabase.from("notifications").insert({
        user_id: assignedTo, title: "Ticket Assigned To You", message: `"${selected.subject}" was assigned to you.`, type: "info",
      });
      void assignee;
    }
    load();
  }

  async function addComment() {
    if (!selected || !newComment.trim()) return;
    setPosting(true);
    const { error } = await supabase.from("ticket_comments").insert({
      ticket_id: selected.id, company_id: me!.company_id, author_id: me!.id, message: newComment.trim(),
    });
    setPosting(false);
    if (error) return push("error", error.message);
    setNewComment("");
    if (selected.requester_id === me!.id) {
      if (selected.assigned_to) await supabase.from("notifications").insert({ user_id: selected.assigned_to, title: "New Reply on Ticket", message: `${me!.first_name} replied on "${selected.subject}".`, type: "info" });
      else await notifyAdminHr("New Reply on Ticket", `${me!.first_name} ${me!.last_name} replied on "${selected.subject}".`, me!.id);
    } else if (selected.requester_id !== me!.id) {
      await supabase.from("notifications").insert({ user_id: selected.requester_id, title: "New Reply on Your Ticket", message: `${me!.first_name} replied on "${selected.subject}".`, type: "info" });
    }
    selectTicket(selected);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Helpdesk</h1>
          <p className="text-sm text-slate-500">Submit at i-track ang IT, HR, Payroll, at Facilities concerns</p>
        </div>
        <Button onClick={openNew}><Plus className="h-4 w-4" /> New Ticket</Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Open" value={openCount} accent="bg-sky-500" />
        <StatCard label="In Progress" value={inProgressCount} accent="bg-amber-500" />
        <StatCard label="Resolved / Closed" value={resolvedCount} accent="bg-emerald-500" />
        <StatCard label="Total Tickets" value={rows.length} accent="bg-slate-500" />
      </div>

      <div className="flex flex-wrap gap-3">
        <Input label="Search" placeholder="Search subject…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-56" />
        <Select label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
          <option value="all">All</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </Select>
        <Select label="Category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-40">
          <option value="all">All Categories</option>
          {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select label="Priority" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="w-40">
          <option value="all">All</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </Select>
      </div>

      <div className="flex flex-wrap gap-4 lg:flex-nowrap">
        <Card className="flex-1 overflow-hidden lg:min-w-[420px]">
          {loading ? <Spinner /> : visible.length === 0 ? (
            <EmptyState title="No tickets found" description={canManage ? "No tickets match this filter." : "You haven't submitted any tickets yet."} />
          ) : (
            <div className="divide-y divide-slate-100">
              {visible.map((t) => (
                <button
                  key={t.id}
                  onClick={() => selectTicket(t)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50 ${selectedId === t.id ? "bg-brand-50" : ""}`}
                >
                  <Avatar url={t.requester?.photo_url} firstName={t.requester?.first_name} lastName={t.requester?.last_name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-700">{t.subject}</p>
                    <p className="truncate text-xs text-slate-500">
                      {t.requester?.first_name} {t.requester?.last_name} · {CATEGORY_LABEL[t.category]} · {formatDateTime(t.created_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge status={t.priority} />
                    <Badge status={t.status} />
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card className="flex-1 lg:min-w-[360px]">
          {!selected ? (
            <EmptyState title="Select a ticket" description="Click a ticket on the left to view details and comments." />
          ) : (
            <div className="flex flex-col gap-4 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="text-base font-bold text-slate-800">{selected.subject}</h2>
                <div className="flex gap-1.5">
                  <Badge status={selected.category} />
                  <Badge status={selected.priority} />
                  <Badge status={selected.status} />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 border-y border-slate-100 py-3 text-xs text-slate-500">
                <span>Requested by <strong className="text-slate-700">{selected.requester?.first_name} {selected.requester?.last_name}</strong></span>
                <span>Opened {formatDateTime(selected.created_at)}</span>
              </div>

              {selected.description && <p className="text-sm leading-relaxed text-slate-600">{selected.description}</p>}

              {canManage && (
                <div className="flex flex-wrap gap-3">
                  <Select label="Assign To" value={selected.assigned_to ?? ""} onChange={(e) => updateAssignee(e.target.value)} className="w-52">
                    <option value="">Unassigned</option>
                    {adminHrOptions.map((e) => <option key={e.id} value={e.id}>{e.first_name} {e.last_name}</option>)}
                  </Select>
                  <Select label="Status" value={selected.status} onChange={(e) => updateStatus(e.target.value as TicketStatus)} className="w-44">
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </Select>
                </div>
              )}
              {!canManage && selected.assignee && (
                <p className="text-xs text-slate-500">Assigned to <strong className="text-slate-700">{selected.assignee.first_name} {selected.assignee.last_name}</strong></p>
              )}

              <div className="space-y-3 border-t border-slate-100 pt-3">
                <p className="text-xs font-semibold text-slate-400">Comments ({comments.length})</p>
                {loadingComments ? <Spinner /> : (
                  <div className="flex max-h-60 flex-col gap-3 overflow-y-auto">
                    {comments.map((c) => {
                      const author = commentAuthors.get(c.author_id);
                      return (
                        <div key={c.id} className="flex gap-2.5">
                          <Avatar url={author?.photo_url} firstName={author?.first_name} lastName={author?.last_name} size="sm" />
                          <div className="flex-1 rounded-lg bg-slate-50 px-3 py-2">
                            <div className="flex items-center justify-between gap-2">
                              <strong className="text-xs text-slate-700">{author?.first_name} {author?.last_name}</strong>
                              <span className="text-xs text-slate-400">{formatDateTime(c.created_at)}</span>
                            </div>
                            <p className="mt-0.5 text-sm text-slate-600">{c.message}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="flex gap-2">
                  <textarea
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); addComment(); } }}
                    placeholder="Write a reply…"
                    rows={1}
                    className="flex-1 resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
                  />
                  <Button onClick={addComment} loading={posting}><Send className="h-4 w-4" /></Button>
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="New Ticket">
        <div className="space-y-3">
          {canManage && (
            <Select label="On Behalf Of (optional)" value={formOnBehalfOf} onChange={(e) => setFormOnBehalfOf(e.target.value)}>
              <option value="">Myself ({me?.first_name} {me?.last_name})</option>
              {employees.filter((e) => e.id !== me?.id).map((e) => <option key={e.id} value={e.id}>{e.first_name} {e.last_name}</option>)}
            </Select>
          )}
          <Select label="Category" value={formCategory} onChange={(e) => setFormCategory(e.target.value as TicketCategory)}>
            {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <Select label="Priority" value={formPriority} onChange={(e) => setFormPriority(e.target.value as TicketPriority)}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </Select>
          <Input label="Subject" value={formSubject} onChange={(e) => setFormSubject(e.target.value)} placeholder="Short summary of the issue" />
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Description</span>
            <textarea
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              rows={4}
              placeholder="Details, kung meron…"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={submit} loading={saving}><LifeBuoy className="h-4 w-4" /> Submit Ticket</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
