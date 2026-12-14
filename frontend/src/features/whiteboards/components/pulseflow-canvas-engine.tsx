"use client";

import * as React from "react";
import {
  ArrowRight,
  Circle,
  Copy,
  FileText,
  GitBranch,
  Group,
  Hand,
  Link2,
  Maximize2,
  MousePointer2,
  Pencil,
  Redo2,
  Sparkles,
  Square,
  StickyNote,
  Target,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  Users,
  ZoomIn,
  ZoomOut,
  Minus,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type {
  Document,
  Goal,
  Task,
  WhiteboardBackground,
  WhiteboardEntityRef,
  WhiteboardObject,
  WhiteboardObjectType,
  WhiteboardPoint,
  WorkspaceMember,
} from "@/types";

export type CanvasTool =
  | "SELECT"
  | "PAN"
  | "STICKY"
  | "RECTANGLE"
  | "CIRCLE"
  | "TEXT"
  | "LINE"
  | "ARROW"
  | "CONNECTOR"
  | "FREEHAND";

export interface RemoteCursor {
  userId: string;
  userName: string;
  x: number;
  y: number;
  lastSeen: number;
}

interface PulseFlowCanvasEngineProps {
  boardId: string;
  background: WhiteboardBackground;
  objects: WhiteboardObject[];
  editable: boolean;
  tasks: Task[];
  goals: Goal[];
  docs: Document[];
  members: WorkspaceMember[];
  remoteCursors: RemoteCursor[];
  onObjectsCommit: (
    nextObjects: WhiteboardObject[],
    changed: WhiteboardObject[],
    deletedIds: string[]
  ) => void;
  onCursorMove: (x: number, y: number) => void;
  onOpenEntity: (ref: WhiteboardEntityRef) => void;
  onConvertStickyToTask?: (sticky: WhiteboardObject) => void;
}

const STICKY_COLORS = [
  "#fef08a",
  "#bbf7d0",
  "#bae6fd",
  "#fbcfe8",
  "#e9d5ff",
  "#fed7aa",
];

const STROKE_COLORS = [
  "#4f46e5",
  "#0f172a",
  "#059669",
  "#e11d48",
  "#d97706",
  "#64748b",
];

const CURSOR_PALETTE = [
  "#4f46e5",
  "#059669",
  "#d97706",
  "#e11d48",
  "#0284c7",
];

function getObjectCenter(obj: WhiteboardObject): { x: number; y: number } {
  if (obj.type === "LINE" || obj.type === "ARROW") {
    return {
      x: (obj.x + (obj.x2 ?? obj.x + obj.width)) / 2,
      y: (obj.y + (obj.y2 ?? obj.y + obj.height)) / 2,
    };
  }
  return {
    x: obj.x + obj.width / 2,
    y: obj.y + obj.height / 2,
  };
}

function buildFreehandPath(points?: WhiteboardPoint[]): string {
  if (!points || points.length === 0) return "";
  return points
    .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${pt.x} ${pt.y}`)
    .join(" ");
}

export function PulseFlowCanvasEngine({
  boardId,
  background,
  objects,
  editable,
  tasks,
  goals,
  docs,
  members,
  remoteCursors,
  onObjectsCommit,
  onCursorMove,
  onOpenEntity,
  onConvertStickyToTask,
}: PulseFlowCanvasEngineProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  const [tool, setTool] = React.useState<CanvasTool>("SELECT");
  const [pan, setPan] = React.useState<{ x: number; y: number }>({ x: 80, y: 60 });
  const [zoom, setZoom] = React.useState(1);

  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingText, setEditingText] = React.useState("");
  const [connectorSourceId, setConnectorSourceId] = React.useState<
    string | null
  >(null);

  // Local transient draft during drag/draw/resize before committing to parent+DB
  const [draftObjects, setDraftObjects] = React.useState<
    WhiteboardObject[] | null
  >(null);
  const renderedObjects = draftObjects ?? objects;

  const [undoStack, setUndoStack] = React.useState<WhiteboardObject[][]>([]);
  const [redoStack, setRedoStack] = React.useState<WhiteboardObject[][]>([]);

  const [marquee, setMarquee] = React.useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);

  const dragSessionRef = React.useRef<{
    kind: "PAN" | "MOVE" | "RESIZE" | "DRAW" | "MARQUEE";
    startClientX: number;
    startClientY: number;
    startCanvasX: number;
    startCanvasY: number;
    initialPan: { x: number; y: number };
    initialObjects: WhiteboardObject[];
    targetIds: string[];
    activeDrawId?: string;
    hasMoved: boolean;
  } | null>(null);

  const [entityPickerOpen, setEntityPickerOpen] = React.useState(false);

  const toCanvasCoords = React.useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan, zoom]
  );

  const commitChange = React.useCallback(
    (prevObjects: WhiteboardObject[], nextObjects: WhiteboardObject[]) => {
      const prevMap = new Map(prevObjects.map((o) => [o.clientId, o]));
      const nextMap = new Map(nextObjects.map((o) => [o.clientId, o]));

      const changed: WhiteboardObject[] = [];
      for (const obj of nextObjects) {
        const before = prevMap.get(obj.clientId);
        if (!before || JSON.stringify(before) !== JSON.stringify(obj)) {
          changed.push(obj);
        }
      }
      const deletedIds: string[] = [];
      for (const obj of prevObjects) {
        if (!nextMap.has(obj.clientId)) {
          deletedIds.push(obj.clientId);
        }
      }

      if (changed.length === 0 && deletedIds.length === 0) return;
      setUndoStack((prev) => [...prev.slice(-39), prevObjects]);
      setRedoStack([]);
      onObjectsCommit(nextObjects, changed, deletedIds);
    },
    [onObjectsCommit]
  );

  const handleUndo = React.useCallback(() => {
    if (!editable || undoStack.length === 0) return;
    const prevSnapshot = undoStack[undoStack.length - 1];
    const current = objects;
    const prevMap = new Map(current.map((o) => [o.clientId, o]));
    const nextMap = new Map(prevSnapshot.map((o) => [o.clientId, o]));

    const changed = prevSnapshot.filter(
      (o) => JSON.stringify(prevMap.get(o.clientId)) !== JSON.stringify(o)
    );
    const deletedIds = current
      .filter((o) => !nextMap.has(o.clientId))
      .map((o) => o.clientId);

    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s.slice(-39), current]);
    onObjectsCommit(prevSnapshot, changed, deletedIds);
  }, [editable, undoStack, objects, onObjectsCommit]);

  const handleRedo = React.useCallback(() => {
    if (!editable || redoStack.length === 0) return;
    const nextSnapshot = redoStack[redoStack.length - 1];
    const current = objects;
    const prevMap = new Map(current.map((o) => [o.clientId, o]));
    const nextMap = new Map(nextSnapshot.map((o) => [o.clientId, o]));

    const changed = nextSnapshot.filter(
      (o) => JSON.stringify(prevMap.get(o.clientId)) !== JSON.stringify(o)
    );
    const deletedIds = current
      .filter((o) => !nextMap.has(o.clientId))
      .map((o) => o.clientId);

    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s.slice(-39), current]);
    onObjectsCommit(nextSnapshot, changed, deletedIds);
  }, [editable, redoStack, objects, onObjectsCommit]);

  const handleDeleteSelected = React.useCallback(() => {
    if (!editable || selectedIds.length === 0) return;
    const selSet = new Set(selectedIds);
    // Also delete connectors attached to deleted objects
    const nextObjects = objects.filter(
      (o) =>
        !selSet.has(o.clientId) &&
        !(
          o.type === "CONNECTOR" &&
          ((o.fromObjectId && selSet.has(o.fromObjectId)) ||
            (o.toObjectId && selSet.has(o.toObjectId)))
        )
    );
    setSelectedIds([]);
    commitChange(objects, nextObjects);
  }, [editable, selectedIds, objects, commitChange]);

  const handleDuplicateSelected = React.useCallback(() => {
    if (!editable || selectedIds.length === 0) return;
    const selSet = new Set(selectedIds);
    const maxZ = objects.reduce((acc, o) => Math.max(acc, o.zIndex), 0);
    const clones: WhiteboardObject[] = objects
      .filter((o) => selSet.has(o.clientId) && o.type !== "CONNECTOR")
      .map((o, i) => ({
        ...o,
        id: undefined,
        clientId: `obj-${crypto.randomUUID().slice(0, 10)}`,
        x: o.x + 28,
        y: o.y + 28,
        ...(o.x2 !== undefined ? { x2: o.x2 + 28 } : {}),
        ...(o.y2 !== undefined ? { y2: o.y2 + 28 } : {}),
        groupId: undefined,
        zIndex: maxZ + i + 1,
      }));
    if (clones.length === 0) return;
    setSelectedIds(clones.map((c) => c.clientId));
    commitChange(objects, [...objects, ...clones]);
  }, [editable, selectedIds, objects, commitChange]);

  const handleGroupToggle = React.useCallback(() => {
    if (!editable || selectedIds.length < 2) return;
    const selObjs = objects.filter((o) => selectedIds.includes(o.clientId));
    const allSameGroup =
      selObjs[0]?.groupId &&
      selObjs.every((o) => o.groupId === selObjs[0].groupId);
    const nextGroupId = allSameGroup
      ? undefined
      : `grp-${crypto.randomUUID().slice(0, 8)}`;

    const selSet = new Set(selectedIds);
    const nextObjects = objects.map((o) =>
      selSet.has(o.clientId) ? { ...o, groupId: nextGroupId } : o
    );
    commitChange(objects, nextObjects);
  }, [editable, selectedIds, objects, commitChange]);

  // Keyboard shortcuts for canvas productivity
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (editingId) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
      ) {
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        handleDuplicateSelected();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedIds.length > 0) {
          e.preventDefault();
          handleDeleteSelected();
        }
      } else if (e.key === "Escape") {
        setSelectedIds([]);
        setConnectorSourceId(null);
        setTool("SELECT");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    editingId,
    selectedIds.length,
    handleUndo,
    handleRedo,
    handleDuplicateSelected,
    handleDeleteSelected,
  ]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    if (editingId) return;

    const coords = toCanvasCoords(e.clientX, e.clientY);

    if (tool === "PAN" || e.button === 1) {
      dragSessionRef.current = {
        kind: "PAN",
        startClientX: e.clientX,
        startClientY: e.clientY,
        startCanvasX: coords.x,
        startCanvasY: coords.y,
        initialPan: pan,
        initialObjects: objects,
        targetIds: [],
        hasMoved: false,
      };
      return;
    }

    if (tool === "SELECT") {
      if (!e.shiftKey) setSelectedIds([]);
      setConnectorSourceId(null);
      setMarquee({
        startX: coords.x,
        startY: coords.y,
        curX: coords.x,
        curY: coords.y,
      });
      dragSessionRef.current = {
        kind: "MARQUEE",
        startClientX: e.clientX,
        startClientY: e.clientY,
        startCanvasX: coords.x,
        startCanvasY: coords.y,
        initialPan: pan,
        initialObjects: objects,
        targetIds: [],
        hasMoved: false,
      };
      return;
    }

    if (!editable || tool === "CONNECTOR") return;

    // Creating a new shape or freehand stroke
    const newId = `obj-${crypto.randomUUID().slice(0, 10)}`;
    const maxZ = objects.reduce((acc, o) => Math.max(acc, o.zIndex), 0);

    let createdObj: WhiteboardObject;
    if (tool === "FREEHAND") {
      createdObj = {
        clientId: newId,
        type: "FREEHAND",
        x: coords.x,
        y: coords.y,
        width: 1,
        height: 1,
        points: [{ x: coords.x, y: coords.y }],
        strokeColor: "#4f46e5",
        strokeWidth: 3,
        zIndex: maxZ + 1,
      };
    } else if (tool === "LINE" || tool === "ARROW") {
      createdObj = {
        clientId: newId,
        type: tool,
        x: coords.x,
        y: coords.y,
        width: 160,
        height: 0,
        x2: coords.x + 160,
        y2: coords.y,
        strokeColor: "#4f46e5",
        strokeWidth: 2,
        zIndex: maxZ + 1,
      };
    } else {
      const defaultsByType: Record<
        string,
        { w: number; h: number; fill: string; stroke: string; text: string }
      > = {
        STICKY: {
          w: 180,
          h: 150,
          fill: "#fef08a",
          stroke: "#eab308",
          text: "New note",
        },
        RECTANGLE: {
          w: 180,
          h: 110,
          fill: "#ffffff",
          stroke: "#4f46e5",
          text: "",
        },
        CIRCLE: {
          w: 130,
          h: 130,
          fill: "#ffffff",
          stroke: "#059669",
          text: "",
        },
        TEXT: {
          w: 180,
          h: 48,
          fill: "transparent",
          stroke: "transparent",
          text: "Double-click to edit",
        },
      };
      const cfg = defaultsByType[tool] ?? defaultsByType.RECTANGLE;
      createdObj = {
        clientId: newId,
        type: tool as WhiteboardObjectType,
        x: coords.x,
        y: coords.y,
        width: cfg.w,
        height: cfg.h,
        text: cfg.text,
        fillColor: cfg.fill,
        strokeColor: cfg.stroke,
        strokeWidth: 2,
        fontSize: 14,
        zIndex: maxZ + 1,
      };
    }

    const nextList = [...objects, createdObj];
    setDraftObjects(nextList);
    setSelectedIds([newId]);

    dragSessionRef.current = {
      kind: "DRAW",
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCanvasX: coords.x,
      startCanvasY: coords.y,
      initialPan: pan,
      initialObjects: objects,
      targetIds: [newId],
      activeDrawId: newId,
      hasMoved: false,
    };
  };

  const handleObjectPointerDown = (
    e: React.PointerEvent,
    obj: WhiteboardObject
  ) => {
    e.stopPropagation();
    if (editingId) return;

    if (tool === "CONNECTOR" && editable) {
      if (!connectorSourceId) {
        setConnectorSourceId(obj.clientId);
        setSelectedIds([obj.clientId]);
        return;
      }
      if (connectorSourceId === obj.clientId) {
        setConnectorSourceId(null);
        return;
      }
      const sourceObj = renderedObjects.find(
        (o) => o.clientId === connectorSourceId
      );
      if (sourceObj) {
        const c1 = getObjectCenter(sourceObj);
        const c2 = getObjectCenter(obj);
        const maxZ = objects.reduce((acc, o) => Math.max(acc, o.zIndex), 0);
        const conn: WhiteboardObject = {
          clientId: `conn-${crypto.randomUUID().slice(0, 8)}`,
          type: "CONNECTOR",
          x: c1.x,
          y: c1.y,
          width: Math.abs(c2.x - c1.x),
          height: Math.abs(c2.y - c1.y),
          x2: c2.x,
          y2: c2.y,
          fromObjectId: sourceObj.clientId,
          toObjectId: obj.clientId,
          strokeColor: "#6366f1",
          strokeWidth: 2,
          zIndex: maxZ + 1,
        };
        commitChange(objects, [...objects, conn]);
        setSelectedIds([conn.clientId]);
      }
      setConnectorSourceId(null);
      setTool("SELECT");
      return;
    }

    if (tool !== "SELECT") return;

    // Resolve group members if grouped
    const groupMemberIds = obj.groupId
      ? renderedObjects
          .filter((o) => o.groupId === obj.groupId)
          .map((o) => o.clientId)
      : [obj.clientId];

    let nextSelected: string[];
    if (e.shiftKey) {
      const set = new Set(selectedIds);
      for (const id of groupMemberIds) {
        if (set.has(id)) set.delete(id);
        else set.add(id);
      }
      nextSelected = Array.from(set);
    } else if (selectedIds.includes(obj.clientId)) {
      nextSelected = Array.from(new Set([...selectedIds, ...groupMemberIds]));
    } else {
      nextSelected = groupMemberIds;
    }
    setSelectedIds(nextSelected);

    if (!editable) return;

    const coords = toCanvasCoords(e.clientX, e.clientY);
    dragSessionRef.current = {
      kind: "MOVE",
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCanvasX: coords.x,
      startCanvasY: coords.y,
      initialPan: pan,
      initialObjects: objects,
      targetIds: nextSelected,
      hasMoved: false,
    };
  };

  const handleResizePointerDown = (
    e: React.PointerEvent,
    obj: WhiteboardObject
  ) => {
    e.stopPropagation();
    if (!editable) return;
    const coords = toCanvasCoords(e.clientX, e.clientY);
    dragSessionRef.current = {
      kind: "RESIZE",
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCanvasX: coords.x,
      startCanvasY: coords.y,
      initialPan: pan,
      initialObjects: objects,
      targetIds: [obj.clientId],
      hasMoved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const coords = toCanvasCoords(e.clientX, e.clientY);
    onCursorMove(Math.round(coords.x), Math.round(coords.y));

    const session = dragSessionRef.current;
    if (!session) return;

    const dxScreen = e.clientX - session.startClientX;
    const dyScreen = e.clientY - session.startClientY;
    if (Math.abs(dxScreen) > 2 || Math.abs(dyScreen) > 2) {
      session.hasMoved = true;
    }

    if (session.kind === "PAN") {
      setPan({
        x: session.initialPan.x + dxScreen,
        y: session.initialPan.y + dyScreen,
      });
      return;
    }

    if (session.kind === "MARQUEE") {
      setMarquee({
        startX: session.startCanvasX,
        startY: session.startCanvasY,
        curX: coords.x,
        curY: coords.y,
      });
      return;
    }

    if (session.kind === "MOVE") {
      const dx = dxScreen / zoom;
      const dy = dyScreen / zoom;
      const targetSet = new Set(session.targetIds);
      const next = session.initialObjects.map((o) => {
        if (!targetSet.has(o.clientId)) return o;
        if (o.type === "FREEHAND" && o.points) {
          return {
            ...o,
            x: o.x + dx,
            y: o.y + dy,
            points: o.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
          };
        }
        return {
          ...o,
          x: o.x + dx,
          y: o.y + dy,
          ...(o.x2 !== undefined ? { x2: o.x2 + dx } : {}),
          ...(o.y2 !== undefined ? { y2: o.y2 + dy } : {}),
        };
      });
      setDraftObjects(next);
      return;
    }

    if (session.kind === "RESIZE") {
      const dx = dxScreen / zoom;
      const dy = dyScreen / zoom;
      const targetId = session.targetIds[0];
      const next = session.initialObjects.map((o) => {
        if (o.clientId !== targetId) return o;
        return {
          ...o,
          width: Math.max(40, o.width + dx),
          height: Math.max(32, o.height + dy),
        };
      });
      setDraftObjects(next);
      return;
    }

    if (session.kind === "DRAW" && session.activeDrawId) {
      setDraftObjects((prev) => {
        const list = prev ?? session.initialObjects;
        return list.map((o) => {
          if (o.clientId !== session.activeDrawId) return o;
          if (o.type === "FREEHAND") {
            return {
              ...o,
              points: [...(o.points ?? []), { x: coords.x, y: coords.y }],
            };
          }
          if (o.type === "LINE" || o.type === "ARROW") {
            return {
              ...o,
              x2: coords.x,
              y2: coords.y,
              width: Math.abs(coords.x - o.x),
              height: Math.abs(coords.y - o.y),
            };
          }
          if (!session.hasMoved) return o;
          return {
            ...o,
            x: Math.min(session.startCanvasX, coords.x),
            y: Math.min(session.startCanvasY, coords.y),
            width: Math.max(60, Math.abs(coords.x - session.startCanvasX)),
            height: Math.max(44, Math.abs(coords.y - session.startCanvasY)),
          };
        });
      });
    }
  };

  const handlePointerUp = () => {
    const session = dragSessionRef.current;
    dragSessionRef.current = null;
    if (!session) return;

    if (session.kind === "MARQUEE") {
      if (marquee) {
        const minX = Math.min(marquee.startX, marquee.curX);
        const maxX = Math.max(marquee.startX, marquee.curX);
        const minY = Math.min(marquee.startY, marquee.curY);
        const maxY = Math.max(marquee.startY, marquee.curY);
        if (maxX - minX > 6 || maxY - minY > 6) {
          const hits = renderedObjects
            .filter(
              (o) =>
                o.x + o.width >= minX &&
                o.x <= maxX &&
                o.y + o.height >= minY &&
                o.y <= maxY
            )
            .map((o) => o.clientId);
          setSelectedIds(hits);
        }
      }
      setMarquee(null);
      return;
    }

    if (session.kind === "MOVE" || session.kind === "RESIZE") {
      if (draftObjects && session.hasMoved) {
        commitChange(session.initialObjects, draftObjects);
      }
      setDraftObjects(null);
      return;
    }

    if (session.kind === "DRAW") {
      if (draftObjects) {
        commitChange(session.initialObjects, draftObjects);
      }
      setDraftObjects(null);
      if (tool !== "FREEHAND") {
        setTool("SELECT");
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setZoom((z) => Math.max(0.25, Math.min(2.5, Number((z + delta).toFixed(2)))));
    } else {
      setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
    }
  };

  const handleFitToScreen = () => {
    if (renderedObjects.length === 0) {
      setPan({ x: 80, y: 60 });
      setZoom(1);
      return;
    }
    const minX = Math.min(...renderedObjects.map((o) => o.x));
    const minY = Math.min(...renderedObjects.map((o) => o.y));
    setPan({ x: -minX + 60, y: -minY + 60 });
    setZoom(1);
  };

  const insertEntityCard = (ref: WhiteboardEntityRef, label: string) => {
    if (!editable) return;
    const maxZ = objects.reduce((acc, o) => Math.max(acc, o.zIndex), 0);
    const card: WhiteboardObject = {
      clientId: `card-${crypto.randomUUID().slice(0, 8)}`,
      type: "ENTITY_CARD",
      x: Math.round((240 - pan.x) / zoom),
      y: Math.round((160 - pan.y) / zoom),
      width: 240,
      height: 88,
      text: label,
      fillColor: "#ffffff",
      strokeColor: "#6366f1",
      entityRef: ref,
      zIndex: maxZ + 1,
    };
    setEntityPickerOpen(false);
    setSelectedIds([card.clientId]);
    commitChange(objects, [...objects, card]);
  };

  const selectedObjects = renderedObjects.filter((o) =>
    selectedIds.includes(o.clientId)
  );
  const singleSelected = selectedObjects.length === 1 ? selectedObjects[0] : null;

  const updateSelectedStyle = (patch: Partial<WhiteboardObject>) => {
    if (!editable || selectedIds.length === 0) return;
    const selSet = new Set(selectedIds);
    const next = objects.map((o) =>
      selSet.has(o.clientId) ? { ...o, ...patch } : o
    );
    commitChange(objects, next);
  };

  const objectById = React.useMemo(
    () => new Map(renderedObjects.map((o) => [o.clientId, o])),
    [renderedObjects]
  );

  const backgroundStyle = React.useMemo<React.CSSProperties>(() => {
    if (background === "DOTS") {
      return {
        backgroundImage:
          "radial-gradient(circle, color-mix(in oklab, var(--muted-foreground) 35%, transparent) 1px, transparent 1px)",
        backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`,
      };
    }
    if (background === "GRID") {
      return {
        backgroundImage:
          "linear-gradient(to right, color-mix(in oklab, var(--border) 65%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in oklab, var(--border) 65%, transparent) 1px, transparent 1px)",
        backgroundSize: `${32 * zoom}px ${32 * zoom}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`,
      };
    }
    return {};
  }, [background, zoom, pan]);

  const toolButtons: Array<{
    id: CanvasTool;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "SELECT", label: "Select (V)", icon: MousePointer2 },
    { id: "PAN", label: "Hand Pan", icon: Hand },
    { id: "STICKY", label: "Sticky Note", icon: StickyNote },
    { id: "RECTANGLE", label: "Rectangle", icon: Square },
    { id: "CIRCLE", label: "Circle", icon: Circle },
    { id: "TEXT", label: "Text", icon: Type },
    { id: "LINE", label: "Line", icon: Minus },
    { id: "ARROW", label: "Arrow", icon: ArrowRight },
    { id: "CONNECTOR", label: "Connector", icon: GitBranch },
    { id: "FREEHAND", label: "Freehand Pen", icon: Pencil },
  ];

  return (
    <div
      key={boardId}
      className="relative h-[640px] w-full overflow-hidden rounded-xl border border-border bg-background select-none"
    >
      {/* Floating Left/Top Tool Dock */}
      <div className="absolute left-3 top-3 z-20 flex flex-wrap items-center gap-1 rounded-xl border border-border bg-card/95 p-1.5 shadow-md backdrop-blur-sm">
        {toolButtons.map((btn) => {
          if (!editable && btn.id !== "SELECT" && btn.id !== "PAN") return null;
          const Icon = btn.icon;
          const active = tool === btn.id;
          return (
            <Button
              key={btn.id}
              type="button"
              size="icon-xs"
              variant={active ? "default" : "ghost"}
              className="h-7 w-7"
              title={btn.label}
              onClick={() => {
                setTool(btn.id);
                setConnectorSourceId(null);
              }}
            >
              <Icon className="size-3.5" />
            </Button>
          );
        })}

        {editable && (
          <>
            <span className="mx-1 h-4 w-px bg-border" />
            <Popover open={entityPickerOpen} onOpenChange={setEntityPickerOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  className="h-7 gap-1 px-2 text-xs"
                >
                  <Link2 className="size-3 text-primary" />
                  <span>Insert Entity</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-72 p-2.5 space-y-2.5 max-h-80 overflow-y-auto">
                <p className="text-xs font-semibold">Link PulseFlow Entity</p>
                <div className="space-y-1">
                  <p className="text-[10px] font-semibold uppercase text-muted-foreground">
                    Tasks
                  </p>
                  {tasks.slice(0, 6).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        insertEntityCard({ kind: "TASK", entityId: t.id }, t.title)
                      }
                      className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-muted"
                    >
                      <Sparkles className="size-3 shrink-0 text-primary" />
                      <span className="truncate">{t.title}</span>
                    </button>
                  ))}
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-semibold uppercase text-muted-foreground">
                    Goals
                  </p>
                  {goals.slice(0, 4).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() =>
                        insertEntityCard({ kind: "GOAL", entityId: g.id }, g.title)
                      }
                      className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-muted"
                    >
                      <Target className="size-3 shrink-0 text-emerald-500" />
                      <span className="truncate">{g.title}</span>
                    </button>
                  ))}
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-semibold uppercase text-muted-foreground">
                    Docs &amp; Members
                  </p>
                  {docs.slice(0, 3).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() =>
                        insertEntityCard({ kind: "DOC", entityId: d.id }, d.title)
                      }
                      className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-muted"
                    >
                      <FileText className="size-3 shrink-0 text-sky-500" />
                      <span className="truncate">{d.title}</span>
                    </button>
                  ))}
                  {members.slice(0, 4).map((m) => (
                    <button
                      key={m.userId}
                      type="button"
                      onClick={() =>
                        insertEntityCard(
                          { kind: "USER", entityId: m.userId },
                          m.user?.name ?? "Member"
                        )
                      }
                      className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-muted"
                    >
                      <Users className="size-3 shrink-0 text-amber-500" />
                      <span className="truncate">{m.user?.name ?? "Member"}</span>
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>

            <span className="mx-1 h-4 w-px bg-border" />
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              className="h-7 w-7"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="size-3.5" />
            </Button>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              className="h-7 w-7"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              title="Redo (Ctrl+Shift+Z)"
            >
              <Redo2 className="size-3.5" />
            </Button>
          </>
        )}
      </div>

      {/* Contextual Selection Inspector */}
      {editable && selectedObjects.length > 0 && (
        <div className="absolute right-3 top-3 z-20 flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card/95 px-2.5 py-1.5 shadow-md backdrop-blur-sm">
          <div className="flex items-center gap-1">
            {STICKY_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => updateSelectedStyle({ fillColor: hex })}
                className="size-4 rounded-full border border-border"
                style={{ backgroundColor: hex }}
                title="Fill color"
              />
            ))}
          </div>
          <span className="h-4 w-px bg-border" />
          <div className="flex items-center gap-1">
            {STROKE_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => updateSelectedStyle({ strokeColor: hex })}
                className="size-3.5 rounded-sm border border-border"
                style={{ backgroundColor: hex }}
                title="Stroke color"
              />
            ))}
          </div>
          <span className="h-4 w-px bg-border" />
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            className="h-7 w-7"
            onClick={handleDuplicateSelected}
            title="Duplicate (Ctrl+D)"
          >
            <Copy className="size-3.5" />
          </Button>
          {selectedObjects.length >= 2 && (
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              className="h-7 w-7"
              onClick={handleGroupToggle}
              title="Group / Ungroup"
            >
              {selectedObjects[0]?.groupId ? (
                <Ungroup className="size-3.5" />
              ) : (
                <Group className="size-3.5" />
              )}
            </Button>
          )}
          {singleSelected?.type === "STICKY" && onConvertStickyToTask && (
            <Button
              type="button"
              size="xs"
              variant="outline"
              className="h-7 px-2 text-[11px]"
              onClick={() => onConvertStickyToTask(singleSelected)}
            >
              <Sparkles className="size-3 text-primary" />
              <span>To Task</span>
            </Button>
          )}
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            className="h-7 w-7 text-destructive"
            onClick={handleDeleteSelected}
            title="Delete (Del)"
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      )}

      {tool === "CONNECTOR" && (
        <div className="absolute left-1/2 top-14 z-20 -translate-x-1/2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
          {connectorSourceId
            ? "Now click destination object to connect"
            : "Click source object to start connector"}
        </div>
      )}

      {/* Infinite Canvas Viewport */}
      <div
        ref={containerRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        style={backgroundStyle}
        className={cn(
          "relative h-full w-full touch-none",
          tool === "PAN" ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"
        )}
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: "0 0",
          }}
          className="absolute left-0 top-0"
        >
          {/* Vector Layer (Lines, Arrows, Dynamic Connectors, Freehand) */}
          <svg
            width="1"
            height="1"
            className="pointer-events-none overflow-visible"
          >
            <defs>
              <marker
                id={`arrow-${boardId}`}
                markerWidth="10"
                markerHeight="10"
                refX="8"
                refY="3"
                orient="auto"
              >
                <path d="M0,0 L0,6 L9,3 z" fill="currentColor" />
              </marker>
            </defs>

            {renderedObjects.map((obj) => {
              if (obj.type === "FREEHAND") {
                const isSel = selectedIds.includes(obj.clientId);
                return (
                  <path
                    key={obj.clientId}
                    d={buildFreehandPath(obj.points)}
                    fill="none"
                    stroke={isSel ? "#4f46e5" : (obj.strokeColor ?? "#4f46e5")}
                    strokeWidth={obj.strokeWidth ?? 3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="pointer-events-auto cursor-pointer"
                    onPointerDown={(e) => handleObjectPointerDown(e, obj)}
                  />
                );
              }

              if (
                obj.type === "LINE" ||
                obj.type === "ARROW" ||
                obj.type === "CONNECTOR"
              ) {
                const fromObj =
                  obj.type === "CONNECTOR" && obj.fromObjectId
                    ? objectById.get(obj.fromObjectId)
                    : undefined;
                const toObj =
                  obj.type === "CONNECTOR" && obj.toObjectId
                    ? objectById.get(obj.toObjectId)
                    : undefined;
                const p1 = fromObj
                  ? getObjectCenter(fromObj)
                  : { x: obj.x, y: obj.y };
                const p2 = toObj
                  ? getObjectCenter(toObj)
                  : { x: obj.x2 ?? obj.x + 120, y: obj.y2 ?? obj.y };
                const isSel = selectedIds.includes(obj.clientId);
                const stroke = isSel
                  ? "#4f46e5"
                  : (obj.strokeColor ?? "#6366f1");

                return (
                  <line
                    key={obj.clientId}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={stroke}
                    strokeWidth={(obj.strokeWidth ?? 2) + (isSel ? 1 : 0)}
                    markerEnd={
                      obj.type === "ARROW" || obj.type === "CONNECTOR"
                        ? `url(#arrow-${boardId})`
                        : undefined
                    }
                    className="pointer-events-auto cursor-pointer"
                    style={{ color: stroke }}
                    onPointerDown={(e) => handleObjectPointerDown(e, obj)}
                  />
                );
              }
              return null;
            })}

            {/* Marquee Selection Box */}
            {marquee && (
              <rect
                x={Math.min(marquee.startX, marquee.curX)}
                y={Math.min(marquee.startY, marquee.curY)}
                width={Math.abs(marquee.curX - marquee.startX)}
                height={Math.abs(marquee.curY - marquee.startY)}
                fill="rgba(99, 102, 241, 0.1)"
                stroke="#6366f1"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
            )}
          </svg>

          {/* Shape / Sticky / Text / PulseFlow Entity Cards Layer */}
          {renderedObjects.map((obj) => {
            if (
              obj.type === "FREEHAND" ||
              obj.type === "LINE" ||
              obj.type === "ARROW" ||
              obj.type === "CONNECTOR"
            ) {
              return null;
            }

            const isSel = selectedIds.includes(obj.clientId);
            const isEditing = editingId === obj.clientId;
            const isConnectorSrc = connectorSourceId === obj.clientId;

            if (obj.type === "ENTITY_CARD" && obj.entityRef) {
              const linkedTask =
                obj.entityRef.kind === "TASK"
                  ? tasks.find((t) => t.id === obj.entityRef?.entityId)
                  : undefined;
              const linkedGoal =
                obj.entityRef.kind === "GOAL"
                  ? goals.find((g) => g.id === obj.entityRef?.entityId)
                  : undefined;
              const linkedDoc =
                obj.entityRef.kind === "DOC"
                  ? docs.find((d) => d.id === obj.entityRef?.entityId)
                  : undefined;
              const linkedMember =
                obj.entityRef.kind === "USER"
                  ? members.find((m) => m.userId === obj.entityRef?.entityId)
                  : undefined;

              const titleLabel =
                linkedTask?.title ??
                linkedGoal?.title ??
                linkedDoc?.title ??
                linkedMember?.user?.name ??
                obj.text ??
                "Linked Entity";

              return (
                <div
                  key={obj.clientId}
                  onPointerDown={(e) => handleObjectPointerDown(e, obj)}
                  onDoubleClick={() => onOpenEntity(obj.entityRef!)}
                  style={{
                    left: obj.x,
                    top: obj.y,
                    width: obj.width,
                    height: obj.height,
                  }}
                  className={cn(
                    "absolute flex flex-col justify-between rounded-xl border-2 bg-card p-3 shadow-sm cursor-move transition-shadow",
                    isSel || isConnectorSrc
                      ? "border-primary ring-2 ring-primary/30"
                      : "border-border hover:border-primary/50"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="secondary" className="text-[10px]">
                      {obj.entityRef.kind}
                    </Badge>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenEntity(obj.entityRef!);
                      }}
                      className="text-[10px] font-medium text-primary hover:underline"
                    >
                      Open
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    {linkedMember?.user && (
                      <Avatar className="size-5">
                        <AvatarFallback
                          style={{
                            backgroundColor: linkedMember.user.avatarColor,
                          }}
                          className="text-[9px] text-white"
                        >
                          {linkedMember.user.initials}
                        </AvatarFallback>
                      </Avatar>
                    )}
                    <p className="truncate text-xs font-semibold text-foreground">
                      {titleLabel}
                    </p>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={obj.clientId}
                onPointerDown={(e) => handleObjectPointerDown(e, obj)}
                onDoubleClick={() => {
                  if (!editable) return;
                  setEditingId(obj.clientId);
                  setEditingText(obj.text ?? "");
                }}
                style={{
                  left: obj.x,
                  top: obj.y,
                  width: obj.width,
                  height: obj.height,
                  backgroundColor:
                    obj.type === "TEXT"
                      ? "transparent"
                      : (obj.fillColor ?? "#ffffff"),
                  borderColor:
                    obj.type === "TEXT"
                      ? isSel
                        ? "#6366f1"
                        : "transparent"
                      : isSel || isConnectorSrc
                        ? "#4f46e5"
                        : (obj.strokeColor ?? "#cbd5e1"),
                  borderWidth: obj.strokeWidth ?? 2,
                  borderRadius:
                    obj.type === "CIRCLE"
                      ? "9999px"
                      : obj.type === "STICKY"
                        ? "8px"
                        : "10px",
                  fontSize: obj.fontSize ?? 14,
                }}
                className={cn(
                  "absolute flex items-center justify-center p-3 text-center transition-shadow cursor-move",
                  obj.type === "STICKY" && "shadow-md text-slate-900",
                  obj.type === "RECTANGLE" && "text-slate-900 shadow-xs",
                  obj.type === "CIRCLE" && "text-slate-900 shadow-xs",
                  obj.type === "TEXT" && "border border-dashed text-foreground",
                  isSel && "ring-2 ring-primary/35"
                )}
              >
                {isEditing ? (
                  <Input
                    autoFocus
                    value={editingText}
                    onChange={(e) => setEditingText(e.target.value)}
                    onBlur={() => {
                      const next = objects.map((o) =>
                        o.clientId === obj.clientId
                          ? { ...o, text: editingText }
                          : o
                      );
                      setEditingId(null);
                      commitChange(objects, next);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.currentTarget.blur();
                      }
                    }}
                    className="h-8 bg-white/90 text-center text-xs text-slate-900"
                  />
                ) : (
                  <span className="whitespace-pre-wrap break-words font-medium leading-snug">
                    {obj.text}
                  </span>
                )}

                {editable && isSel && !isEditing && (
                  <div
                    onPointerDown={(e) => handleResizePointerDown(e, obj)}
                    title="Drag to resize"
                    className="absolute -bottom-1.5 -right-1.5 size-3.5 cursor-nwse-resize rounded-sm border border-primary bg-background shadow-xs"
                  />
                )}
              </div>
            );
          })}

          {/* Real-Time Collaborator Cursors */}
          {remoteCursors.map((cursor, idx) => {
            const color = CURSOR_PALETTE[idx % CURSOR_PALETTE.length];
            return (
              <div
                key={cursor.userId}
                style={{ left: cursor.x, top: cursor.y }}
                className="pointer-events-none absolute z-30 flex items-center gap-1 transition-all duration-75"
              >
                <span
                  className="size-3 rounded-full border-2 border-white shadow"
                  style={{ backgroundColor: color }}
                />
                <span
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-white shadow"
                  style={{ backgroundColor: color }}
                >
                  {cursor.userName}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom-Left Zoom Controls */}
      <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1 rounded-xl border border-border bg-card/95 p-1 shadow-md backdrop-blur-sm">
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          onClick={() =>
            setZoom((z) => Math.max(0.25, Number((z - 0.15).toFixed(2))))
          }
          title="Zoom out"
        >
          <ZoomOut className="size-3.5" />
        </Button>
        <span className="min-w-[44px] text-center font-mono text-[11px]">
          {Math.round(zoom * 100)}%
        </span>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          onClick={() =>
            setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))
          }
          title="Zoom in"
        >
          <ZoomIn className="size-3.5" />
        </Button>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          onClick={handleFitToScreen}
          title="Fit canvas"
        >
          <Maximize2 className="size-3.5" />
        </Button>
      </div>

      {/* Bottom-Right Interactive Minimap */}
      <div className="absolute bottom-3 right-3 z-20 hidden h-24 w-36 overflow-hidden rounded-xl border border-border bg-card/90 p-1.5 shadow-md backdrop-blur-sm sm:block">
        <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
          Minimap ({renderedObjects.length})
        </p>
        <svg viewBox="-200 -200 1800 1200" className="h-16 w-full">
          {renderedObjects.map((o) => (
            <rect
              key={o.clientId}
              x={o.x}
              y={o.y}
              width={Math.max(40, o.width)}
              height={Math.max(30, o.height)}
              rx="12"
              fill={o.fillColor && o.fillColor !== "transparent" ? o.fillColor : "#6366f1"}
              opacity="0.8"
            />
          ))}
        </svg>
      </div>
    </div>
  );
}
