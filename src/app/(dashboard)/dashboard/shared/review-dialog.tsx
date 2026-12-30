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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ACTION_FALLBACK_MESSAGE, actionErrorMessage } from "@/lib/action-result";
import { fieldErrorMessage, useZodForm } from "@/lib/form-utils";
import { approveShared } from "@/lib/shared-actions";
import { reviewSchema } from "@/lib/shared-item";
import { cn } from "@/lib/utils";
import { PeopleField } from "../photos/people-field";
import type { SharedCardItem } from "./shared-card";

interface ReviewDialogProps {
  item: SharedCardItem;
  albums: { id: string; title: string }[];
  people: PersonOption[];
  disabled: boolean;
}

/** The card is about to leave the list, and the button that had the focus with it. */
export const focusTop = () => document.getElementById("shared-top")?.focus();

/** The owner puts the words right, says where it goes, and approves it. */
export function ReviewDialog({ item, albums, people, disabled }: ReviewDialogProps) {
  const [open, setOpen] = useState(false);
  const approved = useRef(false);
  const live = item.state === "live";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button disabled={disabled} aria-label={live ? `Edit the memory from ${item.name}` : `Review what ${item.name} sent`}>
          {live ? "Edit" : "Review"}
        </Button>
      </DialogTrigger>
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
        <ReviewForm
          item={item}
          albums={albums}
          people={people}
          onClose={(saved) => {
            approved.current = saved && !live;
            setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

const CHANGED = "This changed while you had it open. Look at the photos again, then approve.";
const LABEL = "text-xs font-normal text-muted-foreground";
const FIELDS = ["name", "memory", "caption", "people", "date", "place"] as const;

function ReviewForm({
  item,
  albums,
  people,
  onClose,
}: Omit<ReviewDialogProps, "disabled"> & { onClose: (saved: boolean) => void }) {
  const router = useRouter();
  const live = item.state === "live";
  const hasPhotos = item.photoIds.length > 0;
  const fieldId = (name: string) => `shared-${name}-${item.id}`;

  const form = useZodForm({
    defaultValues: item.review,
    schema: reviewSchema,
    onSubmit: async ({ value }) => {
      if (!value.memory.trim() && value.leftOut.length === item.photoIds.length) {
        toast.error(
          live
            ? "The memory is empty. Write something, or take it down instead."
            : "There is nothing left to show. Keep a photo, or decline it instead.",
        );
        return;
      }
      try {
        const result = await approveShared(item.id, value, item.photoIds);
        if (!result.ok) {
          // The new photos join the ones above, and what was typed stays.
          const changed = result.error === "CONCURRENT_CHANGE";
          if (changed) router.refresh();
          toast.error(changed ? CHANGED : actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
          return;
        }
        toast.success(live ? "Saved" : "Approved. It’s on the site now.");
        onClose(true);
        router.refresh();
      } catch {
        toast.error(ACTION_FALLBACK_MESSAGE);
      }
    },
    onSubmitInvalid: () => {
      const first = FIELDS.find((name) => form.state.fieldMeta[name]?.errors.length);
      if (first) document.getElementById(fieldId(first))?.focus();
    },
  });
  const saving = useSelector(form.store, (s) => s.isSubmitting);

  const input = (name: "name" | "date" | "place", label: string, placeholder?: string) => (
    <form.Field name={name}>
      {(field) => (
        <Input
          id={fieldId(name)}
          label={label}
          placeholder={placeholder}
          value={field.state.value}
          onChange={(e) => field.handleChange(e.target.value)}
          onBlur={field.handleBlur}
          error={fieldErrorMessage(field.state.meta.errors)}
        />
      )}
    </form.Field>
  );
  const textarea = (name: "memory" | "caption", label: string, rows: number) => (
    <form.Field name={name}>
      {(field) => {
        const error = fieldErrorMessage(field.state.meta.errors);
        return (
          <div className="space-y-1.5">
            <Label htmlFor={fieldId(name)} className={LABEL}>
              {label}
            </Label>
            <Textarea
              id={fieldId(name)}
              rows={rows}
              value={field.state.value}
              onChange={(e) => field.handleChange(e.target.value)}
              onBlur={field.handleBlur}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${fieldId(name)}-error` : undefined}
            />
            {error && (
              <p id={`${fieldId(name)}-error`} className="text-xs text-destructive">
                {error}
              </p>
            )}
          </div>
        );
      }}
    </form.Field>
  );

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
        <DialogTitle>{live ? "Edit memory" : `From ${item.name}`}</DialogTitle>
        <DialogDescription>
          {live ? "Changes show on the site when you save." : "Put anything right, then approve it. It appears on the site at once."}
        </DialogDescription>
      </DialogHeader>

      {hasPhotos && (
        <form.Field name="leftOut">
          {(field) => (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {item.photoIds.map((photoId, i) => {
                const out = field.state.value.includes(photoId);
                return (
                  <li key={photoId}>
                    <Image
                      src={`/api/images/${photoId}?size=thumbnail`}
                      alt={`Photo ${i + 1}`}
                      width={400}
                      height={400}
                      unoptimized
                      className={cn("aspect-square w-full rounded-md bg-muted object-contain", out && "opacity-30")}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="mt-1 w-full"
                      aria-pressed={out}
                      aria-label={`Leave out photo ${i + 1}`}
                      onClick={() =>
                        field.handleChange(out ? field.state.value.filter((p) => p !== photoId) : [...field.state.value, photoId])
                      }
                    >
                      {out ? "Left out" : "Leave out"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </form.Field>
      )}

      {input("name", "Shared by")}
      {(!hasPhotos || item.memory) && textarea("memory", "Memory", 6)}
      {hasPhotos && (
        <>
          {textarea("caption", "Photo caption", 2)}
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
        </>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {input("date", "When", "about 1985, Summer 1992")}
        {input("place", "Where", "Corpus Christi, Texas")}
      </div>

      <form.Field name="goesTo">
        {(field) => (
          <div className="space-y-1.5">
            <Label htmlFor={fieldId("goesTo")} className={LABEL}>
              Show it in
            </Label>
            <Select value={field.state.value} onValueChange={field.handleChange}>
              <SelectTrigger id={fieldId("goesTo")} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="memorial">In Memory page</SelectItem>
                <SelectItem value="photos">Photos page</SelectItem>
                {hasPhotos &&
                  albums.map((album) => (
                    <SelectItem key={album.id} value={album.id}>
                      Album: {album.title}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            {hasPhotos && item.memory && !["memorial", "photos"].includes(field.state.value) && (
              <p className="text-xs text-muted-foreground">
                The photos go in the album. The memory shows on the Photos page.
              </p>
            )}
          </div>
        )}
      </form.Field>

      <DialogFooter className="gap-2">
        <Button type="button" variant="ghost" onClick={() => onClose(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {live ? (saving ? "Saving..." : "Save") : saving ? "Approving..." : "Approve"}
        </Button>
      </DialogFooter>
    </form>
  );
}
