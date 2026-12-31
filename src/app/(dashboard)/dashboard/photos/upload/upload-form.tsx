"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CircleAlert, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TEXT_LIMITS } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { UPLOAD_BURST_WINDOW_MS, UPLOAD_COPY } from "@/lib/upload-constants";
import {
  PrepareError,
  classifyResponse,
  isHeicLike,
  prepareFile,
  reasonCopy,
  type FailReason,
  type UploadOutcome,
  type UploadedPhoto,
} from "@/lib/prepare-image";

interface Collection {
  id: string;
  title: string;
}

// url: the file's blob preview URL, or null when the browser likely cannot
// render it (HEIC) or once it has been revoked after upload.
type Picked = { id: string; file: File; url: string | null };

type Status =
  | "idle"
  | "loading-converter"
  | "converting"
  | "preparing"
  | "uploading"
  | "done"
  | "failed";

type EntryState = {
  status: Status;
  reason?: FailReason;
  photo?: UploadedPhoto;
  moved?: boolean;
};

const IDLE: EntryState = { status: "idle" };
const DEFAULT_PAUSE_MS = UPLOAD_BURST_WINDOW_MS;

const CAPTIONS: Record<Status, string> = {
  idle: "",
  preparing: "Preparing",
  converting: "Converting",
  "loading-converter": "Loading converter...",
  uploading: "Uploading",
  done: "Uploaded",
  failed: "Failed",
};

function plural(n: number): string {
  return n === 1 ? "" : "s";
}

function baseName(name: string): string {
  return name.replace(/\.[^/.]+$/, "");
}

