import { memo, useState, type DragEvent, type KeyboardEvent } from "react"
import { ArrowDown, ArrowUp, CornerDownRight, GripVertical, Plus } from "lucide-react"

import { CrfFieldInput } from "@/components/crf/CrfFieldInput"
import { Badge } from "@/components/ui/badge"
import {
  crfFieldTypeLabels,
  getFieldSpan,
  type CrfDropZone,
  type CrfFieldNode,
} from "@/lib/crf"
import { cn } from "@/lib/utils"

interface DragOverState {
  fieldId: string
  zone: CrfDropZone
  top: number
  left: number
  width: number
  height: number
}

export interface FieldGridListProps {
  fields: CrfFieldNode[]
  selectedFieldId?: string
  onSelect: (fieldId: string) => void
  onDrop: (sourceId: string, targetId: string, zone: CrfDropZone) => void
  onReorder: (fieldId: string, direction: -1 | 1) => void
  onAddDetailField: (parentFieldId: string) => void
  onReorderDetailField: (parentFieldId: string, fieldId: string, direction: -1 | 1) => void
}

/**
 * 上下区域始终用于排序，中间区域才用于左右并排。
 * 已经处于分栏布局的字段不再接受左右并排，避免一次拖放产生三列或换行错觉。
 */
function resolveDropZone(
  event: DragEvent<HTMLElement>,
  allowSideBySide: boolean,
): CrfDropZone {
  const rect = event.currentTarget.getBoundingClientRect()
  const x = event.clientX - rect.left
  const y = event.clientY - rect.top
  const verticalEdge = Math.min(44, rect.height * 0.28)

  if (y <= verticalEdge) return "before"
  if (y >= rect.height - verticalEdge) return "after"
  if (allowSideBySide) return x < rect.width / 2 ? "left" : "right"
  return y < rect.height / 2 ? "before" : "after"
}

const emptyChange = () => undefined

export function FieldGridList({
  fields,
  selectedFieldId,
  onSelect,
  onDrop,
  onReorder,
  onAddDetailField,
  onReorderDetailField,
}: FieldGridListProps) {
  const [draggingFieldId, setDraggingFieldId] = useState("")
  const [dragOver, setDragOver] = useState<DragOverState | null>(null)

  return (
    <div className="crf-grid relative gap-3">
      {dragOver ? <DropIndicator dragOver={dragOver} /> : null}
      {fields.map((field, index) => {
        return (
          <FieldCanvasItem
            key={field.id}
            field={field}
            index={index}
            fieldCount={fields.length}
            selected={selectedFieldId === field.id}
            selectedFieldId={selectedFieldId}
            dragging={draggingFieldId === field.id}
            onSelect={onSelect}
            onReorder={onReorder}
            onAddDetailField={onAddDetailField}
            onReorderDetailField={onReorderDetailField}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move"
              event.dataTransfer.setData("text/plain", field.id)
              setDraggingFieldId(field.id)
            }}
            onDragEnd={() => {
              setDraggingFieldId("")
              setDragOver(null)
            }}
            onDragOver={(event) => {
              event.preventDefault()
              event.dataTransfer.dropEffect = "move"
              if (!draggingFieldId || draggingFieldId === field.id) return

              const zone = resolveDropZone(event, getFieldSpan(field) === 12)
              const target = event.currentTarget
              setDragOver((current) =>
                current?.fieldId === field.id && current.zone === zone
                  ? current
                  : {
                      fieldId: field.id,
                      zone,
                      top: target.offsetTop,
                      left: target.offsetLeft,
                      width: target.offsetWidth,
                      height: target.offsetHeight,
                    },
              )
            }}
            onDragLeave={(event) => {
              const nextTarget = event.relatedTarget
              if (
                nextTarget instanceof Node &&
                event.currentTarget.contains(nextTarget)
              ) {
                return
              }
              setDragOver((current) => current?.fieldId === field.id ? null : current)
            }}
            onDropField={(event) => {
              event.preventDefault()
              if (draggingFieldId && draggingFieldId !== field.id) {
                const zone =
                  dragOver?.fieldId === field.id
                    ? dragOver.zone
                    : resolveDropZone(event, getFieldSpan(field) === 12)
                onDrop(draggingFieldId, field.id, zone)
              }
              setDraggingFieldId("")
              setDragOver(null)
            }}
          />
        )
      })}
    </div>
  )
}

