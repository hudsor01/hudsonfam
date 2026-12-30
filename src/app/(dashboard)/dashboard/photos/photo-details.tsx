"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useSelector } from "@tanstack/react-form";
import { toast } from "sonner";
import type { PersonOption } from "@/components/family-tree/editor/parent-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ACTION_FALLBACK_MESSAGE, actionErrorMessage } from "@/lib/action-result";
import { fieldErrorMessage, useZodForm } from "@/lib/form-utils";
import { photoDetailsSchema, type PhotoDetailsValues } from "@/lib/photo-details";
import { savePhotoDetails } from "@/lib/photo-details-actions";
import { approvePhotos } from "@/lib/shared-actions";
import { focusTop } from "../shared/focus-top";
import { GoesTo, type AlbumOption } from "../shared/goes-to";
import { EDIT_TRIGGER } from "./alt-text-review";
import { PeopleField } from "./people-field";

interface PhotoDetailsProps {
  photoId: string;
  photoName: string;
  initial: PhotoDetailsValues;
  /** Something has been written already. */
  saved: boolean;
  /** A caption written for the dashboard only, offered here. */
  suggestion: string | null;
  people: PersonOption[];
  /**
   * "live": the owner changes what visitors see. "waiting": the sender writes it
   * before the photo is approved. "approve": the owner puts it right and approves.
   */
  mode?: "live" | "waiting" | "approve";
  /** For "approve": the albums it can go in. */
  albums?: AlbumOption[];
}

const COPY = {
  live: {
    title: "Photo details",
    text: "Visitors see these when they open the photo. Leave out anything you don\u2019t know.",
    save: "Save details",
    saving: "Saving...",
    done: "Photo details saved",
  },
  waiting: {
    title: "About this photo",
    text: "Visitors see these with the photo once it\u2019s approved. Leave out anything you don\u2019t know.",
    save: "Save details",
    saving: "Saving...",
    done: "Photo details saved",
  },
  approve: {
    title: "Review photo",
    text: "Put anything right, then approve it. It appears on the site at once.",
    save: "Approve",
    saving: "Approving...",
    done: "Approved. It\u2019s on the site now.",
  },
} as const;
const ALREADY_APPROVED = "This photo is on the site already, so its details can\u2019t be changed here any more.";
const ALREADY_DECIDED = "This photo isn\u2019t waiting any more.";

