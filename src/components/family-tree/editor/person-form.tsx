"use client";

import { useId, useRef, useState, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useReturnFocus } from "@/hooks/use-return-focus";
import { ACTION_FALLBACK_MESSAGE } from "@/lib/action-result";
import { savePerson } from "@/lib/family-tree/actions";
import { personFormSchema, type PersonFormValues } from "@/lib/family-tree/person-schema";
import { isPrivateBirthday } from "@/lib/family-tree/dates";
import { fieldErrorMessage, useZodForm } from "@/lib/form-utils";
import { ParentPicker, type PersonOption } from "./parent-picker";
import { UnsavedChanges, type LeaveGuard } from "./unsaved-changes";

interface PersonFormProps {
  /** null when adding someone. */
  id: string | null;
  version: string | null;
  /** Set when adding someone as this person's parent. */
  parentOf?: string;
  initial: PersonFormValues;
  options: PersonOption[];
  guardRef: RefObject<LeaveGuard | null>;
  onCancel: () => void;
  onSaved: (id: string) => void;
}

type TextKey = {
  [K in keyof PersonFormValues]: PersonFormValues[K] extends string ? K : never;
}[keyof PersonFormValues];

export function PersonForm({
  id,
  version,
  parentOf,
  initial,
  options,
  guardRef,
  onCancel,
  onSaved,
}: PersonFormProps) {
  const router = useRouter();
  const [refusal, setRefusal] = useState<{ message: string; stale?: boolean; signedOut?: boolean } | null>(null);
  /** Something unlikely in what was typed, to confirm before it is saved. */
  const [doubt, setDoubt] = useState<string | null>(null);
  const confirmed = useRef(false);
  const uid = useId();
  const fieldId = (name: string) => `${uid}-${name}`;
  const formRef = useRef<HTMLFormElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useReturnFocus(saveRef);

  const form = useZodForm({
    defaultValues: initial,
    schema: personFormSchema,
    onSubmit: async ({ value }) => {
      setRefusal(null);
      const sure = confirmed.current;
      confirmed.current = false;
      try {
        const result = await savePerson({
          id,
          version,
          parentOf: parentOf ?? null,
          values: value,
          confirmed: sure,
        });
        if (!result.ok) {
          if (result.unlikely) setDoubt(result.message);
          else setRefusal(result);
          return;
        }
        if (!result.changed) toast.info("Nothing to save: no details changed");
        else toast.success(id ? "Changes saved" : `${value.name.trim()} added`);
        form.reset();
        onSaved(result.id);
      } catch {
        setRefusal({ message: ACTION_FALLBACK_MESSAGE });
      }
    },
    // After the errors have rendered, move to the first one.
    onSubmitInvalid: () => {
      setTimeout(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
    },
  });

  type Meta = { isBlurred: boolean; errors: unknown[] };
  const errorOf = (meta: Meta) =>
    meta.isBlurred || form.state.submissionAttempts > 0 ? fieldErrorMessage(meta.errors) : undefined;

  const text = (name: TextKey, label: string, placeholder?: string) => (
    <form.Field name={name}>
      {(field) => (
        <Input
          id={fieldId(name)}
          name={name}
          label={label}
          placeholder={placeholder}
          value={field.state.value}
          onChange={(e) => field.handleChange(e.target.value)}
          onBlur={field.handleBlur}
          error={errorOf(field.state.meta)}
        />
      )}
    </form.Field>
  );

  const parent = (name: "parentA" | "parentB", label: string) => (
    <form.Field name={name}>
      {(field) => (
        <ParentPicker
          id={fieldId(name)}
          label={label}
          value={field.state.value}
          options={options}
          onChange={field.handleChange}
          error={errorOf(field.state.meta)}
        />
      )}
    </form.Field>
  );

  /** Moves to a box that was just added, once it is there. */
  const focusSoon = (name: string) => {
    setTimeout(() => document.getElementById(fieldId(name))?.focus());
  };

  const discard = () => {
    form.reset();
    setRefusal(null);
  };

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void form.handleSubmit();
      }}
      className="space-y-5"
    >
      <Group title="Name">
        {text("name", "Name")}
        {text("birthName", "Name at birth, if different")}
        {text("nickname", "Nickname")}
        <form.Field name="sex">
          {(field) => (
            <div>
              <Label htmlFor={fieldId("sex")} className="mb-1.5 block text-xs font-normal text-muted-foreground">
                Sex
              </Label>
              <Select
                value={field.state.value}
                onValueChange={(v) => field.handleChange(v as PersonFormValues["sex"])}
              >
                <SelectTrigger id={fieldId("sex")} className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="F">Female</SelectItem>
                  <SelectItem value="M">Male</SelectItem>
                  <SelectItem value="?">Not recorded</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </form.Field>
      </Group>

      <Group title="Family">
        {parentOf ? null : (
          <>
            {parent("parentA", "Parent")}
            {parent("parentB", "Other parent")}
          </>
        )}
        {text("spouse", "Spouse or partner")}
        {text("marriage", "Marriage", "22 April 2010, Collin County, Texas")}
      </Group>

      <Group title="Life">
        <div>
          {text("birth", "Born", "7 June 1931, or about 1984")}
          <form.Subscribe selector={(s) => isPrivateBirthday(s.values.birth, s.values.death, s.values.living)}>
            {(exact) =>
              exact && (
                <p className="mt-1 text-xs text-muted-foreground">
                  This page is public. If they are living, the year alone is safer.
                </p>
              )
            }
          </form.Subscribe>
        </div>
        {text("birthPlace", "Birthplace")}
        {text("death", "Died")}
        {text("deathPlace", "Place of death")}
        {text("burial", "Buried")}
        {text("occupation", "Occupation")}
        <form.Field name="living">
          {(field) => (
            <div className="@lg:col-span-2">
              <div className="flex items-center gap-2.5">
                <Switch
                  id={fieldId("living")}
                  checked={field.state.value}
                  onCheckedChange={field.handleChange}
                  aria-describedby={fieldId("living-hint")}
                />
                <Label htmlFor={fieldId("living")}>Living</Label>
              </div>
              <p id={fieldId("living-hint")} className="mt-1.5 text-xs text-muted-foreground">
                Not shown on the public page. It reminds you here to keep a living person&apos;s
                birth date to the year.
              </p>
            </div>
          )}
        </form.Field>
      </Group>

      <Group title="Records">
        <form.Field name="evidence">
          {(field) => (
            <Area
              id={fieldId("evidence")}
              name="evidence"
              label="What the records show"
              value={field.state.value}
              onChange={field.handleChange}
              onBlur={field.handleBlur}
              error={errorOf(field.state.meta)}
            />
          )}
        </form.Field>

        <form.Field name="notes" mode="array">
          {(notes) => (
            <div className="space-y-3 @lg:col-span-2">
              {notes.state.value.map((_, i) => (
                <div key={i} className="flex items-start gap-2">
                  <form.Field name={`notes[${i}]`}>
                    {(field) => (
                      <Area
                        id={fieldId(`note-${i}`)}
                        name={`note-${i}`}
                        label={`Note ${i + 1}`}
                        value={field.state.value}
                        onChange={field.handleChange}
                        onBlur={field.handleBlur}
                        error={errorOf(field.state.meta)}
                      />
                    )}
                  </form.Field>
                  <Remove label={`Remove note ${i + 1}`} onClick={() => notes.removeValue(i)} />
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const added = notes.state.value.length;
                  notes.pushValue("");
                  focusSoon(`note-${added}`);
                }}
              >
                <Plus className="size-4" />
                Add note
              </Button>
            </div>
          )}
        </form.Field>
      </Group>

      <Group title="Sources">
        <form.Field name="sources" mode="array">
          {(sources) => (
            <div className="space-y-4 @lg:col-span-2">
              {sources.state.value.map((_, i) => (
                <div key={i} className="flex items-start gap-2 rounded-lg border border-border p-4">
                  <div className="grid min-w-0 flex-1 gap-4 @lg:grid-cols-2">
                    {(
                      [
                        ["label", `Source ${i + 1} title`],
                        ["url", "Web address"],
                      ] as const
                    ).map(([key, label]) => (
                      <form.Field key={key} name={`sources[${i}].${key}`}>
                        {(field) => (
                          <Input
                            id={fieldId(`source-${i}-${key}`)}
                            name={`source-${i}-${key}`}
                            label={label}
                            type={key === "url" ? "url" : "text"}
                            placeholder={key === "url" ? "https://" : undefined}
                            value={field.state.value}
                            onChange={(e) => field.handleChange(e.target.value)}
                            onBlur={field.handleBlur}
                            error={errorOf(field.state.meta)}
                          />
                        )}
                      </form.Field>
                    ))}
                    <form.Field name={`sources[${i}].detail`}>
                      {(field) => (
                        <Area
                          id={fieldId(`source-${i}-detail`)}
                          name={`source-${i}-detail`}
                          label="What it says"
                          value={field.state.value}
                          onChange={field.handleChange}
                          onBlur={field.handleBlur}
                          error={errorOf(field.state.meta)}
                        />
                      )}
                    </form.Field>
                  </div>
                  <Remove label={`Remove source ${i + 1}`} onClick={() => sources.removeValue(i)} />
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const added = sources.state.value.length;
                  sources.pushValue({ label: "", url: "", detail: "" });
                  focusSoon(`source-${added}-label`);
                }}
              >
                <Plus className="size-4" />
                Add source
              </Button>
            </div>
          )}
        </form.Field>
      </Group>

      {refusal && (
        <div ref={(el) => el?.scrollIntoView({ block: "center" })}>
          <Alert variant="destructive">
            <AlertDescription>
              {refusal.message}
              {refusal.signedOut && (
                <Button asChild variant="outline" size="sm" className="mt-2 text-foreground">
                  <a href="/login" target="_blank">Sign in</a>
                </Button>
              )}
              {refusal.stale && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-2 text-foreground"
                  onClick={() => {
                    discard();
                    // The new copy comes with a new version, which starts the form again.
                    router.refresh();
                  }}
                >
                  Load the latest
                </Button>
              )}
            </AlertDescription>
          </Alert>
        </div>
      )}

      {/* Always in reach: on a phone the form is several screens long. */}
      <div className="sticky bottom-0 z-10 flex gap-3 border-t border-border bg-card py-3">
        <form.Subscribe selector={(s) => s.isSubmitting}>
          {(saving) => (
            <Button ref={saveRef} type="submit" disabled={saving}>
              {saving ? "Saving…" : id ? "Save changes" : "Add to tree"}
            </Button>
          )}
        </form.Subscribe>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            discard();
            onCancel();
          }}
        >
          Cancel
        </Button>
      </div>

      <AlertDialog open={doubt !== null} onOpenChange={(open) => !open && setDoubt(null)}>
        <AlertDialogContent {...returnFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>Is this right?</AlertDialogTitle>
            <AlertDialogDescription>{doubt}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Go back</AlertDialogCancel>
            <AlertDialogAction
              className="bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={() => {
                confirmed.current = true;
                void form.handleSubmit();
              }}
            >
              Save anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <form.Subscribe selector={(s) => !s.isDefaultValue}>
        {(unsaved) => <UnsavedChanges active={unsaved} guardRef={guardRef} onDiscard={discard} />}
      </form.Subscribe>
    </form>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-xl border border-border bg-card p-4">
      <legend className="sr-only">{title}</legend>
      <p aria-hidden className="mb-4 text-xs font-semibold uppercase tracking-[3px] text-primary">
        {title}
      </p>
      <div className="grid gap-4 @lg:grid-cols-2">{children}</div>
    </fieldset>
  );
}

function Area({
  id,
  name,
  label,
  value,
  error,
  onChange,
  onBlur,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  onBlur: () => void;
}) {
  return (
    <div className="min-w-0 flex-1 @lg:col-span-2">
      <Label htmlFor={id} className="mb-1.5 block text-xs font-normal text-muted-foreground">
        {label}
      </Label>
      <Textarea
        id={id}
        name={name}
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function Remove({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" size="icon" aria-label={label} onClick={onClick} className="mt-5 shrink-0">
      <X className="size-4" />
    </Button>
  );
}