interface FieldCanvasItemProps {
  field: CrfFieldNode
  index: number
  fieldCount: number
  selected: boolean
  selectedFieldId?: string
  dragging: boolean
  onSelect: (fieldId: string) => void
  onReorder: (fieldId: string, direction: -1 | 1) => void
  onAddDetailField: (parentFieldId: string) => void
  onReorderDetailField: (parentFieldId: string, fieldId: string, direction: -1 | 1) => void
  onDragStart: (event: DragEvent<HTMLDivElement>) => void
  onDragEnd: () => void
  onDragOver: (event: DragEvent<HTMLDivElement>) => void
  onDragLeave: (event: DragEvent<HTMLDivElement>) => void
  onDropField: (event: DragEvent<HTMLDivElement>) => void
}

const FieldCanvasItem = memo(function FieldCanvasItem({
  field,
  index,
  fieldCount,
  selected,
  selectedFieldId,
  dragging,
  onSelect,
  onReorder,
  onAddDetailField,
  onReorderDetailField,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDropField,
}: FieldCanvasItemProps) {
  const span = getFieldSpan(field)
  const containsSelectedDetailField = Boolean(
    field.detail?.fields.some((detailField) => detailField.id === selectedFieldId),
  )

  const selectFromKeyboard = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      onSelect(field.id)
    }
  }

  return (
    <div
      data-span={span}
      draggable
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`编辑字段：${field.label}`}
      onDragStart={(event) => {
        const target = event.target as HTMLElement
        if (target.closest("[data-detail-editor]")) {
          event.preventDefault()
          return
        }
        onDragStart(event)
      }}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDropField}
      onClick={() => onSelect(field.id)}
      onKeyDown={selectFromKeyboard}
      className={cn(
        "group relative min-w-0 cursor-pointer text-left transition-opacity",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
        dragging && "opacity-40",
      )}
    >
      <div
        className={cn(
          "overflow-hidden rounded-md border bg-white shadow-sm transition-[border-color,box-shadow]",
          selected || containsSelectedDetailField
            ? "border-primary ring-2 ring-primary/15"
            : "border-slate-200 group-hover:border-primary/45 group-hover:shadow-md",
        )}
      >
        <div
          className={cn(
            "flex h-9 items-center gap-2 border-b px-2.5 transition-colors",
            selected || containsSelectedDetailField
              ? "border-primary/15 bg-primary/8"
              : "border-slate-100 bg-slate-50/80",
          )}
        >
          <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-slate-400" />
          <Badge
            className={cn(
              "shrink-0",
              field.type === "detail_table"
                ? "bg-cyan-100 text-cyan-700"
                : field.type === "computed"
                  ? "bg-violet-100 text-violet-700"
                  : "bg-slate-100 text-slate-600",
            )}
          >
            {crfFieldTypeLabels[field.type]}
          </Badge>
          {field.visibility ? (
            <span className="text-xs text-sky-600">条件显示</span>
          ) : null}
          <div className="ml-auto flex shrink-0 items-center">
            <button
              type="button"
              aria-label={`上移${field.label}`}
              title="上移"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-white hover:text-slate-700 disabled:opacity-25"
              disabled={index === 0}
              onClick={(event) => {
                event.stopPropagation()
                onReorder(field.id, -1)
              }}
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label={`下移${field.label}`}
              title="下移"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-white hover:text-slate-700 disabled:opacity-25"
              disabled={index === fieldCount - 1}
              onClick={(event) => {
                event.stopPropagation()
                onReorder(field.id, 1)
              }}
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        {field.type === "detail_table" ? (
          <DetailFieldsCanvas
            field={field}
            selectedFieldId={selectedFieldId}
            onSelect={onSelect}
            onAddField={onAddDetailField}
            onReorderField={onReorderDetailField}
          />
        ) : (
          <div className="pointer-events-none [&>div]:rounded-none [&>div]:border-0 [&>div]:shadow-none">
            <CrfFieldInput
              field={field}
              value={field.defaultValue ?? ""}
              onChange={emptyChange}
              disabled
            />
          </div>
        )}
      </div>
    </div>
  )
})