/** Caption, date, place and people: what visitors see with the photo. */
export function PhotoDetails({ photoName, saved, ...form }: PhotoDetailsProps) {
  const { mode = "live" } = form;
  const [open, setOpen] = useState(false);
  const approved = useRef(false);
  const label = mode === "approve" ? "Review" : saved ? "Edit details" : "Add details";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {mode === "live" ? (
        <DialogTrigger aria-label={`${label} for ${photoName}`} className={EDIT_TRIGGER}>
          {label}
        </DialogTrigger>
      ) : (
        <DialogTrigger asChild>
          <Button
            variant={mode === "approve" ? "default" : "outline"}
            className="h-11 w-full"
            aria-label={mode === "approve" ? `Review ${photoName}` : `${label} for ${photoName}`}
          >
            {label}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent
        className="sm:max-w-lg max-h-[90dvh] overflow-y-auto"
        // A tap beside the form must not lose what was typed.
        onInteractOutside={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => {
          if (!approved.current) return;
          e.preventDefault();
          focusTop();
        }}
      >
        <DetailsForm
          {...form}
          mode={mode}
          onClose={(done) => {
            approved.current = done && mode === "approve";
            setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function DetailsForm({
  photoId,
  initial,
  suggestion,
  people,
  mode,
  albums,
  onClose,
}: Omit<PhotoDetailsProps, "photoName" | "saved" | "mode"> & {
  mode: keyof typeof COPY;
  onClose: (done: boolean) => void;
}) {
  const router = useRouter();
  const fieldId = (name: string) => `photo-${name}-${photoId}`;
  const [goesTo, setGoesTo] = useState("photos");
  const copy = COPY[mode];

  const form = useZodForm({
    defaultValues: initial,
    schema: photoDetailsSchema,
    onSubmit: async ({ value }) => {
      try {
        const result =
          mode === "approve"
            ? await approvePhotos([{ id: photoId, details: value }], goesTo)
            : await savePhotoDetails(photoId, value);
        if (!result.ok) {
          const decided =
            mode === "waiting" && result.error === "PERMISSION_DENIED"
              ? ALREADY_APPROVED
              : mode === "approve" && result.error === "CONCURRENT_CHANGE"
                ? ALREADY_DECIDED
                : null;
          if (decided) router.refresh();
          toast.error(decided ?? actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
          return;
        }
        toast.success(copy.done);
        onClose(true);
        router.refresh();
      } catch {
        toast.error(ACTION_FALLBACK_MESSAGE);
      }
    },
    onSubmitInvalid: () => {
      const meta = form.state.fieldMeta;
      const first = (["caption", "date", "place", "people"] as const).find((n) => meta[n]?.errors.length);
      if (first) document.getElementById(fieldId(first))?.focus();
    },
  });
  const attempts = useSelector(form.store, (s) => s.submissionAttempts);
  const errorOf = (meta: { isBlurred: boolean; errors: readonly unknown[] }) =>
    meta.isBlurred || attempts > 0 ? fieldErrorMessage(meta.errors) : undefined;

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void form.handleSubmit();
      }}
    >
      <DialogHeader>
        <DialogTitle>{copy.title}</DialogTitle>
        <DialogDescription>{copy.text}</DialogDescription>
      </DialogHeader>

      <Image
        src={`/api/images/${photoId}?size=medium`}
        alt=""
        width={1200}
        height={900}
        unoptimized
        className="max-h-[35dvh] w-full rounded-md bg-muted object-contain"
      />

      <form.Field name="caption">
        {(field) => {
          const error = errorOf(field.state.meta);
          return (
            <div className="space-y-1.5">
              <Label htmlFor={fieldId("caption")} className="text-xs font-normal text-muted-foreground">Caption</Label>
              <Textarea
                id={fieldId("caption")}
                rows={2}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                onBlur={field.handleBlur}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${fieldId("caption")}-error` : undefined}
              />
              {error && (
                <p id={`${fieldId("caption")}-error`} className="text-xs text-destructive">
                  {error}
                </p>
              )}
              {suggestion && field.state.value !== suggestion && (
                <div className="flex items-start justify-between gap-3 rounded-md border border-border bg-card p-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs text-muted-foreground">Suggested caption</p>
                    <p className="text-sm text-foreground break-words">{suggestion}</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                    onClick={() => {
                      field.handleChange(suggestion);
                      document.getElementById(fieldId("caption"))?.focus();
                    }}
                  >
                    Use this
                  </Button>
                </div>
              )}
            </div>
          );
        }}
      </form.Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <form.Field name="date">
          {(field) => (
            <Input
              id={fieldId("date")}
              label="When"
              className="h-11"
              placeholder="about 1985, Summer 1992"
              value={field.state.value}
              onChange={(e) => field.handleChange(e.target.value)}
              onBlur={field.handleBlur}
              error={errorOf(field.state.meta)}
            />
          )}
        </form.Field>
        <form.Field name="place">
          {(field) => (
            <Input
              id={fieldId("place")}
              label="Where"
              className="h-11"
              placeholder="Corpus Christi, Texas"
              value={field.state.value}
              onChange={(e) => field.handleChange(e.target.value)}
              onBlur={field.handleBlur}
              error={errorOf(field.state.meta)}
            />
          )}
        </form.Field>
      </div>

      <form.Field name="people">
        {(field) => (
          <PeopleField
            id={fieldId("people")}
            value={field.state.value}
            options={people}
            onChange={field.handleChange}
            error={fieldErrorMessage(field.state.meta.errors)}
          />
        )}
      </form.Field>

      {mode === "approve" && (
        <GoesTo id={fieldId("goesTo")} value={goesTo} onChange={setGoesTo} albums={albums} />
      )}

      <form.Subscribe selector={(s) => s.isSubmitting}>
        {(saving) => (
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" className="h-11" onClick={() => onClose(false)}>
              Cancel
            </Button>
            <Button type="submit" className="h-11" disabled={saving}>
              {saving ? copy.saving : copy.save}
            </Button>
          </DialogFooter>
        )}
      </form.Subscribe>
    </form>
  );
}
