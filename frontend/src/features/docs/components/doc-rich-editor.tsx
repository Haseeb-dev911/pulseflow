"use client";

import * as React from "react";
import { Color } from "@tiptap/extension-color";
import { CharacterCount } from "@tiptap/extension-character-count";
import { Highlight } from "@tiptap/extension-highlight";
import { Image } from "@tiptap/extension-image";
import { Link } from "@tiptap/extension-link";
import { Placeholder } from "@tiptap/extension-placeholder";
import { Table } from "@tiptap/extension-table";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableRow } from "@tiptap/extension-table-row";
import { TaskItem } from "@tiptap/extension-task-item";
import { TaskList } from "@tiptap/extension-task-list";
import { TextStyle } from "@tiptap/extension-text-style";
import { Underline } from "@tiptap/extension-underline";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import {
  Bold,
  CheckSquare,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Palette,
  Quote,
  Redo2,
  Strikethrough,
  Table2,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface SlashCommandItem {
  id: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords: string[];
  action: (editor: Editor, triggerUpload: () => void) => void;
}

const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: "h1",
    label: "Heading 1",
    description: "Large section heading",
    icon: Heading1,
    keywords: ["h1", "heading", "title"],
    action: (ed) => ed.chain().focus().toggleHeading({ level: 1 }).run(),
  },
  {
    id: "h2",
    label: "Heading 2",
    description: "Medium subsection heading",
    icon: Heading2,
    keywords: ["h2", "heading", "subtitle"],
    action: (ed) => ed.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    id: "h3",
    label: "Heading 3",
    description: "Small group heading",
    icon: Heading3,
    keywords: ["h3", "heading"],
    action: (ed) => ed.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    id: "checklist",
    label: "Checklist",
    description: "Track action items with checkboxes",
    icon: CheckSquare,
    keywords: ["todo", "checklist", "task"],
    action: (ed) => ed.chain().focus().toggleTaskList().run(),
  },
  {
    id: "bullet",
    label: "Bullet List",
    description: "Simple unordered list",
    icon: List,
    keywords: ["ul", "bullet", "list"],
    action: (ed) => ed.chain().focus().toggleBulletList().run(),
  },
  {
    id: "numbered",
    label: "Numbered List",
    description: "Sequential ordered steps",
    icon: ListOrdered,
    keywords: ["ol", "numbered", "steps"],
    action: (ed) => ed.chain().focus().toggleOrderedList().run(),
  },
  {
    id: "quote",
    label: "Blockquote",
    description: "Callout or quoted excerpt",
    icon: Quote,
    keywords: ["quote", "callout"],
    action: (ed) => ed.chain().focus().toggleBlockquote().run(),
  },
  {
    id: "code",
    label: "Code Block",
    description: "Preformatted technical snippet",
    icon: Code2,
    keywords: ["code", "snippet", "pre"],
    action: (ed) => ed.chain().focus().toggleCodeBlock().run(),
  },
  {
    id: "table",
    label: "Table (3x3)",
    description: "Insert a structured grid",
    icon: Table2,
    keywords: ["table", "grid"],
    action: (ed) =>
      ed
        .chain()
        .focus()
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run(),
  },
  {
    id: "divider",
    label: "Divider",
    description: "Visual horizontal separator",
    icon: Minus,
    keywords: ["hr", "divider", "line"],
    action: (ed) => ed.chain().focus().setHorizontalRule().run(),
  },
  {
    id: "image",
    label: "Upload Image",
    description: "Upload PNG, JPEG, or WebP via Cloudinary",
    icon: ImagePlus,
    keywords: ["image", "photo", "upload", "cloudinary"],
    action: (_ed, triggerUpload) => triggerUpload(),
  },
];

const TEXT_COLORS = [
  { label: "Default", value: "" },
  { label: "Indigo", value: "#4f46e5" },
  { label: "Emerald", value: "#059669" },
  { label: "Amber", value: "#d97706" },
  { label: "Rose", value: "#e11d48" },
  { label: "Slate", value: "#64748b" },
];

const HIGHLIGHT_COLORS = [
  { label: "None", value: "" },
  { label: "Sunbeam", value: "#fef08a" },
  { label: "Mint", value: "#bbf7d0" },
  { label: "Sky", value: "#bae6fd" },
  { label: "Lavender", value: "#e9d5ff" },
  { label: "Peach", value: "#fed7aa" },
];

export interface DocRichEditorProps {
  docId: string;
  initialContent: string;
  remoteContent?: { html: string; seq: number } | null;
  editable: boolean;
  onChange: (html: string) => void;
  onUploadImage: (file: File) => Promise<string>;
}

