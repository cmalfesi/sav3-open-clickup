"use client";

import { useId, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Check, Copy, ExternalLink, Pencil, Plus } from "lucide-react";
import { websiteHref } from "@/lib/website-url";

const actionClass = "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-cu-text-secondary hover:bg-cu-hover hover:text-cu-text focus-visible:outline-2 focus-visible:outline-cu-purple disabled:opacity-50";

export function WebsiteFieldControl({
  name,
  value,
  onChange,
  readOnly = false,
}: {
  name: string;
  value: unknown;
  onChange?: (value: unknown) => void | Promise<unknown>;
  readOnly?: boolean;
}) {
  const errorId = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const saving = useRef(false);
  const display = typeof value === "string" ? value.trim() : "";
  const href = websiteHref(value);
  const editable = !!onChange && !readOnly;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving.current || !editable) return;
    const next = draft.trim() ? websiteHref(draft) : null;
    if (draft.trim() && !next) {
      setError("Ingresá un sitio válido, por ejemplo https://ejemplo.com.");
      return;
    }
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      if (next !== (href ?? (display || null))) await onChange!(next);
      setOpen(false);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No pudimos guardar el enlace.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <span className="flex w-full min-w-0 items-center gap-1" onClick={event => event.stopPropagation()}>
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" title={href} aria-label={`Abrir ${name} en otra pestaña: ${href}`} className="inline-flex min-w-0 flex-1 items-center gap-1 rounded text-[13px] text-cu-purple underline decoration-cu-purple/40 underline-offset-2 hover:decoration-cu-purple focus-visible:outline-2 focus-visible:outline-cu-purple">
          <span className="truncate">{display}</span><ExternalLink aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        </a>
      ) : display ? (
        <span title="Enlace inválido; editá el campo para corregirlo" className="min-w-0 flex-1 truncate text-[13px] text-cu-text">{display}</span>
      ) : !editable ? <span className="text-cu-text-tertiary">—</span> : null}
      {href && <button type="button" aria-label={`Copiar enlace de ${name}`} title={copied ? "Enlace copiado" : "Copiar enlace"} className={actionClass} onClick={async () => {
        try { await navigator.clipboard.writeText(href); setCopied(true); }
        catch { setCopied(false); setError("No pudimos copiar el enlace. Podés copiarlo desde el editor o el menú del navegador."); }
      }}>{copied ? <Check aria-hidden="true" size={14} /> : <Copy aria-hidden="true" size={14} />}<span className="sr-only" role="status">{copied ? "Enlace copiado" : ""}</span></button>}
      {editable && <Popover.Root open={open} onOpenChange={next => {
        if (saving.current) return;
        setOpen(next);
        if (next) { setDraft(display); setError(""); setCopied(false); }
      }}>
        <Popover.Trigger asChild>
          <button type="button" aria-label={`${display ? "Editar" : "Agregar"} enlace de ${name}`} title={display ? "Editar enlace" : "Agregar enlace"} className={display ? actionClass : "inline-flex min-h-7 items-center gap-1 rounded px-1 text-left text-[13px] text-cu-text-secondary hover:bg-cu-hover focus-visible:outline-2 focus-visible:outline-cu-purple"}>
            {display ? <Pencil aria-hidden="true" size={14} /> : <><Plus aria-hidden="true" size={14} />Agregar enlace</>}
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content role="dialog" aria-label={`Editar enlace de ${name}`} sideOffset={6} align="end" onClick={event => event.stopPropagation()} onEscapeKeyDown={event => { event.stopPropagation(); if (saving.current) event.preventDefault(); }} className="z-[95] w-[320px] max-w-[calc(100vw-2rem)] rounded-lg border border-cu-border bg-cu-panel p-3 text-cu-text shadow-lg">
            <form onSubmit={save} className="space-y-3">
              <label className="block text-sm">{name}<input autoFocus type="text" inputMode="url" autoComplete="url" aria-describedby={error ? errorId : undefined} disabled={busy} value={draft} onChange={event => { setDraft(event.target.value); setError(""); }} placeholder="https://ejemplo.com" className="mt-1 w-full rounded border border-cu-border bg-cu-panel px-2 py-1.5 text-sm outline-none focus:border-cu-purple" /></label>
              <p className="text-xs text-cu-text-secondary">El enlace se abre en otra pestaña. Si pegás un dominio sin protocolo, usamos https://.</p>
              {error && <p id={errorId} role="alert" className="text-sm text-cu-urgent">{error}</p>}
              <div className="flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => setOpen(false)} className="rounded border border-cu-border px-2 py-1 text-sm focus-visible:outline-2 focus-visible:outline-cu-purple">Cancelar</button><button type="submit" disabled={busy} className="rounded bg-cu-purple px-2 py-1 text-sm text-white focus-visible:outline-2 focus-visible:outline-cu-purple disabled:opacity-50">{busy ? "Guardando…" : "Guardar"}</button></div>
            </form>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>}
      {error && !open && <span role="alert" className="text-xs text-cu-urgent">{error}</span>}
    </span>
  );
}
