import { useState, type ReactNode } from "react"
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Plus,
  Settings2,
  Trash2,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { validateExpression } from "@/lib/crf-expression"
import {
  crfCreatableFieldTypes,
  crfFieldTypeLabels,
  type CrfFieldNode,
  type CrfFieldType,
  type CrfOption,
  type CrfVisibilityRule,
} from "@/lib/crf"
import { cn } from "@/lib/utils"

/** 明细内允许的字段类型（不允许继续嵌套明细或计算字段） */
const subFieldTypes = crfCreatableFieldTypes.filter(
  (type) => type !== "detail_table" && type !== "computed",
)

const basicFieldTypes: CrfFieldType[] = ["text", "long_text", "decimal", "date", "datetime"]
const choiceFieldTypes: CrfFieldType[] = ["single_select", "multi_select", "boolean"]
const advancedFieldTypes: CrfFieldType[] = ["computed", "detail_table"]

const optionColors: Array<{ label: string; value: string; className: string }> = [
  { label: "灰", value: "gray", className: "bg-slate-400" },
  { label: "绿", value: "green", className: "bg-emerald-500" },
  { label: "橙", value: "orange", className: "bg-amber-500" },
  { label: "红", value: "red", className: "bg-rose-500" },
  { label: "蓝", value: "blue", className: "bg-sky-500" },
]

export function normalizeKey(value: string) {
  return value.replace(/[^a-zA-Z0-9_]/g, "")
}

/** 切换字段类型时清理与新类型无关的配置，避免残留脏数据 */
export function buildTypeSwitchPatch(field: CrfFieldNode, nextType: CrfFieldType): Partial<CrfFieldNode> {
  const isSelect = nextType === "single_select" || nextType === "multi_select"
  return {
    type: nextType,
    options: isSelect
      ? field.options ?? [
          { label: "选项 1", value: "1" },
          { label: "选项 2", value: "2" },
        ]
      : undefined,
    compute: nextType === "computed" ? field.compute ?? { expression: "" } : undefined,
    detail: nextType === "detail_table" ? field.detail ?? { fields: [] } : undefined,
    unit: nextType === "integer" || nextType === "decimal" || nextType === "computed" ? field.unit : undefined,
    validation: undefined,
    defaultValue: undefined,
  }
}

export interface FieldConfigPanelProps {
  field: CrfFieldNode
  /** 同一作用域的全部字段，用于 key 查重、条件显示和计算引用。 */
  scopeFields: CrfFieldNode[]
  onChange: (patch: Partial<CrfFieldNode>) => void
  /** 明细内的字段编辑时为 true：类型受限、不再显示嵌套明细配置。 */
  isSubField?: boolean
}

