import { useCallback, useEffect, useState } from "react";
import { productivityApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Paperclip, MessageSquarePlus, FileText } from "lucide-react";
import { toast } from "sonner";

interface RecordNotesPanelProps {
  entityType: string;
  entityId: string;
}

export function RecordNotesPanel({ entityType, entityId }: RecordNotesPanelProps) {
  const [notes, setNotes] = useState<any[]>([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [kind, setKind] = useState<"NOTE" | "ATTACHMENT">("NOTE");
  const [saving, setSaving] = useState(false);

  const loadNotes = useCallback(async () => {
    try {
      const list = await productivityApi.listNotes(entityType, entityId);
      setNotes(list);
    } catch {
      setNotes([]);
    }
  }, [entityType, entityId]);

  useEffect(() => {
    if (entityId) loadNotes();
  }, [entityId, loadNotes]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setSaving(true);
    try {
      await productivityApi.addNote({
        entity_type: entityType,
        entity_id: entityId,
        entry_kind: kind,
        title: title.trim() || (kind === "ATTACHMENT" ? "Attached Document" : "Internal Note"),
        content_or_data: content.trim(),
      });
      setTitle("");
      setContent("");
      toast.success(kind === "ATTACHMENT" ? "Attachment saved" : "Internal note added");
      loadNotes();
    } catch (err: any) {
      toast.error(err.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 200 * 1024) {
      toast.error("Attachment max size is 200 KB");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setKind("ATTACHMENT");
      setTitle(file.name);
      setContent(String(reader.result || ""));
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-3 border rounded-xl p-3 bg-muted/20">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
          <MessageSquarePlus className="h-3.5 w-3.5" />
          Internal Notes & Attachments ({notes.length})
        </span>
        <label className="text-xs text-primary cursor-pointer flex items-center gap-1 hover:underline">
          <Paperclip className="h-3.5 w-3.5" />
          Attach File
          <input type="file" className="hidden" onChange={handleFileUpload} />
        </label>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2">
        <div className="flex gap-2">
          <Input
            placeholder="Title / Reference"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-8 text-xs"
          />
          <Button type="submit" size="sm" className="h-8 text-xs" disabled={saving || !content.trim()}>
            {kind === "ATTACHMENT" ? "Save File" : "Add Note"}
          </Button>
        </div>
        <Input
          placeholder="Write internal comment, follow-up reminder, or paste document URL..."
          value={content.startsWith("data:") ? "[File ready to attach]" : content}
          onChange={(e) => {
            setKind("NOTE");
            setContent(e.target.value);
          }}
          className="h-8 text-xs"
        />
      </form>

      <div className="space-y-1.5 max-h-40 overflow-y-auto">
        {notes.map((n) => (
          <div key={n.id} className="p-2 rounded-lg bg-background border text-xs flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Badge variant="outline" className="text-[10px]">
                  {n.entry_kind}
                </Badge>
                <span className="font-medium truncate">{n.title || "Note"}</span>
                <span className="text-[10px] text-muted-foreground">{n.created_by}</span>
              </div>
              {String(n.content_or_data || "").startsWith("data:") ? (
                <a
                  href={n.content_or_data}
                  download={n.title || "attachment"}
                  className="inline-flex items-center gap-1 text-primary hover:underline mt-1"
                >
                  <FileText className="h-3 w-3" /> Download Attachment
                </a>
              ) : (
                <p className="text-muted-foreground mt-0.5 break-all">{n.content_or_data}</p>
              )}
            </div>
            <span className="text-[10px] text-muted-foreground shrink-0">
              {String(n.created_at || "").slice(0, 10)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
