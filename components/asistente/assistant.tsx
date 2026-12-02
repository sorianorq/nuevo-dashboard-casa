"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { ArrowUp, Check, Download, FileSpreadsheet, FileText, History, ImageIcon, Loader2, Paperclip, Plus, Sparkles, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { formatAmount, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { applyBudgetProposal } from "@/lib/assistant/actions";
import { compressPhoto } from "@/lib/image";
import type { Attachment, BudgetProposal, ChatEvent, ChatItem, GeneratedFile } from "@/lib/assistant/types";
import { Markdown } from "./markdown";

/**
 * Asistente (IA) en un panel lateral, disponible en todas las pantallas.
 * Botón flotante en ordenador; icono en la cabecera del móvil.
 */

const Ctx = createContext<{ open: () => void } | null>(null);

export function useAssistant() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAssistant fuera de AssistantProvider");
  return c;
}

const SUGGESTIONS = [
  "¿Cuánto llevamos gastado este mes en Casa y cómo va frente al presupuesto?",
  "¿En qué conceptos me he pasado más del presupuesto este año?",
  "¿Cuánto gastamos de media al mes en Supermercado?",
  "Recalcula el presupuesto de Casa con lo gastado en los últimos 6 meses",
];

type Conversation = { id: string; title: string; updatedAt: string };

/** Archivo elegido para la siguiente pregunta (se sube al elegirlo). */
type PendingFile = { key: number; name: string; kind: Attachment["kind"] | null; id: string | null; uploading: boolean };

const MAX_FILES = 5;
const ACCEPT =
  "image/*,application/pdf,.pdf,.xlsx,.xlsm,.xls,.ods,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,.csv,.tsv,.txt,.json,.md,text/plain,text/csv";
let fileKey = 0;