export function FieldConfigPanel({ field, scopeFields, onChange, isSubField }: FieldConfigPanelProps) {
  const availableTypes = isSubField ? subFieldTypes : crfCreatableFieldTypes
  const duplicateKey = scopeFields.some((item) => item.id !== field.id && item.key === field.key)
  const isNumeric = field.type === "integer" || field.type === "decimal"
  const isSelect = field.type === "single_select" || field.type === "multi_select"
  const isText = field.type === "text" || field.type === "long_text"

  const changeType = (nextType: CrfFieldType) => {
    if (nextType === field.type) return
    const hasTypeSpecificData = Boolean(
      field.options?.length ||
      field.compute?.expression ||
      field.detail?.fields.length ||
      field.defaultValue !== undefined,
    )
    if (
      hasTypeSpecificData &&
      !window.confirm("切换字段类型会清除当前类型的专属配置，确定继续吗？")
    ) {
      return
    }
    onChange(buildTypeSwitchPatch(field, nextType))
  }

  return (
    <div className="space-y-3">
      <ConfigSection title="基础设置" description="最常用的字段信息" defaultOpen>
        <label className="space-y-2 text-sm">
          <span className="font-medium text-slate-600">字段名称</span>
          <Input
            autoFocus
            value={field.label}
            onChange={(event) => onChange({ label: event.target.value })}
          />
        </label>
        <label className="space-y-2 text-sm">
          <span className="font-medium text-slate-600">字段类型</span>
          <Select
            value={field.type === "integer" ? "decimal" : field.type}
            onValueChange={(value) => changeType(value as CrfFieldType)}
          >
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {field.type === "file" ? <SelectItem value="file">文件（旧字段）</SelectItem> : null}
              <TypeOptions title="基础字段" types={basicFieldTypes} availableTypes={availableTypes} />
              <TypeOptions title="选择字段" types={choiceFieldTypes} availableTypes={availableTypes} />
              {!isSubField ? (
                <TypeOptions title="高级字段" types={advancedFieldTypes} availableTypes={availableTypes} />
              ) : null}
            </SelectContent>
          </Select>
        </label>
        {field.type !== "computed" ? (
          <label className="flex items-center gap-2 rounded-md bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
            <Checkbox
              checked={field.required ?? false}
              onCheckedChange={(checked) => onChange({ required: checked === true })}
            />
            设为必填字段
          </label>
        ) : null}
      </ConfigSection>

      {isSelect ? (
        <ConfigSection title="选项设置" description="设置用户可以选择的内容" defaultOpen>
          <OptionsEditor field={field} onChange={onChange} />
        </ConfigSection>
      ) : null}

      {isNumeric ? (
        <ConfigSection title="数值设置" description="格式、单位与取值范围" defaultOpen>
          <NumericConfig field={field} onChange={onChange} />
        </ConfigSection>
      ) : null}

      {field.type === "computed" ? (
        <ConfigSection title="计算规则" description="引用其他字段自动计算" defaultOpen>
          <ComputeConfig field={field} scopeFields={scopeFields} onChange={onChange} />
        </ConfigSection>
      ) : null}

      {field.type === "detail_table" && !isSubField ? (
        <ConfigSection title="明细设置" description="明细字段在左侧画布中维护" defaultOpen>
          <DetailSettings field={field} onChange={onChange} />
        </ConfigSection>
      ) : null}

      {field.type !== "computed" && field.type !== "detail_table" ? (
        <ConfigSection title="填写设置" description="输入提示与内容校验">
          <EditorConfig field={field} onChange={onChange} />
          {isText ? <TextValidationConfig field={field} onChange={onChange} /> : null}
        </ConfigSection>
      ) : null}

      <ConfigSection title="条件显示" description="根据其他字段决定是否显示">
        <VisibilityEditor field={field} scopeFields={scopeFields} onChange={onChange} />
      </ConfigSection>

      <ConfigSection
        title="高级设置"
        description="字段标识、布局与列表展示"
        icon={<Settings2 className="h-4 w-4" />}
      >
        <label className="space-y-2 text-sm">
          <span className="font-medium text-slate-600">字段标识</span>
          <Input
            className={cn("font-mono text-xs", duplicateKey && "border-rose-400")}
            value={field.key}
            onChange={(event) => onChange({ key: normalizeKey(event.target.value) })}
          />
          {duplicateKey ? (
            <span className="block text-xs text-rose-600">字段标识重复，保存前请修改</span>
          ) : (
            <span className="block text-xs text-slate-400">用于数据存储，发布后不建议修改</span>
          )}
        </label>

        {!isSubField ? (
          <label className="space-y-2 text-sm">
            <span className="font-medium text-slate-600">表单宽度</span>
            <Select
              value={String(field.span ?? 12)}
              onValueChange={(value) => onChange({ span: Number(value) })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="12">整行</SelectItem>
                <SelectItem value="6">半行</SelectItem>
                <SelectItem value="8">三分之二行</SelectItem>
                <SelectItem value="4">三分之一行</SelectItem>
                <SelectItem value="3">四分之一行</SelectItem>
              </SelectContent>
            </Select>
          </label>
        ) : null}

        <div className="space-y-2">
          <div className="text-sm font-medium text-slate-600">列表展示</div>
          <div className="grid grid-cols-2 gap-2 rounded-md bg-slate-50 p-3">
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <Checkbox
                checked={field.table?.sortable ?? true}
                onCheckedChange={(checked) =>
                  onChange({ table: { ...field.table, sortable: checked === true } })
                }
              />
              允许排序
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <Checkbox
                checked={field.table?.editable ?? true}
                onCheckedChange={(checked) =>
                  onChange({ table: { ...field.table, editable: checked === true } })
                }
              />
              允许编辑
            </label>
          </div>
        </div>
      </ConfigSection>
    </div>
  )
}

function TypeOptions({
  title,
  types,
  availableTypes,
}: {
  title: string
  types: CrfFieldType[]
  availableTypes: readonly CrfFieldType[]
}) {
  const visibleTypes = types.filter((type) => availableTypes.includes(type))
  if (visibleTypes.length === 0) return null
  return (
    <>
      <div className="px-2 pb-1 pt-2 text-[11px] font-semibold text-slate-400">{title}</div>
      {visibleTypes.map((type) => (
        <SelectItem key={type} value={type}>{crfFieldTypeLabels[type]}</SelectItem>
      ))}
    </>
  )
}

function ConfigSection({
  title,
  description,
  defaultOpen,
  icon,
  children,
}: {
  title: string
  description?: string
  defaultOpen?: boolean
  icon?: ReactNode
  children: ReactNode
}) {
  const [isOpen, setIsOpen] = useState(Boolean(defaultOpen))

  return (
    <details
      className="group overflow-hidden rounded-md border border-slate-200 bg-white"
      open={isOpen}
      onToggle={(event) => setIsOpen(event.currentTarget.open)}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-3 [&::-webkit-details-marker]:hidden">
        <span className="text-slate-400">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-700">{title}</span>
          {description ? (
            <span className="mt-0.5 block truncate text-xs text-slate-400">{description}</span>
          ) : null}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-3 border-t border-slate-100 bg-slate-50/40 p-3.5">
        {children}
      </div>
    </details>
  )
}

function NumericConfig({ field, onChange }: { field: CrfFieldNode; onChange: (patch: Partial<CrfFieldNode>) => void }) {
  return (
    <div className="space-y-3">
      <label className="space-y-2 text-sm">
        <span className="font-medium text-slate-600">数值格式</span>
        <Select
          value={field.type === "integer" ? "integer" : "decimal"}
          onValueChange={(value) =>
            onChange({ type: value as "integer" | "decimal" })
          }
        >
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="decimal">允许小数</SelectItem>
            <SelectItem value="integer">仅整数</SelectItem>
          </SelectContent>
        </Select>
      </label>
      <label className="space-y-2 text-sm">
        <span className="font-medium text-slate-600">单位</span>
        <Input
          placeholder="如 kg、mmHg、×10^9/L"
          value={field.unit ?? ""}
          onChange={(event) => onChange({ unit: event.target.value || undefined })}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-2 text-sm">
          <span className="font-medium text-slate-600">最小值</span>
          <Input
            type="number"
            value={field.validation?.min ?? ""}
            onChange={(event) =>
              onChange({ validation: { ...field.validation, min: event.target.value === "" ? undefined : Number(event.target.value) } })
            }
          />
        </label>
        <label className="space-y-2 text-sm">
          <span className="font-medium text-slate-600">最大值</span>
          <Input
            type="number"
            value={field.validation?.max ?? ""}
            onChange={(event) =>
              onChange({ validation: { ...field.validation, max: event.target.value === "" ? undefined : Number(event.target.value) } })
            }
          />
        </label>
      </div>
      {field.type === "decimal" ? (
        <label className="space-y-2 text-sm">
          <span className="font-medium text-slate-600">小数位数</span>
          <Input
            type="number"
            min={0}
            max={6}
            placeholder="不限制"
            value={field.validation?.precision ?? ""}
            onChange={(event) =>
              onChange({
                validation: { ...field.validation, precision: event.target.value === "" ? undefined : Number(event.target.value) },
              })
            }
          />
        </label>
      ) : null}
    </div>
  )
}

function EditorConfig({ field, onChange }: { field: CrfFieldNode; onChange: (patch: Partial<CrfFieldNode>) => void }) {
  return (
    <div className="space-y-3">
      {field.type === "long_text" ? (
        <label className="space-y-2 text-sm">
          <span className="font-medium text-slate-600">输入框行数</span>
          <Input
            type="number"
            min={2}
            value={field.editor?.rows ?? 4}
            onChange={(event) => onChange({ editor: { ...field.editor, rows: Number(event.target.value) || 4 } })}
          />
        </label>
      ) : null}
      <label className="space-y-2 text-sm">
        <span className="font-medium text-slate-600">占位提示</span>
        <Input
          value={field.editor?.placeholder ?? ""}
          onChange={(event) => onChange({ editor: { ...field.editor, placeholder: event.target.value || undefined } })}
        />
      </label>
      <label className="space-y-2 text-sm">
        <span className="font-medium text-slate-600">帮助文案</span>
        <Input
          placeholder="展示在输入框下方"
          value={field.editor?.helpText ?? ""}
          onChange={(event) => onChange({ editor: { ...field.editor, helpText: event.target.value || undefined } })}
        />
      </label>
    </div>
  )
}

function TextValidationConfig({
  field,
  onChange,
}: {
  field: CrfFieldNode
  onChange: (patch: Partial<CrfFieldNode>) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3">
      <label className="space-y-2 text-sm">
        <span className="font-medium text-slate-600">最少字数</span>
        <Input
          type="number"
          min={0}
          placeholder="不限制"
          value={field.validation?.minLength ?? ""}
          onChange={(event) =>
            onChange({
              validation: {
                ...field.validation,
                minLength: event.target.value === "" ? undefined : Number(event.target.value),
              },
            })
          }
        />
      </label>
      <label className="space-y-2 text-sm">
        <span className="font-medium text-slate-600">最多字数</span>
        <Input
          type="number"
          min={1}
          placeholder="不限制"
          value={field.validation?.maxLength ?? ""}
          onChange={(event) =>
            onChange({
              validation: {
                ...field.validation,
                maxLength: event.target.value === "" ? undefined : Number(event.target.value),
              },
            })
          }
        />
      </label>
    </div>
  )
}

function OptionsEditor({ field, onChange }: { field: CrfFieldNode; onChange: (patch: Partial<CrfFieldNode>) => void }) {
  const options = field.options ?? []
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [showBulkInput, setShowBulkInput] = useState(false)
  const [bulkText, setBulkText] = useState("")

  const updateOption = (index: number, patch: Partial<CrfOption>) => {
    onChange({ options: options.map((option, i) => (i === index ? { ...option, ...patch } : option)) })
  }

  const nextOptionValue = (reserved = options) => {
    const used = new Set(reserved.map((option) => option.value))
    let index = reserved.length + 1
    while (used.has(`option_${index}`)) index += 1
    return `option_${index}`
  }

  const addOption = () => {
    onChange({
      options: [
        ...options,
        { label: `选项 ${options.length + 1}`, value: nextOptionValue() },
      ],
    })
  }

  const moveOption = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction
    if (nextIndex < 0 || nextIndex >= options.length) return
    const next = [...options]
    const [moved] = next.splice(index, 1)
    next.splice(nextIndex, 0, moved)
    onChange({ options: next })
  }

  const appendBulkOptions = () => {
    const labels = bulkText
      .split(/\r?\n/)
      .map((label) => label.trim())
      .filter(Boolean)
    if (labels.length === 0) return

    const next = [...options]
    for (const label of labels) {
      next.push({ label, value: nextOptionValue(next) })
    }
    onChange({ options: next })
    setBulkText("")
    setShowBulkInput(false)
  }

  const duplicateLabels = new Set(
    options
      .filter((option, index) =>
        options.some((candidate, candidateIndex) =>
          candidateIndex !== index &&
          candidate.label.trim() !== "" &&
          candidate.label.trim() === option.label.trim(),
        ),
      )
      .map((option) => option.label.trim()),
  )
  const duplicateValues = new Set(
    options
      .filter((option, index) =>
        options.some((candidate, candidateIndex) =>
          candidateIndex !== index &&
          candidate.value.trim() !== "" &&
          candidate.value.trim() === option.value.trim(),
        ),
      )
      .map((option) => option.value.trim()),
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-slate-500">一行一个选项，可上下调整顺序</div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 text-xs"
          onClick={addOption}
        >
          <Plus className="mr-1 h-3 w-3" />
          添加选项
        </Button>
      </div>
      {options.length === 0 ? (
        <div className="rounded-md border border-dashed bg-white p-4 text-center text-xs text-amber-600">
          至少需要一个选项
        </div>
      ) : null}
      <div className="space-y-2">
        {options.map((option, index) => (
          <div key={index} className="overflow-hidden rounded-md border bg-white">
            <div className="grid grid-cols-[1fr_auto] items-center gap-2 p-2">
              <Input
                className={cn(
                  "h-9 text-sm",
                  (!option.label.trim() || duplicateLabels.has(option.label.trim())) &&
                    "border-rose-400",
                )}
                aria-label={`选项 ${index + 1} 名称`}
                placeholder="请输入选项名称"
                value={option.label}
                onChange={(event) => updateOption(index, { label: event.target.value })}
              />
              <div className="flex items-center">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-7 text-slate-400"
                  aria-label={`上移选项 ${index + 1}`}
                  title="上移"
                  disabled={index === 0}
                  onClick={() => moveOption(index, -1)}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-7 text-slate-400"
                  aria-label={`下移选项 ${index + 1}`}
                  title="下移"
                  disabled={index === options.length - 1}
                  onClick={() => moveOption(index, 1)}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-7 text-slate-400 hover:text-rose-600"
                  aria-label={`删除选项 ${index + 1}`}
                  title="删除选项"
                  onClick={() => onChange({ options: options.filter((_, i) => i !== index) })}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            {showAdvanced ? (
              <div className="grid grid-cols-[1fr_92px] gap-2 border-t bg-slate-50 p-2">
                <label className="space-y-1 text-[11px] text-slate-500">
                  内部值
                  <Input
                    className={cn(
                      "h-8 font-mono text-xs",
                      (!option.value.trim() || duplicateValues.has(option.value.trim())) &&
                        "border-rose-400",
                    )}
                    value={option.value}
                    onChange={(event) => updateOption(index, { value: event.target.value })}
                  />
                </label>
                <label className="space-y-1 text-[11px] text-slate-500">
                  颜色
                  <Select
                    value={option.color ?? "__none"}
                    onValueChange={(value) =>
                      updateOption(index, { color: value === "__none" ? undefined : value })
                    }
                  >
                    <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none">无色</SelectItem>
                      {optionColors.map((color) => (
                        <SelectItem key={color.value} value={color.value}>
                          <span className="flex items-center gap-1.5">
                            <span className={cn("h-2.5 w-2.5 rounded-full", color.className)} />
                            {color.label}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
              </div>
            ) : null}
          </div>
        ))}
      </div>
      {duplicateLabels.size > 0 || duplicateValues.size > 0 ? (
        <div className="text-xs text-rose-600">选项名称和内部值不能重复</div>
      ) : null}
      {showBulkInput ? (
        <div className="space-y-2 rounded-md border border-dashed bg-white p-2.5">
          <textarea
            className="min-h-24 w-full rounded-md border border-input bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
            placeholder={"每行一个选项，例如：\n男\n女\n保密"}
            value={bulkText}
            onChange={(event) => setBulkText(event.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowBulkInput(false)}>
              取消
            </Button>
            <Button type="button" size="sm" onClick={appendBulkOptions}>添加这些选项</Button>
          </div>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-3 text-xs">
        <button
          type="button"
          className="text-primary hover:underline"
          onClick={() => setShowBulkInput((current) => !current)}
        >
          批量添加
        </button>
        <button
          type="button"
          className="text-slate-500 hover:text-slate-700 hover:underline"
          onClick={() => setShowAdvanced((current) => !current)}
        >
          {showAdvanced ? "隐藏内部值和颜色" : "编辑内部值和颜色"}
        </button>
      </div>
    </div>
  )
}

function ComputeConfig({
  field,
  scopeFields,
  onChange,
}: {
  field: CrfFieldNode
  scopeFields: CrfFieldNode[]
  onChange: (patch: Partial<CrfFieldNode>) => void
}) {
  const referencable = scopeFields.filter(
    (item) =>
      item.id !== field.id &&
      (item.type === "integer" || item.type === "decimal" || item.type === "computed" || item.type === "single_select"),
  )
  const availableKeys = scopeFields.filter((item) => item.id !== field.id).map((item) => item.key)
  const expression = field.compute?.expression ?? ""
  const expressionError = expression ? validateExpression(expression, availableKeys) : null

  return (
    <div className="space-y-3">
      <textarea
        className="min-h-16 w-full rounded-md border border-input bg-white px-3 py-2 font-mono text-sm outline-none focus:ring-2 focus:ring-ring"
        placeholder="如：weight / (height / 100) / (height / 100)"
        value={expression}
        onChange={(event) => onChange({ compute: { ...field.compute, expression: event.target.value } })}
      />
      {expression ? (
        expressionError ? (
          <div className="text-xs text-rose-600">{expressionError}</div>
        ) : (
          <div className="text-xs text-emerald-600">计算规则有效</div>
        )
      ) : (
        <div className="text-xs text-slate-400">支持 + - * / 和括号，点击下方字段插入引用</div>
      )}
      {referencable.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {referencable.map((item) => (
            <button
              key={item.id}
              type="button"
              className="rounded-full border border-violet-200 bg-white px-2.5 py-1 text-xs text-violet-700 hover:bg-violet-100"
              title={`插入 ${item.key}`}
              onClick={() =>
                onChange({
                  compute: { ...field.compute, expression: expression ? `${expression} ${item.key}` : item.key },
                })
              }
            >
              {item.label}
              <span className="ml-1 font-mono text-violet-400">{item.key}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="text-xs text-slate-400">当前没有可引用的数值、单选或计算字段</div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-2 text-sm">
          <span className="font-medium text-slate-600">小数位数</span>
          <Input
            type="number"
            min={0}
            max={6}
            placeholder="不限制"
            value={field.compute?.precision ?? ""}
            onChange={(event) =>
              onChange({
                compute: {
                  expression,
                  ...field.compute,
                  precision: event.target.value === "" ? undefined : Number(event.target.value),
                },
              })
            }
          />
        </label>
        <label className="space-y-2 text-sm">
          <span className="font-medium text-slate-600">单位</span>
          <Input value={field.unit ?? ""} onChange={(event) => onChange({ unit: event.target.value || undefined })} />
        </label>
      </div>
    </div>
  )
}

function VisibilityEditor({
  field,
  scopeFields,
  onChange,
}: {
  field: CrfFieldNode
  scopeFields: CrfFieldNode[]
  onChange: (patch: Partial<CrfFieldNode>) => void
}) {
  const candidates = scopeFields.filter((item) => item.id !== field.id && item.type !== "detail_table")
  const rule = field.visibility
  const targetField = candidates.find((item) => item.key === rule?.field)

  const updateRule = (patch: Partial<CrfVisibilityRule>) => {
    onChange({ visibility: { field: "", operator: "eq", ...rule, ...patch } })
  }

  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 rounded-md bg-white px-3 py-2.5 text-sm font-medium text-slate-600">
        <Checkbox
          checked={Boolean(rule)}
          onCheckedChange={(checked) => {
            if (checked === true) {
              onChange({ visibility: { field: candidates[0]?.key ?? "", operator: "eq", value: "" } })
            } else {
              onChange({ visibility: undefined })
            }
          }}
        />
        启用条件显示
      </label>
      {rule ? (
        candidates.length === 0 ? (
          <div className="text-xs text-amber-600">同级没有可依赖的字段</div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <Select value={rule.field || undefined} onValueChange={(value) => updateRule({ field: value })}>
                <SelectTrigger className="h-9"><SelectValue placeholder="选择字段" /></SelectTrigger>
                <SelectContent>
                  {candidates.map((item) => (
                    <SelectItem key={item.id} value={item.key}>{item.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={rule.operator}
                onValueChange={(value) => updateRule({ operator: value as CrfVisibilityRule["operator"] })}
              >
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="eq">等于</SelectItem>
                  <SelectItem value="neq">不等于</SelectItem>
                  <SelectItem value="not_empty">已填写</SelectItem>
                  <SelectItem value="empty">未填写</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {rule.operator === "eq" || rule.operator === "neq" ? (
              targetField?.type === "boolean" ? (
                <Select value={String(rule.value ?? "")} onValueChange={(value) => updateRule({ value: value === "true" })}>
                  <SelectTrigger className="h-9"><SelectValue placeholder="选择值" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="true">是</SelectItem>
                    <SelectItem value="false">否</SelectItem>
                  </SelectContent>
                </Select>
              ) : targetField?.options?.length ? (
                <Select value={String(rule.value ?? "") || undefined} onValueChange={(value) => updateRule({ value })}>
                  <SelectTrigger className="h-9"><SelectValue placeholder="选择值" /></SelectTrigger>
                  <SelectContent>
                    {targetField.options.map((option) => (
                      <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  className="h-9"
                  placeholder="比较值"
                  value={String(rule.value ?? "")}
                  onChange={(event) => updateRule({ value: event.target.value })}
                />
              )
            ) : null}
            <div className="text-xs text-slate-400">满足条件时才显示本字段；隐藏字段不参与提交校验。</div>
          </div>
        )
      ) : null}
    </div>
  )
}

function DetailSettings({ field, onChange }: { field: CrfFieldNode; onChange: (patch: Partial<CrfFieldNode>) => void }) {
  const detailFields = field.detail?.fields ?? []

  return (
    <div className="space-y-3">
      <div className="rounded-md border border-cyan-200 bg-cyan-50/70 px-3 py-2.5 text-xs leading-5 text-cyan-800">
        当前包含 {detailFields.length} 个字段。请在左侧表单画布的明细卡片中添加、选择和排序字段。
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-2 text-sm">
          <span className="font-medium text-slate-600">最少行</span>
          <Input
            type="number"
            min={0}
            value={field.detail?.minRows ?? ""}
            onChange={(event) =>
              onChange({
                detail: {
                  fields: detailFields,
                  ...field.detail,
                  minRows: event.target.value === "" ? undefined : Number(event.target.value),
                },
              })
            }
          />
        </label>
        <label className="space-y-2 text-sm">
          <span className="font-medium text-slate-600">最多行</span>
          <Input
            type="number"
            min={1}
            value={field.detail?.maxRows ?? ""}
            onChange={(event) =>
              onChange({
                detail: {
                  fields: detailFields,
                  ...field.detail,
                  maxRows: event.target.value === "" ? undefined : Number(event.target.value),
                },
              })
            }
          />
        </label>
      </div>
      <div className="text-xs leading-5 text-slate-500">
        适用于合并用药、既往病史等需要录入多行内容的场景。
      </div>
    </div>
  )
}
