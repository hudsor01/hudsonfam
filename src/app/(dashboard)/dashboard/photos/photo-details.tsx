"use client";

import { useState } from "react";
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
import { EDIT_TRIGGER } from "./alt-text-review";
import { PeopleField } from "./people-field";

interface PhotoDetailsProps {
  photoId: string;
  photoName: string;
  initial: PhotoDetailsValues;
  /** Something is already shown to visitors. */
  saved: boolean;
  /** A caption written for the dashboard only, offered here. */
  suggestion: string | null;
  people: PersonOption[];
}

/** Caption, date, place and people: what visitors see with the photo. Owner only. */
export function PhotoDetails({ photoName, saved, ...form }: PhotoDetailsProps) {
  const [open, setOpen] = useState(false);
  const label = saved ? "Edit details" : "Add details";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger aria-label={`${label} for ${photoName}`} className={EDIT_TRIGGER}>
        {label}
      </DialogTrigger>
      <DialogContent
        className="sm:max-w-lg max-h-[90dvh] overflow-y-auto"
        // A tap beside the form must not lose what was typed.
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DetailsForm {...form} onClose={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function DetailsForm({
  photoId,
  initial,
  suggestion,
  people,
  onClose,
}: Omit<PhotoDetailsProps, "photoName" | "saved"> & { onClose: () => void }) {
  const router = useRouter();
  const fieldId = (name: string) => `photo-${name}-${photoId}`;

  const form = useZodForm({
    defaultValues: initial,
    schema: photoDetailsSchema,
    onSubmit: async ({ value }) => {
      try {
        const result = await savePhotoDetails(photoId, value);
        if (!result.ok) {
          toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
          return;
        }
        toast.success("Photo details saved");
        onClose();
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
        <DialogTitle>Photo details</DialogTitle>
        <DialogDescription>
          Visitors see these when they open the photo. Leave out anything you don&rsquo;t know.
        </DialogDescription>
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

      <form.Subscribe selector={(s) => s.isSubmitting}>
        {(saving) => (
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? "Saving..." : "Save details"}
            </Button>
          </DialogFooter>
        )}
      </form.Subscribe>
    </form>
  );
}
