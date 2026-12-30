"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useSelector } from "@tanstack/react-form";
import { toast } from "sonner";
import { Clock, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ALT_CAPTION_MAX, ALT_COPY, ALT_TEXT_MAX } from "@/lib/alt-text-config";
import type { AltReviewPhoto } from "@/lib/alt-text-state";
import { ACTION_FALLBACK_MESSAGE, actionErrorMessage } from "@/lib/action-result";
import { fieldErrorMessage, useZodForm } from "@/lib/form-utils";
import { retryAltText, reviewAltText } from "@/lib/photo-alt-actions";
import { altTextReviewFormSchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";

interface AltTextReviewProps {
  photoId: string;
  photoName: string;
  review: AltReviewPhoto;
}

// 24px minimum hit area (47 convention); UI-SPEC Surface 1 badge recipes.
const BADGE_BASE =
  "inline-flex h-6 items-center gap-1 px-2 rounded-full text-xs font-medium tracking-wide outline-none focus-visible:ring-2 focus-visible:ring-ring";
const BADGE_REVIEW = "bg-secondary text-secondary-foreground border border-border";
const BADGE_QUEUED = "bg-card text-muted-foreground border border-dashed border-border";
// Same recipe as the destructive variant in src/components/ui/badge.tsx.
const BADGE_MISSING = "bg-destructive/10 text-destructive border border-destructive/25";
// WR-B07: low-emphasis text control for reviewed photos (not a badge, not accent).
const EDIT_TRIGGER =
  "inline-flex h-6 items-center px-1 -mx-1 rounded text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline outline-none focus-visible:ring-2 focus-visible:ring-ring";

// IN-B03: an id list, not classes; cn() (tailwind-merge) could drop or merge
// an id that looks like a utility.
function idList(...ids: Array<string | false | null | undefined>): string {
  return ids.filter(Boolean).join(" ");
}

export function AltTextReview({ photoId, photoName, review }: AltTextReviewProps) {
  const [open, setOpen] = useState(false);
  const [queued, setQueued] = useState(false);
  const [saved, setSaved] = useState(false);
  const router = useRouter();
  const badgeRef = useRef<HTMLButtonElement>(null);

  const reviewed = review.state === "reviewed";

  const badge = reviewed
    ? {
        label: ALT_COPY.editAltLabel(photoName),
        text: ALT_COPY.editAlt,
        cls: EDIT_TRIGGER,
        icon: null,
      }
    : review.state === "review"
      ? {
          label: ALT_COPY.reviewBadgeLabel(photoName),
          text: ALT_COPY.reviewBadge,
          cls: BADGE_REVIEW,
          icon: <Sparkles className="size-3" aria-hidden="true" />,
        }
      : review.state === "queued"
        ? {
            label: ALT_COPY.queuedBadgeLabel(photoName),
            text: ALT_COPY.queuedBadge,
            cls: BADGE_QUEUED,
            icon: <Clock className="size-3" aria-hidden="true" />,
          }
        : {
            label: ALT_COPY.missingBadgeLabel(photoName),
            text: ALT_COPY.missingBadge,
            cls: BADGE_MISSING,
            icon: null,
          };

  function restoreFocus(e: Event) {
    e.preventDefault();
    const target =
      badgeRef.current?.isConnected
        ? badgeRef.current
        : (document.getElementById(`photo-actions-${photoId}`) ??
          document.getElementById("alt-filter-nav"));
    target?.focus();
  }

  return (
    <>
      {(reviewed || !saved) && (
        <button
          ref={badgeRef}
          type="button"
          aria-label={badge.label}
          className={reviewed ? badge.cls : cn(BADGE_BASE, badge.cls)}
          onClick={() => setOpen(true)}
        >
          {badge.icon}
          {badge.text}
        </button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="sm:max-w-lg max-h-[90dvh] overflow-y-auto"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            document.getElementById(`alt-text-${photoId}`)?.focus();
          }}
          onCloseAutoFocus={restoreFocus}
        >
          <ReviewForm
            photoId={photoId}
            review={review}
            queued={queued}
            onQueued={() => setQueued(true)}
            onClose={() => setOpen(false)}
            onSaved={() => {
              setSaved(true);
              setOpen(false);
              toast.success(ALT_COPY.savedToast);
              router.refresh();
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

interface ReviewFormProps {
  photoId: string;
  review: AltReviewPhoto;
  queued: boolean;
  onQueued: () => void;
  onClose: () => void;
  onSaved: () => void;
  /** Set while going through several photos: where this one is, and how to pass it by. */
  inTurn?: { progress: string; onSkip: () => void };
}

export function ReviewForm({
  photoId,
  review,
  queued,
  onQueued,
  onClose,
  onSaved,
  inTurn,
}: ReviewFormProps) {
  const altRef = useRef<HTMLTextAreaElement>(null);
  const captionRef = useRef<HTMLTextAreaElement>(null);
  const [edited, setEdited] = useState(false);
  const [rejected, setRejected] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const altId = `alt-text-${photoId}`;
  const captionId = `alt-caption-${photoId}`;

  // CR-B01: `caption` is the owner's field. When one exists it is what the
  // field shows and what an untouched save keeps; the AI caption is offered
  // beside it ("Use suggestion") and prefills the field only when there is no
  // caption yet.
  const savedCaption = review.caption ?? "";
  const offeredSuggestion =
    savedCaption && review.captionSuggestion && review.captionSuggestion !== savedCaption
      ? review.captionSuggestion
      : null;

  const form = useZodForm({
    defaultValues: {
      altText: review.altText ?? "",
      caption: savedCaption || (review.captionSuggestion ?? ""),
    },
    schema: altTextReviewFormSchema,
    onSubmit: async ({ value }) => {
      try {
        const result = await reviewAltText({
          photoId,
          altText: value.altText,
          caption: value.caption,
        });
        if (!result.ok) {
          toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
          if (result.error === "NOT_FOUND") (inTurn?.onSkip ?? onClose)();
          return;
        }
        onSaved();
      } catch {
        toast.error(ACTION_FALLBACK_MESSAGE);
      }
    },
    // A failed attempt moves focus to the first invalid field.
    onSubmitInvalid: () => {
      const meta = form.state.fieldMeta;
      if (meta.altText?.errors.length) altRef.current?.focus();
      else if (meta.caption?.errors.length) captionRef.current?.focus();
    },
  });

  // Subscribe so a submit attempt re-renders the fields and reveals their errors.
  const submissionAttempts = useSelector(form.store, (s) => s.submissionAttempts);

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    e.stopPropagation();
    await form.handleSubmit();
  }

  // Reject discards the AI values only: the alt text, and the caption field
  // when it held the AI caption. An owner-written caption stays (CR-B01).
  function handleReject() {
    form.setFieldValue("altText", "");
    form.setFieldValue("caption", savedCaption);
    setEdited(true);
    setRejected(true);
    altRef.current?.focus();
  }

  function handleUseSuggestion() {
    if (!offeredSuggestion) return;
    form.setFieldValue("caption", offeredSuggestion);
    setEdited(true);
    captionRef.current?.focus();
  }

  async function handleRetry() {
    setRetrying(true);
    try {
      const result = await retryAltText(photoId);
      if (!result.ok) {
        toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
        return;
      }
      onQueued();
    } catch {
      toast.error(ACTION_FALLBACK_MESSAGE);
    } finally {
      setRetrying(false);
    }
  }

  // Editing reviewed text (WR-B07): no suggestion to reject and no Try again
  // (retryAltText refuses reviewed photos, IN-B02), so only Cancel and Save.
  const editing = review.state === "reviewed";
  const showQueued = !editing && (review.requested || queued);
  const showFailure = !editing && review.lastAttemptFailed && !queued;
  const title = editing
    ? ALT_COPY.titleEdit
    : review.state === "review"
      ? ALT_COPY.titleReview
      : ALT_COPY.titleAdd;

  return (
    <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
      <DialogHeader>
        {inTurn && <p className="text-xs text-muted-foreground">{inTurn.progress}</p>}
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{ALT_COPY.description}</DialogDescription>
      </DialogHeader>

      <Image
        src={`/api/images/${photoId}?size=medium`}
        alt=""
        width={1200}
        height={900}
        unoptimized
        className="aspect-[4/3] w-full object-contain bg-muted rounded-md"
      />

      {showFailure && (
        <div
          role="alert"
          className="bg-destructive/10 border border-destructive/25 text-destructive rounded-md p-3 text-sm"
        >
          {ALT_COPY.failureAlert}
        </div>
      )}

      <form.Field name="altText">
        {(field) => {
          const showError = field.state.meta.isBlurred || submissionAttempts > 0;
          const error = showError ? fieldErrorMessage(field.state.meta.errors) : undefined;
          const showRejectHelper = rejected && field.state.value === "";
          return (
            <div className="space-y-1.5">
              <Label htmlFor={altId}>{ALT_COPY.altLabel}</Label>
              <Textarea
                ref={altRef}
                id={altId}
                name="altText"
                rows={3}
                value={field.state.value}
                onChange={(e) => {
                  setEdited(true);
                  field.handleChange(e.target.value);
                }}
                onBlur={field.handleBlur}
                aria-invalid={error ? true : undefined}
                aria-describedby={idList(`${altId}-helper`, error && `${altId}-error`)}
              />
              <div id={`${altId}-helper`} className="flex justify-between gap-2 text-xs text-muted-foreground">
                <span>{showRejectHelper ? ALT_COPY.rejectHelper : ""}</span>
                <span>{`${field.state.value.length}/${ALT_TEXT_MAX}`}</span>
              </div>
              {error && (
                <p id={`${altId}-error`} className="text-xs text-destructive mt-1">
                  {error}
                </p>
              )}
            </div>
          );
        }}
      </form.Field>

      <form.Field name="caption">
        {(field) => {
          const showError = field.state.meta.isBlurred || submissionAttempts > 0;
          const error = showError ? fieldErrorMessage(field.state.meta.errors) : undefined;
          return (
            <div className="space-y-1.5">
              <Label htmlFor={captionId}>{ALT_COPY.captionLabel}</Label>
              <Textarea
                ref={captionRef}
                id={captionId}
                name="caption"
                rows={2}
                value={field.state.value}
                onChange={(e) => {
                  setEdited(true);
                  field.handleChange(e.target.value);
                }}
                onBlur={field.handleBlur}
                aria-invalid={error ? true : undefined}
                aria-describedby={idList(
                  `${captionId}-helper`,
                  offeredSuggestion && `${captionId}-suggestion`,
                  error && `${captionId}-error`,
                )}
              />
              <div id={`${captionId}-helper`} className="flex justify-between gap-2 text-xs text-muted-foreground">
                <span>{ALT_COPY.captionHelper}</span>
                <span>{`${field.state.value.length}/${ALT_CAPTION_MAX}`}</span>
              </div>
              {error && (
                <p id={`${captionId}-error`} className="text-xs text-destructive mt-1">
                  {error}
                </p>
              )}
              {offeredSuggestion && (
                <div className="flex items-start justify-between gap-3 rounded-md border border-border bg-card p-3">
                  <div id={`${captionId}-suggestion`} className="min-w-0 space-y-1">
                    <p className="text-xs text-muted-foreground">{ALT_COPY.captionSuggestionLabel}</p>
                    <p className="text-sm text-foreground break-words">{offeredSuggestion}</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                    disabled={field.state.value === offeredSuggestion}
                    onClick={handleUseSuggestion}
                  >
                    {ALT_COPY.useSuggestion}
                  </Button>
                </div>
              )}
            </div>
          );
        }}
      </form.Field>

      <div role="status" aria-live="polite" className="text-sm text-muted-foreground">
        {showQueued ? ALT_COPY.queuedStatus : ""}
      </div>

      <form.Subscribe selector={(s) => s.isSubmitting}>
        {(isSubmitting) => {
          const pending = isSubmitting || retrying;
          return (
            <DialogFooter className="gap-2">
              {!editing && (
                <>
                  <Button type="button" variant="outline" size="sm" disabled={pending} onClick={handleReject}>
                    {ALT_COPY.reject}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="gap-2"
                    disabled={pending}
                    onClick={handleRetry}
                  >
                    <RotateCcw className="size-4" aria-hidden="true" />
                    {retrying ? ALT_COPY.queuing : ALT_COPY.tryAgain}
                  </Button>
                </>
              )}
              {inTurn ? (
                <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={inTurn.onSkip}>
                  {ALT_COPY.skip}
                </Button>
              ) : (
                <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                  {ALT_COPY.cancel}
                </Button>
              )}
              <Button type="submit" size="sm" disabled={pending}>
                {isSubmitting
                  ? ALT_COPY.saving
                  : edited || editing
                    ? ALT_COPY.saveChanges
                    : ALT_COPY.accept}
              </Button>
            </DialogFooter>
          );
        }}
      </form.Subscribe>
    </form>
  );
}