function DetailFieldsCanvas({
  field,
  selectedFieldId,
  onSelect,
  onAddField,
  onReorderField,
}: {
  field: CrfFieldNode
  selectedFieldId?: string
  onSelect: (fieldId: string) => void
  onAddField: (parentFieldId: string) => void
  onReorderField: (parentFieldId: string, fieldId: string, direction: -1 | 1) => void
}) {
  const detailFields = field.detail?.fields ?? []

  return (
    <div data-detail-editor className="bg-cyan-50/35 p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-sm font-medium text-slate-700">
            {field.label}
            {field.required ? <span className="ml-1 text-rose-500">*</span> : null}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            明细内包含 {detailFields.length} 个字段
          </div>
        </div>
        <span className="rounded-md bg-cyan-100 px-2 py-1 text-xs text-cyan-700">
          可录入多行
        </span>
      </div>

      <div className="ml-1 border-l-2 border-cyan-200 pl-3">
        {detailFields.length > 0 ? (
          <div className="space-y-2">
            {detailFields.map((detailField, index) => {
              const selected = detailField.id === selectedFieldId
              return (
                <div
                  key={detailField.id}
                  className={cn(
                    "flex items-center gap-2 overflow-hidden rounded-md border bg-white px-2.5 py-2 shadow-sm transition-colors",
                    selected
                      ? "border-primary bg-primary/5 ring-1 ring-primary/15"
                      : "border-slate-200 hover:border-primary/40",
                  )}
                >
                  <CornerDownRight className="h-4 w-4 shrink-0 text-cyan-500" />
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    onClick={(event) => {
                      event.stopPropagation()
                      onSelect(detailField.id)
                    }}
                  >
                    <span className="block truncate text-sm font-medium text-slate-700">
                      {detailField.label}
                      {detailField.required ? <span className="ml-1 text-rose-500">*</span> : null}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-400">
                      {crfFieldTypeLabels[detailField.type]}
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center">
                    <button
                      type="button"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-50 hover:text-slate-700 disabled:opacity-25"
                      aria-label={`上移${detailField.label}`}
                      title="上移"
                      disabled={index === 0}
                      onClick={(event) => {
                        event.stopPropagation()
                        onReorderField(field.id, detailField.id, -1)
                      }}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-50 hover:text-slate-700 disabled:opacity-25"
                      aria-label={`下移${detailField.label}`}
                      title="下移"
                      disabled={index === detailFields.length - 1}
                      onClick={(event) => {
                        event.stopPropagation()
                        onReorderField(field.id, detailField.id, 1)
                      }}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="rounded-md border border-dashed border-cyan-200 bg-white/80 px-3 py-4 text-center text-xs text-slate-500">
            还没有明细字段
          </div>
        )}

        <button
          type="button"
          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-cyan-300 bg-white/70 py-2 text-xs font-medium text-cyan-700 transition-colors hover:border-cyan-400 hover:bg-cyan-50"
          onClick={(event) => {
            event.stopPropagation()
            onAddField(field.id)
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          添加明细字段
        </button>
      </div>
    </div>
  )
}

function DropIndicator({ dragOver }: { dragOver: DragOverState }) {
  const { zone, top, left, width, height } = dragOver

  if (zone === "before" || zone === "after") {
    return (
      <div
        className="pointer-events-none absolute inset-x-0 z-30 flex h-4 items-center"
        style={{ top: zone === "before" ? top - 14 : top + height - 2 }}
      >
        <span className="h-0.5 flex-1 bg-primary" />
        <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold leading-none text-white shadow-sm">
          +
        </span>
        <span className="h-0.5 flex-1 bg-primary" />
      </div>
    )
  }

  return (
    <div
      className="pointer-events-none absolute z-30 flex items-center justify-center rounded-md border-2 border-primary bg-primary/10"
      style={{
        top,
        left: zone === "left" ? left : left + width / 2,
        width: width / 2,
        height,
      }}
    >
      <span className="rounded-md bg-primary px-2 py-1 text-xs font-medium text-white shadow-sm">
        并排到{zone === "left" ? "左侧" : "右侧"}
      </span>
    </div>
  )
}
