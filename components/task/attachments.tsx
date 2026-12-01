"use client";

import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Paperclip, Upload, X, FileText, Download, Expand } from "lucide-react";
import {DRIVE_MIME} from "@/lib/comment-model";
import { apiSend, mutationSource } from "@/lib/api";
import type { TaskDetail } from "@/lib/queries";

import {Dialog, DialogContent, DialogTitle, DialogDescription} from "@/components/ui/dialog";

type Attachment = TaskDetail["attachments"][number];

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function Attachments({
  taskId,
  attachments,
  onChange,
}: {
  taskId: string;
  attachments: Attachment[];
  onChange: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadLock = useRef(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);

  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const [index, file] of files.entries()) {
        setProgress(`Subiendo ${index + 1}/${files.length}: ${file.name}`);
        const form = new FormData();
        form.append("file", file);
        const res = await fetch(`/api/tasks/${taskId}/attachments`, {
          method: "POST",
          headers: { "X-SAV3-Client": mutationSource() },
          body: form,
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({})) as {error?:string};
          throw new Error(`${file.name}: ${data.error ?? "No pudimos subir el archivo. Volvé a intentar."}`);
        }
        onChange();
      }
    },
    onSuccess: () => setError(null),
    onError: (e: Error) => setError(e.message),
    onSettled: () => {
      uploadLock.current = false;
      setProgress(null);
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiSend(`/api/attachments/${id}`, "DELETE"),
    onSuccess: onChange,
  });

  function handleFiles(files: File[]) {
    if (!files.length || uploadLock.current) return;
    uploadLock.current = true;
    setError(null);
    setProgress(`Subiendo 1/${files.length}: ${files[0].name}`);
    upload.mutate(files);
  }

  return (
    <section className="mt-6">
      <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-cu-text-secondary">
        <Paperclip className="h-4 w-4" /> Attachments
        {attachments.length > 0 && <span className="text-cu-text-tertiary">{attachments.length}</span>}
      </h3>

      {attachments.length > 0 && (
        <div className="mb-2 grid grid-cols-1 gap-2 lg:grid-cols-2">
          {attachments.map((a) => (
            <AttachmentCard key={a.id} attachment={a} onDelete={() => remove.mutate(a.id)} />
          ))}
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFiles(Array.from(e.dataTransfer.files));
        }}
        className={`rounded-lg border border-dashed text-[13px] transition-colors ${
          dragOver
            ? "border-cu-purple bg-cu-purple-light/40 text-cu-purple"
            : "border-cu-border text-cu-text-tertiary hover:border-cu-purple/60 hover:text-cu-text-secondary"
        }`}
      >
        <button
          type="button"
          disabled={upload.isPending}
          aria-label="Adjuntar archivos a la tarea"
          onClick={() => !uploadLock.current && inputRef.current?.click()}
          className="flex w-full flex-col items-center justify-center gap-1 rounded-lg py-4 focus-visible:outline-2 focus-visible:outline-cu-purple disabled:cursor-wait"
        >
          <Upload className="h-4 w-4" />
          <span role="status" aria-live="polite">{progress ?? "Drop files or click to upload"}</span>
        </button>
        <input
          ref={inputRef}
          type="file"
          aria-label="Seleccionar archivos para la tarea"
          disabled={upload.isPending}
          multiple
          className="hidden"
          onChange={(e) => {
            // FileList is live: capture files before resetting the picker.
            const files = Array.from(e.currentTarget.files ?? []);
            e.currentTarget.value = "";
            handleFiles(files);
          }}
        />
      </div>
      {error && <p role="alert" className="mt-1.5 text-[12px] text-cu-urgent">{error}</p>}
    </section>
  );
}

export function AttachmentCard({ attachment, onDelete }: { attachment: Attachment; onDelete?: () => void }) {
  const [preview,setPreview]=useState(false),[failed,setFailed]=useState(false);
  const drive=attachment.mime===DRIVE_MIME&&attachment.url.startsWith('https://');
  const internal=attachment.url.startsWith('/api/files/')||attachment.url.startsWith('/restored-files/');
  const url=internal?'/api/files/'+encodeURIComponent(attachment.id):attachment.url;
  const downloadUrl=internal?url+'?download=1':url;
  const isImage=!drive&&!failed&&(/^image\/(png|jpeg|gif|webp)$/i.test(attachment.mime)||/\.(png|jpe?g|gif|webp)$/i.test(attachment.name));
  return <>
    <div className="group relative flex items-center gap-2 rounded-lg border border-cu-border bg-cu-panel p-2">
      {isImage ? <button type="button" onClick={()=>setPreview(true)} aria-label={'Ampliar imagen: '+attachment.name} className="relative shrink-0 overflow-hidden rounded focus-visible:outline-2 focus-visible:outline-cu-purple">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={attachment.name} loading="lazy" onError={()=>setFailed(true)} className="h-16 w-20 object-cover"/>
        <Expand aria-hidden="true" className="absolute bottom-1 right-1 h-4 w-4 rounded bg-cu-panel text-cu-text"/>
      </button> : <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-cu-hover-strong"><FileText className="h-5 w-5 text-cu-text-tertiary"/></div>}
      <div className="min-w-0 flex-1">
        {isImage?<button type="button" onClick={()=>setPreview(true)} className="block w-full truncate text-left text-[12px] font-medium text-cu-text hover:text-cu-purple focus-visible:outline-2 focus-visible:outline-cu-purple" title={attachment.name}>{attachment.name}</button>:<a href={downloadUrl} download={drive?undefined:attachment.name} target={drive?"_blank":undefined} rel={drive?"noopener noreferrer":undefined} className="block truncate text-[12px] font-medium text-cu-text hover:text-cu-purple" title={attachment.name}>{attachment.name}</a>}
        <span className="text-[11px] text-cu-text-tertiary">{drive?"Google Drive · requiere acceso al documento":formatSize(attachment.size)}</span>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        {!drive&&<a href={downloadUrl} download={attachment.name} aria-label={'Descargar '+attachment.name} className="rounded p-2 text-cu-text-secondary hover:bg-cu-hover focus-visible:outline-2 focus-visible:outline-cu-purple" title="Descargar original"><Download className="h-4 w-4"/></a>}
        {onDelete&&<button type="button" onClick={onDelete} className="rounded p-2 text-cu-text-secondary hover:bg-cu-hover hover:text-cu-urgent focus-visible:outline-2 focus-visible:outline-cu-purple" aria-label={'Eliminar '+attachment.name} title="Eliminar"><X className="h-4 w-4"/></button>}
      </div>
    </div>
    <Dialog open={preview} onOpenChange={setPreview}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-cu-border bg-cu-panel text-cu-text sm:max-w-5xl">
        <DialogTitle className="break-words pr-8 text-sm">{attachment.name}</DialogTitle>
        <DialogDescription className="sr-only">Vista ampliada del archivo adjunto. Cerrá con Escape o descargá el original.</DialogDescription>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={attachment.name} className="mx-auto max-h-[65dvh] max-w-full object-contain"/>
        <a href={downloadUrl} download={attachment.name} className="inline-flex min-h-11 items-center justify-center gap-2 rounded border border-cu-border px-3 text-sm text-cu-text hover:bg-cu-hover"><Download className="h-4 w-4"/>Descargar original · {formatSize(attachment.size)}</a>
      </DialogContent>
    </Dialog>
  </>;
}