function FileChip({ name, kind, uploading, onRemove }: { name: string; kind: Attachment["kind"] | null; uploading?: boolean; onRemove?: () => void }) {
  const Icon = uploading ? Loader2 : kind === "image" ? ImageIcon : kind === "sheet" ? FileSpreadsheet : FileText;
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg border bg-surface py-1 pr-1 pl-2 text-xs text-foreground">
      <Icon className={cn("size-3.5 shrink-0 text-muted-foreground", uploading && "animate-spin")} aria-hidden />
      <span className="min-w-0 truncate">{name}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Quitar ${name}`}
          className="-my-1 grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      )}
      {!onRemove && <span className="w-1" />}
    </span>
  );
}

export function AssistantProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const value = useCallback(() => setOpen(true), []);
  const chat = useChat();
  return (
    <Ctx.Provider value={{ open: value }}>
      {children}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          showCloseButton={false}
          initialFocus={chat.input}
          className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[30rem]"
        >
          <AssistantPanel chat={chat} onClose={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </Ctx.Provider>
  );
}

/** Botón flotante (solo ordenador). */
export function AssistantFab() {
  const { open } = useAssistant();
  return (
    <button
      type="button"
      onClick={open}
      className="fixed right-6 bottom-6 z-30 hidden h-12 items-center gap-2 rounded-full bg-brand pr-5 pl-4 text-sm font-semibold text-primary-foreground shadow-lg transition-transform hover:scale-[1.03] active:scale-95 lg:flex"
    >
      <Sparkles className="size-5" aria-hidden />
      Asistente
    </button>
  );
}

/** Icono de la cabecera del móvil. */
export function AssistantHeaderButton() {
  const { open } = useAssistant();
  return (
    <button
      type="button"
      onClick={open}
      aria-label="Asistente"
      className="grid size-11 place-items-center rounded-xl text-brand hover:bg-accent"
    >
      <Sparkles className="size-5" aria-hidden />
    </button>
  );
}

type Chat = ReturnType<typeof useChat>;

/** Estado del chat: vive en el proveedor para no perderse al cerrar el panel. */
function useChat() {
  const pathname = usePathname();
  const [items, setItems] = useState<ChatItem[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);
  // Historial en bruto solo si no se puede guardar (falta el script 20).
  const [history, setHistory] = useState<unknown[] | null>(null);
  const [view, setView] = useState<"chat" | "list">("chat");
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [storeReady, setStoreReady] = useState(true);
  const input = useRef<HTMLTextAreaElement>(null);
  const [pending, setPending] = useState<PendingFile[]>([]);

  const addFiles = (list: FileList | File[]) => {
    const files = [...list];
    const room = MAX_FILES - pending.length;
    if (files.length > room) toast.error(`Como mucho ${MAX_FILES} archivos por mensaje.`);
    for (const file of files.slice(0, Math.max(0, room))) {
      const key = ++fileKey;
      setPending((p) => [...p, { key, name: file.name, kind: null, id: null, uploading: true }]);
      void (async () => {
        try {
          // Las fotos se reducen antes de subirlas (las del móvil pesan varios MB).
          const isPhoto = /^image\/(jpeg|png|webp|heic|heif)$/.test(file.type);
          const blob = isPhoto ? await compressPhoto(file, 2000) : file;
          const name = isPhoto ? file.name.replace(/\.\w+$/, "") + ".jpg" : file.name;
          const form = new FormData();
          form.append("file", blob, name);
          const res = await fetch("/api/asistente/archivo", { method: "POST", body: form }).then((r) => r.json()).catch(() => null);
          if (!res?.ok) throw new Error(res?.error ?? `No se pudo subir «${file.name}».`);
          const a = res.attachment as Attachment;
          setPending((p) => p.map((f) => (f.key === key ? { ...f, name: a.name, kind: a.kind, id: a.id, uploading: false } : f)));
        } catch (e) {
          toast.error(e instanceof Error ? e.message : `No se pudo subir «${file.name}».`);
          setPending((p) => p.filter((f) => f.key !== key));
        }
      })();
    }
  };

  const removePending = (key: number) => {
    const f = pending.find((x) => x.key === key);
    setPending((p) => p.filter((x) => x.key !== key));
    if (f?.id) void fetch(`/api/asistente/archivo?id=${f.id}`, { method: "DELETE" }).catch(() => {});
  };

  const loadList = useCallback(async () => {
    const res = await fetch("/api/asistente").then((r) => r.json()).catch(() => null);
    if (!res?.ok) return void toast.error(res?.error ?? "No se pudieron leer las conversaciones.");
    setStoreReady(res.storeReady);
    setConversations(res.conversations);
  }, []);

  const reset = () => {
    if (busy) return;
    setItems([]);
    setConversationId(null);
    setHistory(null);
    setView("chat");
    setTimeout(() => input.current?.focus(), 0);
  };

  const openConversation = async (id: string) => {
    if (busy) return;
    const res = await fetch(`/api/asistente?id=${id}`).then((r) => r.json()).catch(() => null);
    if (!res?.ok) return void toast.error(res?.error ?? "No se pudo abrir.");
    setItems(res.items);
    setConversationId(res.id);
    setHistory(null);
    setView("chat");
  };

  const remove = async (id: string) => {
    const res = await fetch(`/api/asistente?id=${id}`, { method: "DELETE" }).then((r) => r.json()).catch(() => null);
    if (!res?.ok) return void toast.error(res?.error ?? "No se pudo borrar.");
    setConversations((cs) => cs?.filter((c) => c.id !== id) ?? null);
    if (id === conversationId) reset();
  };

  const uploading = pending.some((f) => f.uploading);

  const send = async (question: string) => {
    const q = question.trim();
    const files = pending.filter((f) => f.id && f.kind);
    if ((!q && files.length === 0) || busy || uploading) return;
    setText("");
    setPending([]);
    setBusy(true);
    setStatus(files.length ? "Leyendo los archivos…" : "Pensando…");
    setItems((it) => [
      ...it,
      { kind: "user", text: q, ...(files.length ? { files: files.map((f) => ({ name: f.name, kind: f.kind! })) } : {}) },
    ]);

    // Texto de la respuesta en curso: va a la última burbuja del asistente.
    const appendText = (v: string) =>
      setItems((it) => {
        const last = it[it.length - 1];
        if (last?.kind === "assistant") return [...it.slice(0, -1), { ...last, text: last.text + v }];
        const trimmed = v.replace(/^\s+/, "");
        return trimmed ? [...it, { kind: "assistant", text: trimmed }] : it;
      });

    try {
      const balance = new URLSearchParams(window.location.search).get("balance");
      const res = await fetch("/api/asistente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId,
          history,
          text: q,
          attachments: files.map((f) => f.id),
          page: { path: pathname, balance },
        }),
      });
      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => null);
        // La pregunta no llegó: se devuelven el texto y los archivos al cuadro.
        setItems((it) => it.slice(0, -1));
        setText(q);
        setPending(files);
        throw new Error(err?.error ?? "No se pudo preguntar.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const e = JSON.parse(line) as ChatEvent;
          if (e.t === "text") {
            setStatus(null);
            appendText(e.v);
          } else if (e.t === "status") setStatus(e.v);
          else if (e.t === "proposal") setItems((it) => [...it, { kind: "proposal", proposal: e.proposal }]);
          else if (e.t === "file") setItems((it) => [...it, { kind: "file", file: e.file }]);
          else if (e.t === "error") toast.error(e.message);
          else if (e.t === "done") {
            setConversationId(e.conversationId);
            setHistory(e.history);
            if (e.saved) void loadList();
          }
        }
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo preguntar.");
    } finally {
      setBusy(false);
      setStatus(null);
    }
  };

  return {
    items,
    status,
    busy,
    text,
    setText,
    conversationId,
    view,
    setView,
    conversations,
    storeReady,
    input,
    pending,
    uploading,
    addFiles,
    removePending,
    loadList,
    reset,
    openConversation,
    remove,
    send,
  };
}

function AssistantPanel({ chat, onClose }: { chat: Chat; onClose: () => void }) {
  const { items, status, busy, text, setText, conversationId, view, setView, conversations, storeReady, input } = chat;
  const { loadList, reset, openConversation, remove, send, pending, uploading, addFiles, removePending } = chat;
  const picker = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const canSend = !busy && !uploading && (text.trim().length > 0 || pending.some((f) => f.id));
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [items, status]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  return (
    <div
      className={cn("relative flex h-full min-h-0 flex-col pt-[env(safe-area-inset-top)]", dragging && "ring-2 ring-brand ring-inset")}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragging(false);
        addFiles(e.dataTransfer.files);
      }}
    >
      <header className="flex items-center gap-1 border-b px-3 py-2">
        <Sparkles className="ml-1 size-5 text-brand" aria-hidden />
        <div className="ml-1.5 min-w-0 flex-1">
          <SheetTitle className="text-[15px] font-bold">Asistente</SheetTitle>
          <SheetDescription className="truncate text-xs">Pregunta por tus gastos o pide un presupuesto</SheetDescription>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label={view === "list" ? "Volver a la conversación" : "Conversaciones"}
          aria-pressed={view === "list"}
          onClick={() => {
            if (view === "chat") void loadList();
            setView(view === "list" ? "chat" : "list");
          }}
        >
          <History aria-hidden />
        </Button>
        <Button variant="ghost" size="icon" className="size-11" aria-label="Nueva conversación" onClick={reset} disabled={busy}>
          <Plus aria-hidden />
        </Button>
        <Button variant="ghost" size="icon" className="size-11" aria-label="Cerrar" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </header>

      {view === "list" ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {!storeReady && (
            <p className="mb-3 rounded-xl bg-muted p-3 text-xs text-muted-foreground">
              Las conversaciones aún no se guardan: falta ejecutar el script 20 en Supabase.
            </p>
          )}
          {conversations === null ? (
            <p className="p-3 text-sm text-muted-foreground">Cargando…</p>
          ) : conversations.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">Todavía no hay conversaciones guardadas.</p>
          ) : (
            <ul className="divide-y rounded-xl border">
              {conversations.map((c) => (
                <li key={c.id} className={cn("flex items-center", c.id === conversationId && "bg-accent/60")}>
                  <button
                    type="button"
                    className="min-h-14 min-w-0 flex-1 px-3 py-2 text-left hover:bg-accent/60"
                    onClick={() => void openConversation(c.id)}
                  >
                    <span className="block truncate text-sm font-semibold">{c.title}</span>
                    <span className="block text-xs text-muted-foreground">{formatDate(c.updatedAt.slice(0, 10))}</span>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="mr-1 size-11 text-muted-foreground"
                    aria-label={`Borrar «${c.title}»`}
                    onClick={() => void remove(c.id)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-3 py-4" aria-live="polite">
          {items.length === 0 ? (
            <div className="space-y-3 px-1">
              <p className="text-sm text-muted-foreground">
                Consulta los datos que ves en la app (con tus permisos). Si le pides un presupuesto, te lo propone y solo se
                guarda si pulsas «Aplicar». Con el clip puedes adjuntar fotos, PDF (facturas, extractos…), Excel, CSV o texto.
              </p>
              <ul className="space-y-2">
                {SUGGESTIONS.map((s) => (
                  <li key={s}>
                    <button
                      type="button"
                      onClick={() => void send(s)}
                      className="w-full rounded-xl border bg-surface px-3 py-2.5 text-left text-sm hover:bg-accent/60"
                    >
                      {s}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <ul className="space-y-3">
              {items.map((it, i) => (
                <li key={i}>
                  {it.kind === "user" ? (
                    <div className="ml-auto flex w-fit max-w-[85%] flex-col items-end gap-1.5">
                      {it.files && (
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {it.files.map((f, j) => (
                            <FileChip key={j} name={f.name} kind={f.kind} />
                          ))}
                        </div>
                      )}
                      {it.text && (
                        <div className="rounded-2xl rounded-br-md bg-brand px-3 py-2 text-sm whitespace-pre-wrap text-primary-foreground">
                          {it.text}
                        </div>
                      )}
                    </div>
                  ) : it.kind === "assistant" ? (
                    <div className="text-sm leading-relaxed">
                      <Markdown text={it.text} />
                    </div>
                  ) : it.kind === "file" ? (
                    <FileCard file={it.file} conversationId={conversationId} />
                  ) : (
                    <ProposalCard proposal={it.proposal} />
                  )}
                </li>
              ))}
            </ul>
          )}
          {status && (
            <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              {status}
            </p>
          )}
        </div>
      )}

      <form
        className="border-t p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
      >
        {pending.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5" aria-live="polite">
            {pending.map((f) => (
              <FileChip key={f.key} name={f.name} kind={f.kind} uploading={f.uploading} onRemove={() => removePending(f.key)} />
            ))}
          </div>
        )}
        <div className="flex items-end gap-1 rounded-2xl border bg-surface p-1.5 focus-within:ring-2 focus-within:ring-ring">
          <input
            ref={picker}
            type="file"
            multiple
            accept={ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              if (e.target.files?.length) addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-10 shrink-0 rounded-xl text-muted-foreground"
            aria-label="Adjuntar archivo"
            disabled={busy || pending.length >= MAX_FILES}
            onClick={() => picker.current?.click()}
          >
            <Paperclip aria-hidden />
          </Button>
          <label htmlFor="asistente-pregunta" className="sr-only">
            Pregunta
          </label>
          <textarea
            id="asistente-pregunta"
            ref={input}
            rows={1}
            value={text}
            maxLength={4000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send(text);
              }
            }}
            placeholder="Escribe tu pregunta…"
            className="max-h-40 min-h-10 min-w-0 flex-1 resize-none bg-transparent px-1 py-2 text-base outline-none field-sizing-content sm:text-sm"
          />
          <Button type="submit" size="icon" className="size-10 shrink-0 rounded-xl" disabled={!canSend} aria-label="Enviar">
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : <ArrowUp aria-hidden />}
          </Button>
        </div>
        {view === "chat" && items.length > 0 && !storeReady && (
          <p className="mt-2 text-center text-[11px] text-muted-foreground">Esta conversación no se guardará (falta el script 20).</p>
        )}
      </form>
    </div>
  );
}

const FORMAT_LABEL: Record<GeneratedFile["format"], string> = { xlsx: "Excel", docx: "Word", pdf: "PDF" };

/** Archivo creado por el asistente, con su botón de descarga. */
function FileCard({ file, conversationId }: { file: GeneratedFile; conversationId: string | null }) {
  const Icon = file.format === "xlsx" ? FileSpreadsheet : FileText;
  const href = conversationId
    ? `/api/asistente/descarga?c=${encodeURIComponent(conversationId)}&t=${encodeURIComponent(file.toolId)}`
    : null;
  return (
    <section className="fc-float flex items-center gap-3 rounded-2xl border p-3" aria-label={`Archivo ${file.name}`}>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-brand">
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{file.name}</span>
        <span className="block text-xs text-muted-foreground">{FORMAT_LABEL[file.format]}</span>
      </span>
      {href ? (
        <a href={href} download={file.name} className={cn(buttonVariants(), "h-11 rounded-xl px-4")}>
          <Download aria-hidden /> Descargar
        </a>
      ) : (
        <span className="flex min-h-11 items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" aria-hidden /> Preparando…
        </span>
      )}
    </section>
  );
}

function ProposalCard({ proposal }: { proposal: BudgetProposal }) {
  const [state, setState] = useState<"idle" | "applied">("idle");
  const [pending, start] = useTransition();
  const sum = (key: "before" | "after") => proposal.items.reduce((s, i) => s + (i[key] ?? 0), 0);
  const money = (v: number | null) => (v === null ? "—" : formatAmount(v));

  const apply = () =>
    start(async () => {
      const res = await applyBudgetProposal(
        proposal.owner,
        proposal.items.map((i) => ({ conceptId: i.conceptId, amount: i.after })),
      );
      if (!res.ok) return void toast.error(res.error);
      setState("applied");
      toast.success(res.count === 1 ? "1 presupuesto cambiado" : `${res.count} presupuestos cambiados`, {
        description: `Balance ${proposal.ownerLabel}`,
      });
    });

  return (
    <section className="fc-float rounded-2xl border p-3" aria-label={`Propuesta de presupuesto · ${proposal.ownerLabel}`}>
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        Propuesta de presupuesto · {proposal.ownerLabel}
      </p>
      <p className="mt-1 text-sm">{proposal.summary}</p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-[13px] tabular-nums">
          <thead>
            <tr className="border-b text-xs text-muted-foreground">
              <th className="py-1 pr-2 text-left font-semibold">Concepto</th>
              <th className="py-1 pl-2 text-right font-semibold">Ahora</th>
              <th className="py-1 pl-2 text-right font-semibold">Propuesto</th>
            </tr>
          </thead>
          <tbody>
            {proposal.items.map((i) => (
              <tr key={i.conceptId} className="border-b last:border-0">
                <td className="py-1 pr-2">
                  {i.name}
                  {i.group && <span className="block text-[11px] text-muted-foreground">{i.group}</span>}
                </td>
                <td className="py-1 pl-2 text-right whitespace-nowrap text-muted-foreground">{money(i.before)}</td>
                <td className="py-1 pl-2 text-right font-semibold whitespace-nowrap">{i.after === null ? "Quitar" : money(i.after)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t font-semibold">
              <td className="py-1 pr-2">Total al mes</td>
              <td className="py-1 pl-2 text-right whitespace-nowrap text-muted-foreground">{formatAmount(sum("before"))}</td>
              <td className="py-1 pl-2 text-right whitespace-nowrap">{formatAmount(sum("after"))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="mt-3 flex items-center justify-end gap-2">
        {state === "applied" ? (
          <p className="flex min-h-11 items-center gap-1.5 text-sm font-semibold text-positive">
            <Check className="size-4" aria-hidden />
            Aplicada
          </p>
        ) : (
          <Button className="h-11 rounded-xl px-4" disabled={pending} onClick={apply}>
            {pending ? "Aplicando…" : `Aplicar ${proposal.items.length === 1 ? "1 cambio" : `${proposal.items.length} cambios`}`}
          </Button>
        )}
      </div>
    </section>
  );
}
