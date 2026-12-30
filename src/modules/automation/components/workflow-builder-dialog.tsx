"use client";

import { ArrowDown, ArrowUp, Plus, Trash2, Upload, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, type DragEvent } from "react";

import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { Workflow, WorkflowAttachment } from "../workflows";
import { AttachmentChip } from "./attachment-chip";
import { editLocalized, type Localized } from "@/lib/localized";

/** The same limits as the server (automation/actions.ts) */
const MAX_STEPS = 20;
const MAX_FILES = 20;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPT = "image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt";

/** `saved`: the step's stored title, so a translation is kept when the text is not changed */
type DraftStep = { id?: string; title: string; saved?: Localized; assigneeId: string };

/** What the builder opens with: a saved workflow to edit, or a template's name and steps for a new one. */
export type BuilderStart = { mode: "edit"; workflow: Workflow } | { mode: "new"; name?: Localized; steps?: { title: Localized; assigneeId: string }[] };
type Person = { id: string; name: Localized; title: Localized | null };

/** Build or edit an approval workflow: ordered steps, each owned by an employee. Stays open until it is saved. */
export function WorkflowBuilderDialog({
  people: members,
  meId,
  start,
  onClose,
  onSave,
}: {
  people: Person[];
  meId: string;
  start: BuilderStart;
  onClose: () => void;
  /** `files`: the picked files by attachment id (a real company uploads them before saving). Resolves to true once saved. */
  onSave: (workflow: Workflow, files: Map<string, File>) => Promise<boolean>;
}) {
  const t = useTranslations("automation.workflows.builder");
  const locale = useLocale() as "ar" | "en";
  const memberLabel = (m: Person) => (m.title?.[locale] ? `${m.name[locale]} — ${m.title[locale]}` : m.name[locale]);
  const [picked] = useState(() => new Map<string, File>());
  const saved = start.mode === "edit" ? start.workflow : null;
  const savedName = saved?.name ?? (start.mode === "new" ? start.name : undefined);
  const [name, setName] = useState(savedName?.[locale] ?? "");
  const [attachments, setAttachments] = useState<WorkflowAttachment[]>(saved?.attachments ?? []);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  // Local previews until saved; a real company uploads the files when the workflow is created
  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const accepted: WorkflowAttachment[] = [];
    const tooLarge: string[] = [];
    const empty: string[] = [];
    let tooMany = false;
    for (const file of Array.from(files)) {
      if (file.size === 0) {
        empty.push(file.name);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        tooLarge.push(file.name);
        continue;
      }
      if (attachments.length + accepted.length >= MAX_FILES) {
        tooMany = true;
        break;
      }
      const id = `att-${Date.now()}-${accepted.length}`;
      picked.set(id, file);
      accepted.push({ id, name: file.name, size: file.size, type: file.type, url: URL.createObjectURL(file) });
    }
    const problems = [tooLarge.length && t("tooLarge", { names: tooLarge.join("، ") }), empty.length && t("empty", { names: empty.join("، ") }), tooMany && t("tooMany")].filter(Boolean);
    setFileError(problems.length ? problems.join(" ") : null);
    setAttachments((prev) => [...prev, ...accepted]);
  };
  const removeAttachment = (id: string) =>
    setAttachments((prev) => {
      const removed = prev.find((a) => a.id === id);
      if (removed && picked.delete(id)) URL.revokeObjectURL(removed.url);
      return prev.filter((a) => a.id !== id);
    });
  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    addFiles(event.dataTransfer.files);
  };
  const [steps, setSteps] = useState<DraftStep[]>(() => {
    if (saved) return saved.steps.map((s) => ({ id: s.id, title: s.title[locale], saved: s.title, assigneeId: s.assigneeId }));
    if (start.mode === "new" && start.steps) return start.steps.map((s) => ({ title: s.title[locale], saved: s.title, assigneeId: s.assigneeId }));
    return [
      { title: "", assigneeId: meId },
      { title: "", assigneeId: (members.find((m) => m.id !== meId) ?? members[0]).id },
    ];
  });

  const update = (index: number, change: Partial<DraftStep>) =>
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, ...change } : s)));
  const move = (index: number, delta: -1 | 1) =>
    setSteps((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const complete = Boolean(name.trim()) && steps.every((s) => s.title.trim());
  const save = async () => {
    if (!complete || saving) return;
    const text = (value: string, before?: Localized) => (before ? editLocalized(before, locale, value) : { ar: value, en: value });
    const stamp = Date.now();
    setSaving(true);
    const ok = await onSave(
      {
        id: saved?.id ?? `wf-${stamp}`,
        name: text(name.trim(), savedName),
        steps: steps.map((s, i) => ({ id: s.id ?? `st-${stamp}-${i}`, title: text(s.title.trim(), s.saved), assigneeId: s.assigneeId })),
        attachments,
      },
      picked,
    );
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Dialog onClose={onClose} labelledBy="wf-builder-title" className="flex max-h-[90dvh] max-w-4xl flex-col">
      <header className="flex items-center justify-between gap-4 p-6 pb-4">
        <div>
          <h2 id="wf-builder-title" className="text-xl font-extrabold">{t(saved ? "editTitle" : "title")}</h2>
          <p className="mt-1 text-sm text-on-surface-variant">{t("intro")}</p>
        </div>
        <button type="button" onClick={onClose} aria-label={t("close")} className="grid size-9 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container-low">
          <X className="size-5" aria-hidden />
        </button>
      </header>

      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
      <div className="min-h-0 flex-1 overflow-y-auto px-6">
        <Field label={t("name")} htmlFor="wfName">
          <Input id="wfName" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder={t("namePlaceholder")} autoComplete="off" />
        </Field>

        <p className="mt-6 text-sm font-semibold">{t("steps")}</p>
        <ol className="mt-2 flex flex-col gap-2">
          {steps.map((s, index) => (
            <li key={index} className="flex items-center gap-2 rounded-md bg-surface-container-low p-2">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-tertiary font-mono text-sm font-bold text-on-tertiary">{index + 1}</span>
              <div className="min-w-0 flex-1">
                <Input
                  aria-label={t("stepTitle")}
                  required
                  maxLength={120}
                  value={s.title}
                  onChange={(event) => update(index, { title: event.target.value })}
                  placeholder={t("stepPlaceholder")}
                  className="h-11 bg-surface-container-lowest"
                />
              </div>
              <div className="w-80 shrink-0">
                <Select aria-label={t("assignee")} value={s.assigneeId} onChange={(event) => update(index, { assigneeId: event.target.value })} className="h-11 bg-surface-container-lowest">
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>{memberLabel(m)}</option>
                  ))}
                </Select>
              </div>
              <div className="flex shrink-0">
                <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label={t("moveUp")} className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-container disabled:opacity-30">
                  <ArrowUp className="size-4" aria-hidden />
                </button>
                <button type="button" onClick={() => move(index, 1)} disabled={index === steps.length - 1} aria-label={t("moveDown")} className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-container disabled:opacity-30">
                  <ArrowDown className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => setSteps((prev) => prev.filter((_, i) => i !== index))}
                  disabled={steps.length <= 2}
                  aria-label={t("remove")}
                  className="grid size-8 place-items-center rounded-full text-muted hover:bg-danger-container hover:text-danger disabled:opacity-30"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
            </li>
          ))}
        </ol>
        <button
          type="button"
          disabled={steps.length >= MAX_STEPS}
          onClick={() => setSteps((prev) => [...prev, { title: "", assigneeId: meId }])}
          className="disabled:opacity-40 mt-3 flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
        >
          <Plus className="size-4" aria-hidden />
          {t("addStep")}
        </button>
        {/* Attachments: documents or images */}
        <p className="mt-6 text-sm font-semibold">{t("attachments")}</p>
        <label
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            "mt-2 flex cursor-pointer flex-col items-center gap-2 rounded-md border-2 border-dashed p-5 text-center transition-colors",
            dragging ? "border-tertiary bg-tertiary-fixed" : "border-outline-variant/70 bg-surface-container-low hover:bg-surface-container",
          )}
        >
          <Upload className="size-6 text-tertiary" aria-hidden />
          <span className="text-sm font-semibold">{t("attachHint")}</span>
          <span className="text-xs text-muted">{t("attachTypes")}</span>
          <input
            type="file"
            multiple
            accept={ACCEPT}
            className="sr-only"
            onChange={(event) => {
              addFiles(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
        {fileError && <p className="mt-2 text-xs font-semibold text-danger">{fileError}</p>}
        {attachments.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-3">
            {attachments.map((attachment) => (
              <AttachmentChip key={attachment.id} attachment={attachment} onRemove={() => removeAttachment(attachment.id)} removeLabel={t("removeFile")} />
            ))}
          </div>
        )}

        <p className="mt-4 rounded-md bg-tertiary-fixed px-4 py-3 text-xs leading-6 text-tertiary">{t("rules")}</p>
      </div>

      <footer className="mt-4 flex justify-end gap-3 border-t border-outline-variant/40 p-6">
        <button type="button" onClick={onClose} className="h-11 rounded-sm bg-surface-container-low px-5 text-sm font-semibold hover:bg-surface-container">
          {t("cancel")}
        </button>
        <button type="submit" disabled={!complete || saving} className="h-11 rounded-sm bg-tertiary px-6 text-sm font-bold text-on-tertiary transition hover:brightness-110 disabled:opacity-50">
          {t(saving ? "saving" : saved ? "save" : "create")}
        </button>
      </footer>
      </form>
    </Dialog>
  );
}