export function DocRichEditor({
  docId,
  initialContent,
  remoteContent,
  editable,
  onChange,
  onUploadImage,
}: DocRichEditorProps) {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const isApplyingExternalRef = React.useRef(false);
  const [linkUrl, setLinkUrl] = React.useState("");
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [isUploadingImage, setIsUploadingImage] = React.useState(false);

  const [slashState, setSlashState] = React.useState<{
    open: boolean;
    query: string;
    from: number;
    to: number;
    selectedIndex: number;
  }>({
    open: false,
    query: "",
    from: 0,
    to: 0,
    selectedIndex: 0,
  });

  const filteredSlashCommands = React.useMemo(() => {
    if (!slashState.query) return SLASH_COMMANDS;
    const q = slashState.query.toLowerCase();
    return SLASH_COMMANDS.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.keywords.some((k) => k.includes(q))
    );
  }, [slashState.query]);

  const editor = useEditor({
    immediatelyRender: false,
    editable,
    extensions: [
      StarterKit.configure({
        link: false,
        underline: false,
      }),
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      Image.configure({ inline: false, allowBase64: false }),
      Link.configure({ openOnClick: false, autolink: true }),
      Placeholder.configure({
        placeholder: "Write something, or type / to insert headings, checklists, tables, or images…",
      }),
      CharacterCount,
    ],
    content: initialContent || "<p></p>",
    onUpdate: ({ editor: currentEditor }) => {
      if (isApplyingExternalRef.current) return;

      const html = currentEditor.getHTML();
      onChange(html);

      // Detect slash command trigger right before cursor
      const { selection } = currentEditor.state;
      if (selection.empty) {
        const $pos = selection.$from;
        const textBefore = $pos.parent.textBetween(
          0,
          $pos.parentOffset,
          undefined,
          "\ufffc"
        );
        const match = textBefore.match(/(?:^|\s)\/([a-zA-Z0-9]*)$/);
        if (match) {
          const slashTokenLen = match[1].length + 1;
          const to = selection.from;
          const from = to - slashTokenLen;
          setSlashState((prev) => ({
            open: true,
            query: match[1],
            from,
            to,
            selectedIndex: prev.open ? prev.selectedIndex : 0,
          }));
          return;
        }
      }
      setSlashState((prev) => (prev.open ? { ...prev, open: false } : prev));
    },
  });

  // Sync editability if permissions change
  React.useEffect(() => {
    if (editor && editor.isEditable !== editable) {
      editor.setEditable(editable);
    }
  }, [editor, editable]);

  // Reset editor content cleanly when switching documents
  const loadedDocIdRef = React.useRef<string>(docId);
  React.useEffect(() => {
    if (!editor) return;
    if (loadedDocIdRef.current !== docId) {
      loadedDocIdRef.current = docId;
      isApplyingExternalRef.current = true;
      editor.commands.setContent(initialContent || "<p></p>", {
        emitUpdate: false,
      });
      isApplyingExternalRef.current = false;
      setSlashState((prev) => ({ ...prev, open: false }));
    }
  }, [docId, initialContent, editor]);

  // Apply remote real-time sync updates from Socket.IO
  const lastRemoteSeqRef = React.useRef<number>(0);
  React.useEffect(() => {
    if (!editor || !remoteContent) return;
    if (remoteContent.seq <= lastRemoteSeqRef.current) return;
    lastRemoteSeqRef.current = remoteContent.seq;

    if (remoteContent.html === editor.getHTML()) return;
    isApplyingExternalRef.current = true;
    editor.commands.setContent(remoteContent.html || "<p></p>", {
      emitUpdate: false,
    });
    isApplyingExternalRef.current = false;
  }, [editor, remoteContent]);

  const triggerImageUpload = React.useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const executeSlashCommand = React.useCallback(
    (cmd: SlashCommandItem) => {
      if (!editor) return;
      editor
        .chain()
        .focus()
        .deleteRange({ from: slashState.from, to: slashState.to })
        .run();
      setSlashState((prev) => ({ ...prev, open: false }));
      cmd.action(editor, triggerImageUpload);
    },
    [editor, slashState.from, slashState.to, triggerImageUpload]
  );

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!slashState.open || filteredSlashCommands.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSlashState((prev) => ({
        ...prev,
        selectedIndex:
          (prev.selectedIndex + 1) % filteredSlashCommands.length,
      }));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSlashState((prev) => ({
        ...prev,
        selectedIndex:
          (prev.selectedIndex - 1 + filteredSlashCommands.length) %
          filteredSlashCommands.length,
      }));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target =
        filteredSlashCommands[slashState.selectedIndex] ??
        filteredSlashCommands[0];
      if (target) executeSlashCommand(target);
    } else if (event.key === "Escape") {
      setSlashState((prev) => ({ ...prev, open: false }));
    }
  };

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !editor) return;

    setIsUploadingImage(true);
    try {
      const imageUrl = await onUploadImage(file);
      editor.chain().focus().setImage({ src: imageUrl, alt: file.name }).run();
      toast.success("Image uploaded and embedded.");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not upload that image."
      );
    } finally {
      setIsUploadingImage(false);
    }
  };

  const applyLink = () => {
    if (!editor) return;
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setLinkOpen(false);
      return;
    }
    const safeUrl = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({ href: safeUrl })
      .run();
    setLinkUrl("");
    setLinkOpen(false);
  };

  if (!editor) {
    return (
      <div className="min-h-[380px] animate-pulse rounded-xl border border-border bg-muted/20 p-6" />
    );
  }

  const wordCount = editor.storage.characterCount?.words?.() ?? 0;
  const charCount = editor.storage.characterCount?.characters?.() ?? 0;

  return (
    <div
      className="flex flex-col rounded-xl border border-border bg-card shadow-xs"
      onKeyDown={handleKeyDown}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleFileChange}
      />

      {editable && (
        <div className="flex flex-wrap items-center gap-0.5 border-b border-border bg-muted/30 px-2.5 py-1.5">
          <ToolbarButton
            active={editor.isActive("heading", { level: 1 })}
            onClick={() =>
              editor.chain().focus().toggleHeading({ level: 1 }).run()
            }
            title="Heading 1"
          >
            <Heading1 className="size-3.5" />
          </ToolbarButton>
          <ToolbarButton
            active={editor.isActive("heading", { level: 2 })}
            onClick={() =>
              editor.chain().focus().toggleHeading({ level: 2 }).run()
            }
            title="Heading 2"
          >
            <Heading2 className="size-3.5" />
          </ToolbarButton>
          <ToolbarButton
            active={editor.isActive("heading", { level: 3 })}
            onClick={() =>
              editor.chain().focus().toggleHeading({ level: 3 }).run()
            }
            title="Heading 3"
          >
            <Heading3 className="size-3.5" />
          </ToolbarButton>

          <DividerBar />

          <ToolbarButton
            active={editor.isActive("bold")}
            onClick={() => editor.chain().focus().toggleBold().run()}
            title="Bold (Ctrl+B)"
          >
            <Bold className="size-3.5" />
          </ToolbarButton>
          <ToolbarButton
            active={editor.isActive("italic")}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            title="Italic (Ctrl+I)"
          >
            <Italic className="size-3.5" />
          </ToolbarButton>
          <ToolbarButton
            active={editor.isActive("underline")}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            title="Underline (Ctrl+U)"
          >
            <UnderlineIcon className="size-3.5" />
          </ToolbarButton>
          <ToolbarButton
            active={editor.isActive("strike")}
            onClick={() => editor.chain().focus().toggleStrike().run()}
            title="Strikethrough"
          >
            <Strikethrough className="size-3.5" />
          </ToolbarButton>

          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="h-7 w-7"
                title="Text color"
              >
                <Palette className="size-3.5" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-44 p-2">
              <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                Text Color
              </p>
              <div className="grid grid-cols-3 gap-1">
                {TEXT_COLORS.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => {
                      if (!c.value) {
                        editor.chain().focus().unsetColor().run();
                      } else {
                        editor.chain().focus().setColor(c.value).run();
                      }
                    }}
                    className="flex items-center gap-1.5 rounded px-1.5 py-1 text-[11px] hover:bg-muted"
                  >
                    <span
                      className="size-3 rounded-full border border-border"
                      style={{ backgroundColor: c.value || "currentColor" }}
                    />
                    <span className="truncate">{c.label}</span>
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>

          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant={editor.isActive("highlight") ? "secondary" : "ghost"}
                size="icon-xs"
                className="h-7 w-7"
                title="Highlight"
              >
                <Highlighter className="size-3.5" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-44 p-2">
              <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                Highlight
              </p>
              <div className="grid grid-cols-3 gap-1">
                {HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => {
                      if (!c.value) {
                        editor.chain().focus().unsetHighlight().run();
                      } else {
                        editor
                          .chain()
                          .focus()
                          .toggleHighlight({ color: c.value })
                          .run();
                      }
                    }}
                    className="flex items-center gap-1.5 rounded px-1.5 py-1 text-[11px] hover:bg-muted"
                  >
                    <span
                      className="size-3 rounded-sm border border-border"
                      style={{ backgroundColor: c.value || "transparent" }}
                    />
                    <span className="truncate">{c.label}</span>
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>

          <DividerBar />

          <ToolbarButton
            active={editor.isActive("bulletList")}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            title="Bullet List"
          >
            <List className="size-3.5" />
          </ToolbarButton>
          <ToolbarButton
            active={editor.isActive("orderedList")}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            title="Ordered List"
          >
            <ListOrdered className="size-3.5" />
          </ToolbarButton>
          <ToolbarButton
            active={editor.isActive("taskList")}
            onClick={() => editor.chain().focus().toggleTaskList().run()}
            title="Checklist"
          >
            <CheckSquare className="size-3.5" />
          </ToolbarButton>

          <DividerBar />

          <ToolbarButton
            active={editor.isActive("blockquote")}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            title="Blockquote"
          >
            <Quote className="size-3.5" />
          </ToolbarButton>
          <ToolbarButton
            active={editor.isActive("codeBlock")}
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            title="Code Block"
          >
            <Code2 className="size-3.5" />
          </ToolbarButton>
          <ToolbarButton
            active={false}
            onClick={() => editor.chain().focus().setHorizontalRule().run()}
            title="Divider"
          >
            <Minus className="size-3.5" />
          </ToolbarButton>

          <Popover open={linkOpen} onOpenChange={setLinkOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant={editor.isActive("link") ? "secondary" : "ghost"}
                size="icon-xs"
                className="h-7 w-7"
                title="Insert Link"
                onClick={() =>
                  setLinkUrl(
                    (editor.getAttributes("link").href as string) || ""
                  )
                }
              >
                <Link2 className="size-3.5" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64 space-y-2 p-2.5">
              <p className="text-xs font-medium">Insert or Edit Link</p>
              <Input
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://example.com"
                className="h-8 text-xs"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applyLink();
                  }
                }}
              />
              <div className="flex justify-end gap-1.5">
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    editor.chain().focus().unsetLink().run();
                    setLinkOpen(false);
                  }}
                >
                  Remove
                </Button>
                <Button type="button" size="xs" onClick={applyLink}>
                  Apply
                </Button>
              </div>
            </PopoverContent>
          </Popover>

          <ToolbarButton
            active={editor.isActive("table")}
            onClick={() =>
              editor
                .chain()
                .focus()
                .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                .run()
            }
            title="Insert Table"
          >
            <Table2 className="size-3.5" />
          </ToolbarButton>

          <ToolbarButton
            active={false}
            disabled={isUploadingImage}
            onClick={triggerImageUpload}
            title="Upload Image (Cloudinary)"
          >
            <ImagePlus className="size-3.5" />
          </ToolbarButton>

          {editor.isActive("table") && (
            <>
              <DividerBar />
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="h-6 px-1.5 text-[11px]"
                onClick={() => editor.chain().focus().addRowAfter().run()}
              >
                +Row
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="h-6 px-1.5 text-[11px]"
                onClick={() => editor.chain().focus().addColumnAfter().run()}
              >
                +Col
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="h-6 w-6 text-destructive"
                onClick={() => editor.chain().focus().deleteTable().run()}
                title="Delete table"
              >
                <Trash2 className="size-3" />
              </Button>
            </>
          )}

          <div className="ml-auto flex items-center gap-0.5">
            <ToolbarButton
              active={false}
              disabled={!editor.can().undo()}
              onClick={() => editor.chain().focus().undo().run()}
              title="Undo"
            >
              <Undo2 className="size-3.5" />
            </ToolbarButton>
            <ToolbarButton
              active={false}
              disabled={!editor.can().redo()}
              onClick={() => editor.chain().focus().redo().run()}
              title="Redo"
            >
              <Redo2 className="size-3.5" />
            </ToolbarButton>
          </div>
        </div>
      )}

      <div className="relative pulseflow-tiptap p-5 sm:px-8 sm:py-6">
        <EditorContent editor={editor} />

        {editable && slashState.open && filteredSlashCommands.length > 0 && (
          <div className="mt-2 w-72 rounded-xl border border-border bg-popover p-1.5 shadow-lg">
            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Slash Commands
            </p>
            <div className="max-h-60 overflow-y-auto space-y-0.5">
              {filteredSlashCommands.map((cmd, idx) => {
                const Icon = cmd.icon;
                const isSelected = idx === slashState.selectedIndex;
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      executeSlashCommand(cmd);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors",
                      isSelected
                        ? "bg-accent text-accent-foreground"
                        : "hover:bg-muted/70"
                    )}
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-background">
                      <Icon className="size-3.5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-medium">
                        {cmd.label}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {cmd.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-border px-4 py-1.5 text-[11px] text-muted-foreground">
        <span>Tip: Type <kbd className="rounded border px-1 py-0.5 font-mono text-[10px]">/</kbd> for blocks</span>
        <span>
          {wordCount} {wordCount === 1 ? "word" : "words"} · {charCount} chars
        </span>
      </div>
    </div>
  );
}

function ToolbarButton({
  active,
  disabled,
  onClick,
  title,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant={active ? "secondary" : "ghost"}
      size="icon-xs"
      className={cn("h-7 w-7", active && "text-primary")}
      disabled={disabled}
      onClick={onClick}
      title={title}
    >
      {children}
    </Button>
  );
}

function DividerBar() {
  return <span className="mx-1 h-4 w-px bg-border" />;
}
