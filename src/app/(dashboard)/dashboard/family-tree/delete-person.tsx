"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ACTION_FALLBACK_MESSAGE } from "@/lib/action-result";
import { deletePerson } from "@/lib/family-tree/actions";

interface DeletePersonProps {
  id: string;
  name: string;
  /** Why they can't be deleted as the tree stands; null when they can. */
  problem: string | null;
}

export function DeletePerson({ id, name, problem }: DeletePersonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setLoading(true);
    setError(null);
    try {
      const result = await deletePerson(id);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast.success(`${name} deleted`);
      router.push("/dashboard/family-tree");
    } catch {
      setError(ACTION_FALLBACK_MESSAGE);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (loading) return; // no closing mid-request
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="destructive" size="sm">
          <Trash2 className="size-4" />
          Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {problem ? `${name} can't be deleted yet` : `Delete ${name}?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {problem ??
              "They leave the public tree right away. You can undo this under Recent changes."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>{problem ? "Close" : "Cancel"}</AlertDialogCancel>
          {!problem && (
            <AlertDialogAction
              disabled={loading}
              onClick={(e) => {
                e.preventDefault(); // stay open until the server answers
                void handleDelete();
              }}
            >
              {loading ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
