"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSelector } from "@tanstack/react-form";
import { Check, ImagePlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { MEMORIAL_PATH } from "@/lib/family-tree/tree";
import { fieldErrorMessage, useZodForm } from "@/lib/form-utils";
import { isHeicLike, PrepareError, prepareFile, reasonCopy } from "@/lib/prepare-image";
import { SHARED_PHOTOS_MAX, shareFormSchema, type SharedAbout, type ShareFormValues } from "@/lib/shared-item";
import { UPLOAD_COPY } from "@/lib/upload-constants";
import { plural } from "@/lib/utils";

/** `url` is a preview, or null for a file the browser can't show. */
type Picked = { id: string; file: File; url: string | null; sent?: boolean; error?: string };
type Failure = { message: string; status: number };

const BLANK: ShareFormValues = { about: "family", name: "", memory: "", who: "", date: "", place: "" };
const FIELDS = ["memory", "name", "who", "date", "place"] as const;
const LABEL = "text-base font-medium text-foreground";
const HINT = "text-sm text-muted-foreground";

async function post(url: string, body: BodyInit, headers?: HeadersInit): Promise<Failure | null> {
  try {
    const res = await fetch(url, { method: "POST", body, headers });
    if (res.ok) return null;
    const answer: unknown = await res.json().catch(() => null);
    const error = answer && typeof answer === "object" && "error" in answer ? answer.error : null;
    return { message: typeof error === "string" ? error : UPLOAD_COPY.server, status: res.status };
  } catch {
    return { message: UPLOAD_COPY.network, status: 0 };
  }
}

export function ShareForm({ about }: { about: SharedAbout }) {
  const [photos, setPhotos] = useState<Picked[]>([]);
  const [progress, setProgress] = useState("");
  const [problem, setProblem] = useState("");
  const [done, setDone] = useState(false);
  // Made once per thing sent, so sending again after a failure can't send it twice.
  const itemId = useRef<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const problemRef = useRef<HTMLParagraphElement>(null);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const made = urls.current;
    return () => made.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  useEffect(() => {
    if (!done) return;
    window.scrollTo(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [done]);
  useEffect(() => {
    if (problem) problemRef.current?.focus();
  }, [problem]);

  const patch = (id: string, change: Partial<Picked>) =>
    setPhotos((all) => all.map((p) => (p.id === id ? { ...p, ...change } : p)));

  function choose(files: File[]) {
    setProblem("");
    const room = SHARED_PHOTOS_MAX - photos.length;
    if (files.length > room) {
      setProblem(`You can send ${SHARED_PHOTOS_MAX} photos at a time. Send the rest separately.`);
    }
    const added = files.slice(0, room).map((file) => {
      const url = isHeicLike(file) ? null : URL.createObjectURL(file);
      if (url) urls.current.add(url);
      return { id: crypto.randomUUID(), file, url };
    });
    setPhotos((all) => [...all, ...added]);
  }

  async function sendPhoto(photo: Picked): Promise<Failure | null> {
    const body = new FormData();
    try {
      const { blob, fileName, takenAt } = await prepareFile(photo.file);
      body.append("file", new File([blob], fileName, { type: "image/jpeg" }));
      body.append("itemId", itemId.current ?? "");
      if (takenAt) body.append("takenAt", takenAt);
    } catch (err) {
      return { message: reasonCopy(err instanceof PrepareError ? err.reason : "unreadable"), status: 400 };
    }
    return post("/api/share/photo", body);
  }

  async function send(value: ShareFormValues) {
    setProblem("");
    if (!value.memory.trim() && photos.length === 0) {
      setProblem("Choose a photo or write something first.");
      return;
    }
    itemId.current ??= crypto.randomUUID();
    setProgress("Sending…");
    const refused = await post("/api/share", JSON.stringify({ ...value, id: itemId.current }), {
      "Content-Type": "application/json",
    });
    if (refused) {
      if (refused.status === 409) itemId.current = null;
      setProblem(`${refused.message} What you typed is still here.`);
      return;
    }

    const unsent = photos.filter((p) => !p.sent);
    let failed = 0;
    let stopped = "";
    for (const [i, photo] of unsent.entries()) {
      setProgress(unsent.length > 1 ? `Sending photo ${i + 1} of ${unsent.length}…` : "Sending your photo…");
      const failure = await sendPhoto(photo);
      if (!failure) {
        patch(photo.id, { sent: true, error: undefined });
        continue;
      }
      // Not about this photo: the others would be refused too.
      if ([0, 409, 429].includes(failure.status)) {
        if (failure.status === 409) itemId.current = null;
        failed += unsent.length - i;
        stopped = failure.message;
        break;
      }
      failed++;
      patch(photo.id, { error: failure.message });
    }
    if (failed === 0) {
      setDone(true);
      return;
    }
    const what = `${plural(failed, "photo")} didn’t go through.`;
    setProblem(
      stopped
        ? `${what} ${stopped}`
        : `${what} Choose Send to try again, or remove ${failed === 1 ? "it" : "them"} first.`,
    );
  }

  const form = useZodForm({
    defaultValues: { ...BLANK, about },
    schema: shareFormSchema,
    onSubmit: async ({ value }) => {
      await send(value);
      setProgress("");
    },
    onSubmitInvalid: () => {
      const first = FIELDS.find((name) => form.state.fieldMeta[name]?.errors.length);
      if (first) document.getElementById(`share-${first}`)?.focus();
    },
  });
  const attempts = useSelector(form.store, (s) => s.submissionAttempts);
  const busy = useSelector(form.store, (s) => s.isSubmitting);

  function startAgain() {
    const { name, about: subject } = form.state.values;
    itemId.current = null;
    setPhotos([]);
    setDone(false);
    // Otherwise the next render puts the first defaults back.
    form.reset({ ...BLANK, about: subject, name }, { keepDefaultValues: true });
  }

  if (done) {
    const memorial = form.state.values.about === "memorial";
    return (
      <div className="py-8 text-center">
        <h1 ref={headingRef} tabIndex={-1} className="font-serif text-3xl text-foreground outline-none">
          Thank you
        </h1>
        <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-muted-foreground text-pretty">
          We have it. Someone in the family will look at it before it appears on the site.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button className="h-11 px-5" onClick={startAgain}>
            Share something else
          </Button>
          <Button asChild variant="outline" className="h-11 px-5">
            <Link href={memorial ? MEMORIAL_PATH : "/"}>
              {memorial ? "Back to In Memory" : "Go to the home page"}
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  const textField = (name: (typeof FIELDS)[number], label: string, hint?: string) => (
    <form.Field name={name}>
      {(field) => {
        const { meta, value } = field.state;
        const error = meta.isBlurred || attempts > 0 ? fieldErrorMessage(meta.errors) : undefined;
        const id = `share-${name}`;
        const control = {
          id,
          value,
          onBlur: field.handleBlur,
          "aria-invalid": error ? true : undefined,
          "aria-describedby": [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined,
        };
        return (
          <div className="space-y-2">
            <Label htmlFor={id} className={LABEL}>
              {label}
            </Label>
            {hint && (
              <p id={`${id}-hint`} className={HINT}>
                {hint}
              </p>
            )}
            {name === "memory" ? (
              <Textarea
                {...control}
                rows={5}
                className="min-h-36 md:text-base"
                onChange={(e) => field.handleChange(e.target.value)}
              />
            ) : (
              <Input
                {...control}
                autoComplete={name === "name" ? "name" : "off"}
                className="h-11 md:text-base"
                onChange={(e) => field.handleChange(e.target.value)}
              />
            )}
            {error && (
              <p id={`${id}-error`} className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
        );
      }}
    </form.Field>
  );

  return (
    <>
      <h1 className="font-serif text-3xl text-foreground text-balance">Share a photo or memory</h1>
      <p className="mt-2 text-base leading-relaxed text-muted-foreground text-pretty">
        Send photos, a memory, or both. You don&rsquo;t need an account. Someone in the family looks at
        everything before it appears on the site.
      </p>

      <form
        noValidate
        className="mt-8 grid gap-8"
        onSubmit={(e) => {
          e.preventDefault();
          void form.handleSubmit();
        }}
      >
        <form.Field name="about">
          {(field) => (
            <div>
              <p id="share-about" className={LABEL}>
                Who is it about?
              </p>
              <RadioGroup
                aria-labelledby="share-about"
                className="mt-2 sm:grid-cols-2"
                value={field.state.value}
                onValueChange={(value) => field.handleChange(value as SharedAbout)}
              >
                {(
                  [
                    ["family", "The family"],
                    ["memorial", "Richard Hudson Sr."],
                  ] as const
                ).map(([value, label]) => (
                  <Label
                    key={value}
                    className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border border-border bg-card px-4 text-base font-normal has-data-[state=checked]:border-primary"
                  >
                    <RadioGroupItem value={value} />
                    {label}
                  </Label>
                ))}
              </RadioGroup>
            </div>
          )}
        </form.Field>

        <div>
          <p className={LABEL}>Photos</p>
          {photos.length > 0 && (
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {photos.map((photo) => (
                <li key={photo.id}>
                  <div className="@container relative aspect-square overflow-hidden rounded-lg border border-border bg-card">
                    {photo.url ? (
                      <Image
                        src={photo.url}
                        alt={photo.file.name}
                        width={400}
                        height={400}
                        unoptimized
                        className="size-full photo-crop"
                        onError={() => patch(photo.id, { url: null })}
                      />
                    ) : (
                      <span className="grid size-full place-items-center break-all p-3 text-center text-sm text-muted-foreground">
                        {photo.file.name}
                      </span>
                    )}
                    {photo.sent ? (
                      <span className="absolute top-1 right-1 grid size-8 place-items-center rounded-full bg-success text-background">
                        <Check className="size-5" aria-hidden="true" />
                        <span className="sr-only">Sent</span>
                      </span>
                    ) : (
                      !busy && (
                        <button
                          type="button"
                          aria-label={`Remove ${photo.file.name}`}
                          onClick={() => {
                            setPhotos((all) => all.filter((p) => p.id !== photo.id));
                            document.getElementById("share-photos")?.focus();
                          }}
                          className="absolute top-0 right-0 grid size-11 place-items-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span className="grid size-8 place-items-center rounded-full border border-border bg-background text-foreground">
                            <X className="size-5" aria-hidden="true" />
                          </span>
                        </button>
                      )
                    )}
                  </div>
                  {photo.error && <p className="mt-1 text-sm text-destructive">{photo.error}</p>}
                </li>
              ))}
            </ul>
          )}
          {photos.length < SHARED_PHOTOS_MAX && (
            <div className="mt-3">
              <input
                id="share-photos"
                type="file"
                multiple
                disabled={busy}
                accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif"
                className="peer sr-only"
                onChange={(e) => {
                  choose(Array.from(e.target.files ?? []));
                  e.target.value = ""; // the same photo can be chosen again after removing it
                }}
              />
              <Label
                htmlFor="share-photos"
                className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-md border border-input-border bg-card px-5 text-base font-medium text-foreground peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50 peer-disabled:opacity-50"
              >
                <ImagePlus className="size-5" aria-hidden="true" />
                {photos.length > 0 ? "Add more photos" : "Choose photos"}
              </Label>
            </div>
          )}
        </div>

        {textField("memory", "A memory", "A story, a saying, something you’d like the family to know.")}
        {textField("name", "Your name", "Shown on the site with your memory.")}

        <div className="grid gap-5">
          <p className="text-base text-muted-foreground">If you know, tell us:</p>
          {textField("who", "Who is in the photos")}
          <div className="grid gap-5 sm:grid-cols-2">
            {textField("date", "When it was")}
            {textField("place", "Where it was")}
          </div>
        </div>

        <div className="grid gap-4">
          {problem && (
            <p
              ref={problemRef}
              role="alert"
              tabIndex={-1}
              className="rounded-lg border border-destructive/25 bg-destructive/10 px-4 py-4 text-base text-destructive outline-none"
            >
              {problem}
            </p>
          )}
          <Button type="submit" disabled={busy} className="h-12 w-full text-base sm:w-auto sm:justify-self-start sm:px-10">
            {busy && <Loader2 className="size-5 animate-spin" aria-hidden="true" />}
            {busy ? "Sending…" : "Send"}
          </Button>
          <p role="status" className={HINT}>
            {busy && `${progress} Please keep this page open.`}
          </p>
        </div>
      </form>
    </>
  );
}