// Title sent to the server: the base name cut to TEXT_LIMITS.title UTF-16 code
// units (what zod .max() counts), never leaving a lone high surrogate behind.
function photoTitle(name: string): string {
  const base = baseName(name);
  if (base.length <= TEXT_LIMITS.title) return base;
  const cut = base.slice(0, TEXT_LIMITS.title);
  const last = cut.charCodeAt(cut.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
}

interface UploadFormProps {
  /** The collections the owner can put the photos straight into. */
  collections?: Collection[];
  /** The photos wait for the owner's approval. */
  waits?: boolean;
}

export function UploadForm({ collections = [], waits = false }: UploadFormProps) {
  const [selectedCollection, setSelectedCollection] = useState("");
  const [picked, setPicked] = useState<Picked[]>([]);
  const [states, setStates] = useState<Record<string, EntryState>>({});
  const [busy, setBusy] = useState(false);
  const [pausing, setPausing] = useState(false);
  const [run, setRun] = useState({ total: 0, finished: 0 });
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Every blob URL this form has created and not yet revoked. Created only in
  // the change handler (never in render or an effect); revoked on reselection,
  // after upload, and on unmount (IN-01).
  const liveUrlsRef = useRef<Set<string>>(new Set());
  // Unmount cancels the batch: no further prepare/upload, no toasts (WR-01).
  const cancelledRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const pauseRef = useRef<{
    timer: ReturnType<typeof setTimeout>;
    resolve: () => void;
  } | null>(null);

  const revokeUrl = (url: string | null) => {
    if (url && liveUrlsRef.current.delete(url)) URL.revokeObjectURL(url);
  };

  useEffect(() => {
    // Reset on mount so the StrictMode simulated unmount does not leave it set.
    cancelledRef.current = false;
    // The Set is mutated, never reassigned, so the cleanup sees current URLs.
    const liveUrls = liveUrlsRef.current;
    return () => {
      for (const url of liveUrls) URL.revokeObjectURL(url);
      liveUrls.clear();
      cancelledRef.current = true;
      abortRef.current?.abort();
      const pending = pauseRef.current;
      if (pending) {
        clearTimeout(pending.timer);
        pauseRef.current = null;
        pending.resolve(); // let the awaiting loop observe the cancel and exit
      }
    };
  }, []);

  // A file the browser cannot draw (damaged, or not really an image) falls back
  // to the file-name tile instead of a broken-image icon; its URL is released.
  const handlePreviewError = (id: string, url: string) => {
    revokeUrl(url);
    setPicked((prev) => prev.map((p) => (p.id === id ? { ...p, url: null } : p)));
  };

  const patch = useCallback((id: string, next: EntryState) => {
    setStates((prev) => ({ ...prev, [id]: next }));
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    for (const url of liveUrlsRef.current) URL.revokeObjectURL(url);
    liveUrlsRef.current.clear();
    setPicked(
      list.map((file) => {
        const url = isHeicLike({ name: file.name, type: file.type })
          ? null
          : URL.createObjectURL(file);
        if (url) liveUrlsRef.current.add(url);
        return { id: crypto.randomUUID(), file, url };
      }),
    );
    setStates({});
    setRun({ total: 0, finished: 0 });
  };

  const pause = (ms: number) =>
    new Promise<void>((resolve) => {
      if (cancelledRef.current) {
        resolve();
        return;
      }
      const timer = setTimeout(() => {
        pauseRef.current = null;
        resolve();
      }, ms);
      pauseRef.current = { timer, resolve };
    });

  const send = async (body: FormData): Promise<UploadOutcome> => {
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      let res: Response;
      try {
        res = await fetch("/api/photos", {
          method: "POST",
          body,
          signal: controller.signal,
        });
      } catch {
        return { ok: false, reason: "network" };
      }
      return await classifyResponse(res);
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const runBatch = async (targets: Picked[]) => {
    if (targets.length === 0) return;
    setBusy(true);
    setRun({ total: targets.length, finished: 0 });
    let uploadedCount = 0;
    let failedCount = 0;
    let finished = 0;
    const doneIds: string[] = [];
    const sendId = crypto.randomUUID();

    const finish = (entry: Picked, next: EntryState) => {
      patch(entry.id, next);
      finished += 1;
      setRun({ total: targets.length, finished });
      if (next.status === "done") {
        uploadedCount += 1;
        doneIds.push(entry.id);
      } else {
        failedCount += 1;
      }
    };

    for (let index = 0; index < targets.length; index++) {
      const entry = targets[index];
      const hasMore = index < targets.length - 1;
      patch(entry.id, { status: "preparing" });

      let body: FormData;
      try {
        const prepared = await prepareFile(entry.file, {
          onConverterLoading: () => {
            if (!cancelledRef.current) patch(entry.id, { status: "loading-converter" });
          },
          onConverting: () => {
            if (!cancelledRef.current) patch(entry.id, { status: "converting" });
          },
        });
        if (cancelledRef.current) return;
        body = new FormData();
        body.append(
          "file",
          new File([prepared.blob], prepared.fileName, { type: "image/jpeg" }),
        );
        if (selectedCollection && selectedCollection !== "__none__") {
          body.append("collectionId", selectedCollection);
        }
        if (waits) body.append("sendId", sendId);
        else body.append("published", "true");
        body.append("title", photoTitle(entry.file.name));
        if (prepared.takenAt) body.append("takenAt", prepared.takenAt);
      } catch (err) {
        if (cancelledRef.current) return;
        const reason: FailReason = err instanceof PrepareError ? err.reason : "unreadable";
        finish(entry, { status: "failed", reason });
        continue;
      }

      patch(entry.id, { status: "uploading" });
      let outcome = await send(body);
      if (cancelledRef.current) return;
      let pauseMs = DEFAULT_PAUSE_MS;

      if (!outcome.ok && outcome.reason === "burst_limit") {
        pauseMs = outcome.retryAfterMs ?? DEFAULT_PAUSE_MS;
        setPausing(true);
        await pause(pauseMs);
        if (cancelledRef.current) return;
        setPausing(false);
        outcome = await send(body);
        if (cancelledRef.current) return;
      }

      if (outcome.ok) {
        finish(entry, { status: "done", photo: outcome.photo });
        continue;
      }

      if (outcome.reason === "daily_limit") {
        for (const rest of targets.slice(index)) {
          finish(rest, { status: "failed", reason: "daily_limit" });
        }
        break;
      }

      finish(entry, { status: "failed", reason: outcome.reason });
      if (outcome.reason === "burst_limit" && hasMore) {
        setPausing(true);
        await pause(pauseMs);
        if (cancelledRef.current) return;
        setPausing(false);
      }
    }

    // Uploaded files leave the preview grid: release their blob URLs now.
    for (const entry of targets) {
      if (doneIds.includes(entry.id)) revokeUrl(entry.url);
    }
    setPicked((prev) =>
      prev.map((p) => (doneIds.includes(p.id) ? { ...p, url: null } : p)),
    );
    setStates((prev) => {
      const next = { ...prev };
      for (const id of doneIds) next[id] = { ...next[id], moved: true };
      return next;
    });
    setBusy(false);

    // A relative reads it on the page; on a phone this would cover their next button.
    if (uploadedCount > 0 && !waits) {
      toast.success(`${uploadedCount} photo${plural(uploadedCount)} uploaded`);
    }
    if (failedCount > 0) {
      toast.error(`${failedCount} upload${plural(failedCount)} failed`);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const stateOf = (id: string): EntryState => states[id] ?? IDLE;

  const pending = picked.filter((p) => stateOf(p.id).status === "idle");
  const failed = picked.filter((p) => stateOf(p.id).status === "failed");
  const doneEntries = picked.filter((p) => stateOf(p.id).status === "done");
  const previewEntries = picked.filter((p) => !stateOf(p.id).moved);
  const anyUploading = picked.some((p) => stateOf(p.id).status === "uploading");

  const buttonLabel = busy
    ? anyUploading
      ? waits ? "Sending..." : "Uploading..."
      : "Preparing..."
    : pending.length > 0
      ? `${waits ? "Send" : "Upload"} ${pending.length} ${waits ? "photo" : "Photo"}${plural(pending.length)}`
      : waits ? "Send photos" : "Upload Photos";

  const dailyFailed = failed.filter((p) => stateOf(p.id).reason === "daily_limit");
  const collapseDaily = dailyFailed.length > 1;
  const showResults = !busy && (doneEntries.length > 0 || failed.length > 0);

  return (
    <div className="max-w-2xl space-y-5">
      {/* Collection selector */}
      {!waits && (
        <div className="space-y-1.5">
          <Label htmlFor="upload-collection" className="block text-sm font-medium text-muted-foreground">
            Collection (optional)
          </Label>
          <Select
            value={selectedCollection}
            onValueChange={setSelectedCollection}
            disabled={busy}
          >
            <SelectTrigger id="upload-collection">
              <SelectValue placeholder="— None —" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">— None —</SelectItem>
              {collections.map((collection) => (
                <SelectItem key={collection.id} value={collection.id}>
                  {collection.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* File input */}
      <div className="space-y-1.5">
        <Label htmlFor="upload-files" className="block text-sm font-medium text-muted-foreground">
          {waits ? "Your photos" : "Select Photos"}
        </Label>
        <input
          id="upload-files"
          ref={fileInputRef}
          type="file"
          multiple
          disabled={busy}
          accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif"
          onChange={handleFileChange}
          className="block w-full text-sm text-muted-foreground file:mr-4 file:min-h-11 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-primary file:text-primary-foreground hover:file:bg-primary/90 file:cursor-pointer"
        />
        {previewEntries.length > 0 ? (
          <p className="text-xs text-muted-foreground">
            {previewEntries.length} file{plural(previewEntries.length)} selected
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            {waits
              ? "You can choose several at once."
              : "JPEG, PNG, WebP, GIF or iPhone HEIC. Large photos are resized automatically."}
          </p>
        )}
      </div>

      {/* Preview */}
      {previewEntries.length > 0 && (
        <div className="grid grid-cols-4 gap-2">
          {previewEntries.map((entry) => {
            const state = stateOf(entry.id);
            const active =
              state.status === "preparing" ||
              state.status === "converting" ||
              state.status === "loading-converter" ||
              state.status === "uploading";
            const url = entry.url;
            return (
              <div
                key={entry.id}
                className={`@container aspect-square bg-card border border-border rounded-lg overflow-hidden relative${
                  state.status === "failed" ? " ring-1 ring-destructive/50" : ""
                }`}
              >
                {url ? (
                  <Image
                    src={url}
                    alt={entry.file.name}
                    width={400}
                    height={300}
                    className="w-full h-full photo-crop"
                    unoptimized
                    onError={() => handlePreviewError(entry.id, url)}
                  />
                ) : (
                  <div className="w-full h-full bg-muted flex items-center justify-center p-2">
                    <span className="text-xs text-muted-foreground break-all">{entry.file.name}</span>
                  </div>
                )}
                {active && (
                  <div className="absolute inset-0 bg-background/70 flex flex-col items-center justify-center gap-1">
                    <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
                    <span className="text-xs text-muted-foreground">
                      {CAPTIONS[state.status]}
                    </span>
                  </div>
                )}
                {state.status === "done" && (
                  <>
                    <span className="absolute top-1 right-1 size-6 rounded-full bg-success text-background p-1 flex items-center justify-center">
                      <Check className="size-4" aria-hidden="true" />
                    </span>
                    <span className="sr-only">{CAPTIONS.done}</span>
                  </>
                )}
                {state.status === "failed" && (
                  <>
                    <span className="absolute top-1 right-1 size-6 rounded-full bg-destructive text-background p-1 flex items-center justify-center">
                      <CircleAlert className="size-4" aria-hidden="true" />
                    </span>
                    <span className="sr-only">{CAPTIONS.failed}</span>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-2">
        <Button
          onClick={() => runBatch(pending)}
          disabled={pending.length === 0 || busy}
          className={cn(waits && "h-12 px-6 text-base")}
        >
          {buttonLabel}
        </Button>
        {failed.length > 0 && (
          <Button
            variant="outline"
            onClick={() => runBatch(failed)}
            disabled={busy}
            className={cn(waits && "h-12")}
          >
            {failed.length > 1 ? `Retry failed (${failed.length})` : "Retry failed"}
          </Button>
        )}
      </div>

      {/* Progress */}
      {busy && (
        <div className="space-y-1.5">
          <Progress
            value={run.total > 0 ? Math.round((run.finished / run.total) * 100) : 0}
          />
          <p
            role="status"
            aria-live="polite"
            className="text-xs text-muted-foreground"
          >
            {pausing
              ? UPLOAD_COPY.burstPause
              : `Uploading ${run.finished} of ${run.total}...`}
          </p>
        </div>
      )}

      {/* Results */}
      {showResults && (
        <div className="space-y-3">
          {doneEntries.length > 0 && (
            <div
              role="status"
              className="bg-success/10 border border-success/25 text-foreground rounded-lg px-4 py-4 text-sm"
            >
              {waits
                ? `${doneEntries.length} photo${plural(doneEntries.length)} sent. ${doneEntries.length === 1 ? "It appears" : "They appear"} on the site once Richard has looked at ${doneEntries.length === 1 ? "it" : "them"}.`
                : `${doneEntries.length} photo${plural(doneEntries.length)} uploaded successfully.`}
            </div>
          )}
          {failed.length > 0 && (
            <div
              role="alert"
              className="bg-destructive/10 border border-destructive/25 text-destructive rounded-lg px-4 py-4 text-sm"
            >
              <p>
                {failed.length} upload{plural(failed.length)} failed.
              </p>
              {collapseDaily && <p className="mt-2">{UPLOAD_COPY.dailyLimit}</p>}
              <ul className="mt-2 list-disc pl-4 space-y-1">
                {failed.map((entry) => {
                  const reason = stateOf(entry.id).reason ?? "server";
                  const hideReason = collapseDaily && reason === "daily_limit";
                  return (
                    <li key={entry.id} className="break-all">
                      {hideReason
                        ? entry.file.name
                        : `${entry.file.name}: ${reasonCopy(reason)}`}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {doneEntries.length > 0 && (
            <div className="grid grid-cols-4 gap-2">
              {doneEntries.map((entry) => {
                const photo = stateOf(entry.id).photo;
                if (!photo) return null;
                return (
                  <div
                    key={entry.id}
                    className="@container aspect-square bg-card border border-border rounded-lg overflow-hidden"
                  >
                    <Image
                      src={photo.thumbnailUrl}
                      alt=""
                      width={400}
                      height={300}
                      className="w-full h-full photo-crop"
                      unoptimized
                    />
                  </div>
                );
              })}
            </div>
          )}

          {waits ? (
            doneEntries.length > 0 && (
              <Button asChild className="h-12 px-6 text-base">
                <Link href="/dashboard/photos">Next: say who is in {doneEntries.length === 1 ? "it" : "them"}</Link>
              </Button>
            )
          ) : (
            <Link
              href="/dashboard/photos"
              className="inline-block text-sm text-primary hover:text-primary/80 transition-colors"
            >
              View all photos
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
