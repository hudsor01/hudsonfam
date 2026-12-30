"use client";

import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type AlbumOption = { id: string; title: string };

interface GoesToProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Leave out when there are no photos to put in one. */
  albums?: AlbumOption[];
}

/** Where on the site something goes once it is approved. */
export function GoesTo({ id, value, onChange, albums = [] }: GoesToProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs font-normal text-muted-foreground">
        Show it in
      </Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="memorial">In Memory page</SelectItem>
          <SelectItem value="photos">Photos page</SelectItem>
          {albums.map((album) => (
            <SelectItem key={album.id} value={album.id}>
              Album: {album.title}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
