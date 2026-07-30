import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { Link, useBlocker, useNavigate, useParams } from "@tanstack/react-router"
import {
  AlertTriangle,
  ArrowLeft,
  Eye,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Send,
  Settings2,
  ShieldCheck,
  Trash2,
} from "lucide-react"

import { CrfFieldInput } from "@/components/crf/CrfFieldInput"
import { FieldConfigPanel, normalizeKey } from "@/components/crf/FieldConfigPanel"
import { FieldGridList } from "@/components/crf/FieldGridList"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  useCrfSchemasQuery,
  usePublishCrfSchemaMutation,
  useSaveCrfSchemaMutation,
} from "@/hooks/useApiData"
import { validateExpression } from "@/lib/crf-expression"
import {
  applyFieldDrop,
  createEmptyValues,
  createFieldNode,
  flattenCrfFields,
  isFieldVisible,
  resolveComputedValues,
  validateSchemaValues,
  type CrfFieldNode,
  type CrfNode,
  type CrfSchema,
  type CrfSectionNode,
} from "@/lib/crf"
import { cn } from "@/lib/utils"

function createDraftSchema(index: number): CrfSchema {
  return {
    schemaVersion: "1.0",
    id: crypto.randomUUID(),
    projectId: "ON101",
    code: `module_${index}`,
    name: "新模块",
    version: 1,
    status: "draft",
    category: "base",
    nodes: [
      {
        kind: "section",
        id: crypto.randomUUID(),
        title: "默认分组",
        children: [],
      },
    ],
  }
}

interface SelectedFieldContext {
  field: CrfFieldNode
  scopeFields: CrfFieldNode[]
  parentField?: CrfFieldNode
}

function findSelectedFieldContext(
  fields: CrfFieldNode[],
  selectedFieldId: string,
): SelectedFieldContext | undefined {
  const topLevelField = fields.find((field) => field.id === selectedFieldId)
  if (topLevelField) return { field: topLevelField, scopeFields: fields }

  for (const parentField of fields) {
    const detailFields = parentField.detail?.fields ?? []
    const detailField = detailFields.find((field) => field.id === selectedFieldId)
    if (detailField) {
      return { field: detailField, scopeFields: detailFields, parentField }
    }
  }
  return undefined
}

export function CrfDesignerPage() {
  const params = useParams({ from: "/app/crf/forms/$schemaId" })
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const schemasQuery = useCrfSchemasQuery("ON101")
  const saveSchemaMutation = useSaveCrfSchemaMutation()
  const publishMutation = usePublishCrfSchemaMutation()
  const [schema, setSchema] = useState<CrfSchema>(() => createDraftSchema(1))
  const [selectedFieldId, setSelectedFieldId] = useState("")
  const [mode, setMode] = useState<"edit" | "preview">("edit")
  const [lastSavedFingerprint, setLastSavedFingerprint] = useState("")

  const fields = useMemo(() => flattenCrfFields(schema.nodes), [schema.nodes])
  const selectedFieldContext = useMemo(
    () => findSelectedFieldContext(fields, selectedFieldId),
    [fields, selectedFieldId],
  )
  const selectedField = selectedFieldContext?.field
  const issues = useMemo(() => collectSchemaIssues(schema), [schema])
  const schemaFingerprint = useMemo(() => JSON.stringify(schema), [schema])
  const isDirty = schemaFingerprint !== lastSavedFingerprint
  const isNew = params.schemaId === "new"

  const loadedSchemaIdRef = useRef("")
  const allowNavigationRef = useRef(false)

  useEffect(() => {
    if (isNew) {
      if (loadedSchemaIdRef.current === "new") return
      loadedSchemaIdRef.current = "new"
      const draft = createDraftSchema((schemasQuery.data?.length ?? 0) + 1)
      setSchema(draft)
      setSelectedFieldId("")
      setLastSavedFingerprint("")
      return
    }

    if (loadedSchemaIdRef.current === params.schemaId) return
    const selected = schemasQuery.data?.find((item) => item.id === params.schemaId)
    if (!selected) return
    loadedSchemaIdRef.current = params.schemaId
    const loaded = { ...structuredClone(selected), category: "base" as const }
    setSchema(loaded)
    setSelectedFieldId(flattenCrfFields(loaded.nodes)[0]?.id ?? "")
    setLastSavedFingerprint(JSON.stringify(loaded))
  }, [isNew, params.schemaId, schemasQuery.data])

  useBlocker({
    disabled: !isDirty,
    enableBeforeUnload: isDirty,
    shouldBlockFn: () => {
      if (allowNavigationRef.current) return false
      return !window.confirm("当前模块还有未保存的修改，确定离开吗？")
    },
  })

  const updateSchemaMeta = useCallback(
    (patch: Partial<Pick<CrfSchema, "code" | "name" | "version">>) => {
      setSchema((current) => ({ ...current, ...patch, category: "base", status: "draft" }))
    },
    [],
  )

  const updateSelectedField = useCallback(
    (patch: Partial<CrfFieldNode>) => {
      if (!selectedFieldId) return
      setSchema((current) => ({
        ...current,
        status: "draft",
        nodes: updateFieldInNodes(current.nodes, selectedFieldId, patch),
      }))
    },
    [selectedFieldId],
  )

  const addField = useCallback(() => {
    const existingKeys = new Set(fields.map((field) => field.key))
    let index = fields.length + 1
    while (existingKeys.has(`field_${index}`)) index += 1

    const newField = createFieldNode({
      label: "新字段",
      key: `field_${index}`,
      type: "text",
      table: { width: 160 },
    })
    setSchema((current) => ({
      ...current,
      status: "draft",
      nodes: appendFieldToFirstSection(current.nodes, newField),
    }))
    setSelectedFieldId(newField.id)
    setMode("edit")
  }, [fields])

  const deleteSelectedField = useCallback(() => {
    if (!selectedField || !selectedFieldContext) return

    if (selectedFieldContext.parentField) {
      const parentField = selectedFieldContext.parentField
      const detailFields = parentField.detail?.fields ?? []
      const currentIndex = detailFields.findIndex((field) => field.id === selectedField.id)
      const nextSelection =
        detailFields[currentIndex + 1]?.id ??
        detailFields[currentIndex - 1]?.id ??
        parentField.id
      setSchema((current) => ({
        ...current,
        status: "draft",
        nodes: updateDetailFieldsInNodes(
          current.nodes,
          parentField.id,
          (currentFields) => currentFields.filter((field) => field.id !== selectedField.id),
        ),
      }))
      setSelectedFieldId(nextSelection)
      return
    }

    const currentIndex = fields.findIndex((field) => field.id === selectedField.id)
    const nextSelection =
      fields[currentIndex + 1]?.id ??
      fields[currentIndex - 1]?.id ??
      ""
    setSchema((current) => ({
      ...current,
      status: "draft",
      nodes: removeFieldFromNodes(current.nodes, selectedField.id),
    }))
    setSelectedFieldId(nextSelection)
  }, [fields, selectedField, selectedFieldContext])

  const saveSchema = useCallback(async () => {
    const saved = await saveSchemaMutation.mutateAsync({
      ...schema,
      category: "base",
      status: "draft",
    })
    setSchema(saved)
    setLastSavedFingerprint(JSON.stringify(saved))
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["crf-schemas"] }),
      queryClient.invalidateQueries({ queryKey: ["crf-visit-plan"] }),
      queryClient.invalidateQueries({ queryKey: ["crf-entry-tasks"] }),
    ])
    if (isNew) {
      allowNavigationRef.current = true
      await navigate({ to: "/crf/forms/$schemaId", params: { schemaId: saved.id } })
    }
  }, [isNew, navigate, queryClient, saveSchemaMutation, schema])

  useEffect(() => {
    const handleKeyboardSave = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault()
        if (!saveSchemaMutation.isPending) void saveSchema()
      }
    }
    window.addEventListener("keydown", handleKeyboardSave)
    return () => window.removeEventListener("keydown", handleKeyboardSave)
  }, [saveSchema, saveSchemaMutation.isPending])

  const publishSchema = async () => {
    if (issues.length > 0) return
    const published = await publishMutation.mutateAsync(schema.id)
    setSchema(published)
    setLastSavedFingerprint(JSON.stringify(published))
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["crf-schemas"] }),
      queryClient.invalidateQueries({ queryKey: ["crf-visit-plan"] }),
      queryClient.invalidateQueries({ queryKey: ["crf-entry-tasks"] }),
    ])
  }

  const handleFieldDrop = useCallback(
    (sourceId: string, targetId: string, zone: Parameters<typeof applyFieldDrop>[3]) => {
      setSchema((current) => ({
        ...current,
        status: "draft",
        nodes: applyFieldDrop(current.nodes, sourceId, targetId, zone),
      }))
    },
    [],
  )

  const handleFieldReorder = useCallback((fieldId: string, direction: -1 | 1) => {
    setSchema((current) => ({
      ...current,
      status: "draft",
      nodes: reorderFieldInFirstSection(current.nodes, fieldId, direction),
    }))
  }, [])

  const addDetailField = useCallback((parentFieldId: string) => {
    const parentField = fields.find((field) => field.id === parentFieldId)
    if (!parentField) return
    const detailFields = parentField.detail?.fields ?? []
    const existingKeys = new Set(detailFields.map((field) => field.key))
    let index = detailFields.length + 1
    while (existingKeys.has(`col_${index}`)) index += 1

    const newField = createFieldNode({
      label: "新字段",
      key: `col_${index}`,
      type: "text",
      table: { width: 140 },
    })
    setSchema((current) => ({
      ...current,
      status: "draft",
      nodes: updateDetailFieldsInNodes(
        current.nodes,
        parentFieldId,
        (currentFields) => [...currentFields, newField],
      ),
    }))
    setSelectedFieldId(newField.id)
  }, [fields])

  const reorderDetailField = useCallback(
    (parentFieldId: string, fieldId: string, direction: -1 | 1) => {
      setSchema((current) => ({
        ...current,
        status: "draft",
        nodes: updateDetailFieldsInNodes(current.nodes, parentFieldId, (currentFields) => {
          const index = currentFields.findIndex((field) => field.id === fieldId)
          const nextIndex = index + direction
          if (index < 0 || nextIndex < 0 || nextIndex >= currentFields.length) {
            return currentFields
          }
          const next = [...currentFields]
          const [moved] = next.splice(index, 1)
          next.splice(nextIndex, 0, moved)
          return next
        }),
      }))
    },
    [],
  )

  return (
    <Card className="min-h-[calc(100vh-124px)]">
      <CardHeader className="border-b border-slate-100 bg-white/90 p-3 sm:px-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="ghost" size="icon" className="h-9 w-9 text-slate-500">
            <Link to="/crf/forms" aria-label="返回模块库" title="返回模块库">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div className="h-5 w-px bg-slate-200" />
          <Input
            aria-label="模块名称"
            className="h-9 min-w-[180px] max-w-md flex-1 border-transparent bg-transparent px-2 text-base font-semibold shadow-none hover:border-slate-200 focus-visible:border-input sm:text-lg"
            value={schema.name}
            onChange={(event) => updateSchemaMeta({ name: event.target.value })}
          />
          <Badge
            className={
              schema.status === "published"
                ? "bg-emerald-100 text-emerald-700"
                : "bg-amber-100 text-amber-700"
            }
          >
            {schema.status === "published" ? "已发布" : "草稿"}
          </Badge>
          <span
            className={cn(
              "mr-auto text-xs",
              isDirty ? "text-amber-600" : "text-emerald-600",
            )}
          >
            {isDirty ? "有未保存修改" : "已保存"}
          </span>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setMode((current) => current === "edit" ? "preview" : "edit")}
          >
            {mode === "edit" ? <Eye className="mr-1.5 h-4 w-4" /> : <Pencil className="mr-1.5 h-4 w-4" />}
            {mode === "edit" ? "预览" : "继续编辑"}
          </Button>
          <ModuleSettings
            schema={schema}
            fieldCount={fields.length}
            onChange={updateSchemaMeta}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void saveSchema()}
            disabled={saveSchemaMutation.isPending || !isDirty}
            title="保存（⌘/Ctrl + S）"
          >
            <Save className="mr-1.5 h-4 w-4" />
            {saveSchemaMutation.isPending ? "保存中" : "保存"}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void publishSchema()}
            disabled={
              publishMutation.isPending ||
              isNew ||
              isDirty ||
              schema.status === "published" ||
              issues.length > 0
            }
            title={
              isDirty
                ? "请先保存修改"
                : issues.length > 0
                  ? "请先解决配置问题"
                  : undefined
            }
          >
            <Send className="mr-1.5 h-4 w-4" />
            发布
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <div className="grid min-h-[calc(100vh-182px)] xl:grid-cols-[minmax(0,1fr)_360px]">
          <main className="min-w-0 bg-slate-100/65 p-4 sm:p-6">
            {issues.length > 0 && fields.length > 0 ? (
              <div className="mx-auto mb-4 max-w-4xl overflow-hidden rounded-md border border-amber-200 bg-amber-50">
                <div className="flex items-center gap-2 px-3.5 py-2.5 text-sm font-semibold text-amber-800">
                  <AlertTriangle className="h-4 w-4" />
                  发布前需要处理 {issues.length} 个问题
                </div>
                <ul className="border-t border-amber-200/70 px-8 py-2 text-xs leading-6 text-amber-700">
                  {issues.slice(0, 3).map((issue, index) => <li key={index}>{issue}</li>)}
                  {issues.length > 3 ? <li>以及另外 {issues.length - 3} 个问题</li> : null}
                </ul>
              </div>
            ) : null}

            <div className="mx-auto max-w-4xl">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-700">
                    {mode === "edit" ? "表单画布" : "试填预览"}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {mode === "edit"
                      ? "点击字段进行配置，拖动字段调整顺序或并排展示"
                      : "可以直接填写，验证条件显示和计算效果"}
                  </div>
                </div>
                {mode === "edit" ? (
                  <Button type="button" size="sm" onClick={addField}>
                    <Plus className="mr-1.5 h-4 w-4" />
                    添加字段
                  </Button>
                ) : null}
              </div>

              <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center gap-3 border-b border-slate-100 bg-gradient-to-r from-emerald-50/80 via-white to-sky-50/70 px-5 py-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-800">{schema.name || "未命名模块"}</div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      共 {fields.length} 个字段
                    </div>
                  </div>
                </div>

                <div className="min-h-[430px] p-4 sm:p-6">
                  {mode === "preview" ? (
                    <SchemaPreview schema={schema} />
                  ) : fields.length > 0 ? (
                    <div className="space-y-4">
                      <FieldGridList
                        fields={fields}
                        selectedFieldId={selectedFieldId}
                        onSelect={setSelectedFieldId}
                        onDrop={handleFieldDrop}
                        onReorder={handleFieldReorder}
                        onAddDetailField={addDetailField}
                        onReorderDetailField={reorderDetailField}
                      />
                      <button
                        type="button"
                        className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-slate-300 py-3 text-sm text-slate-500 transition-colors hover:border-primary/50 hover:bg-primary/5 hover:text-primary"
                        onClick={addField}
                      >
                        <Plus className="h-4 w-4" />
                        继续添加字段
                      </button>
                    </div>
                  ) : (
                    <div className="flex min-h-[360px] flex-col items-center justify-center text-center">
                      <div className="flex h-12 w-12 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <Plus className="h-6 w-6" />
                      </div>
                      <div className="mt-4 font-semibold text-slate-700">从第一个字段开始</div>
                      <div className="mt-1 max-w-xs text-sm leading-6 text-slate-500">
                        添加字段后，在右侧设置名称、类型和选项。所有字段都使用同一套添加方式。
                      </div>
                      <Button type="button" className="mt-4" onClick={addField}>
                        <Plus className="mr-1.5 h-4 w-4" />
                        添加字段
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </main>

          <aside className="min-w-0 overflow-hidden border-t border-slate-200 bg-white xl:sticky xl:top-[108px] xl:h-[calc(100vh-124px)] xl:border-l xl:border-t-0">
            <div className="flex h-full flex-col">
              <div className="flex min-h-[72px] items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800">
                    {selectedFieldContext?.parentField ? "明细字段配置" : selectedField ? "字段配置" : "设计提示"}
                  </div>
                  <div className="mt-1 truncate text-xs text-slate-500">
                    {selectedFieldContext?.parentField
                      ? `${selectedFieldContext.parentField.label} / ${selectedField?.label}`
                      : selectedField?.label ?? "先在画布中添加或选择字段"}
                  </div>
                </div>
                {selectedField ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    onClick={deleteSelectedField}
                    aria-label={`删除${selectedField.label}`}
                    title="删除字段"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                ) : null}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
                {selectedField ? (
                  <FieldConfigPanel
                    key={selectedField.id}
                    field={selectedField}
                    scopeFields={selectedFieldContext?.scopeFields ?? fields}
                    isSubField={Boolean(selectedFieldContext?.parentField)}
                    onChange={updateSelectedField}
                  />
                ) : (
                  <div className="rounded-md border border-dashed bg-slate-50 px-5 py-8 text-center">
                    <Settings2 className="mx-auto h-6 w-6 text-slate-300" />
                    <div className="mt-3 text-sm font-medium text-slate-600">暂无选中字段</div>
                    <div className="mt-1 text-xs leading-5 text-slate-400">
                      添加字段后，这里会显示与字段类型对应的设置。
                    </div>
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      </CardContent>
    </Card>
  )
}

function ModuleSettings({
  schema,
  fieldCount,
  onChange,
}: {
  schema: CrfSchema
  fieldCount: number
  onChange: (patch: Partial<Pick<CrfSchema, "code" | "name" | "version">>) => void
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm">
          <Settings2 className="mr-1.5 h-4 w-4" />
          模块设置
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80" align="end">
        <div className="mb-3">
          <div className="font-semibold text-slate-700">模块设置</div>
          <div className="mt-1 text-xs text-slate-400">技术信息默认收纳在这里</div>
        </div>
        <div className="space-y-3">
          <label className="space-y-1.5 text-sm">
            <span className="font-medium text-slate-600">模块编码</span>
            <Input
              className="font-mono text-xs"
              value={schema.code}
              onChange={(event) => onChange({ code: normalizeKey(event.target.value) })}
            />
          </label>
          <label className="space-y-1.5 text-sm">
            <span className="font-medium text-slate-600">版本</span>
            <Input
              type="number"
              min={1}
              value={schema.version}
              onChange={(event) => onChange({ version: Number(event.target.value) || 1 })}
            />
          </label>
          <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-500">
            当前模块包含 {fieldCount} 个字段
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** 设计器内的实时预览：可以直接试填，计算字段和条件显示即时生效。 */
function SchemaPreview({ schema }: { schema: CrfSchema }) {
  const [values, setValues] = useState<Record<string, unknown>>(() => createEmptyValues(schema))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [checked, setChecked] = useState(false)

  const displayValues = useMemo(() => resolveComputedValues(schema, values), [schema, values])
  const visibleFields = useMemo(
    () => flattenCrfFields(schema.nodes).filter((field) => isFieldVisible(field, displayValues)),
    [schema.nodes, displayValues],
  )

  const runValidation = () => {
    setErrors(validateSchemaValues(schema, displayValues))
    setChecked(true)
  }

  const reset = () => {
    setValues(createEmptyValues(schema))
    setErrors({})
    setChecked(false)
  }

  const errorCount = Object.keys(errors).length

  if (visibleFields.length === 0) {
    return (
      <div className="flex min-h-[320px] items-center justify-center text-sm text-slate-400">
        还没有可以预览的字段
      </div>
    )
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div className="text-xs text-slate-500">试填内容不会保存</div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={reset}>
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            清空
          </Button>
          <Button type="button" size="sm" onClick={runValidation}>
            <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
            模拟提交
          </Button>
        </div>
      </div>
      {checked ? (
        errorCount > 0 ? (
          <div className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
            共 {errorCount} 处未通过校验
          </div>
        ) : (
          <div className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
            全部校验通过
          </div>
        )
      ) : null}
      <div className="crf-grid">
        {visibleFields.map((field) => (
          <CrfFieldInput
            key={field.id}
            field={field}
            value={displayValues[field.key]}
            error={checked ? errors[field.key] : undefined}
            errors={checked ? errors : undefined}
            onChange={(nextValue) => {
              setValues((current) => {
                const next = { ...current, [field.key]: nextValue }
                if (checked) {
                  setErrors(validateSchemaValues(schema, resolveComputedValues(schema, next)))
                }
                return next
              })
            }}
          />
        ))}
      </div>
    </div>
  )
}

/** 发布前的模块完整性检查。 */
function collectSchemaIssues(schema: CrfSchema): string[] {
  const issues: string[] = []
  const fields = flattenCrfFields(schema.nodes)
  if (fields.length === 0) issues.push("模块至少需要一个字段")

  const checkScope = (scopeFields: CrfFieldNode[], scopeName: string) => {
    const seenKeys = new Map<string, number>()
    for (const field of scopeFields) {
      seenKeys.set(field.key, (seenKeys.get(field.key) ?? 0) + 1)
    }
    for (const [key, count] of seenKeys) {
      if (count > 1) issues.push(`${scopeName}存在重复的字段标识「${key}」`)
    }

    for (const field of scopeFields) {
      const name = `${scopeName}字段「${field.label || field.key}」`
      if (!field.label.trim()) issues.push(`${scopeName}存在未命名字段（${field.key}）`)
      if (!field.key.trim()) issues.push(`${name}缺少字段标识`)
      if (
        (field.type === "single_select" || field.type === "multi_select") &&
        !(field.options?.length)
      ) {
        issues.push(`${name}还没有配置选项`)
      }
      if (field.type === "single_select" || field.type === "multi_select") {
        const labels = field.options?.map((option) => option.label.trim()).filter(Boolean) ?? []
        const values = field.options?.map((option) => option.value.trim()).filter(Boolean) ?? []
        if (new Set(labels).size !== labels.length) issues.push(`${name}存在重复的选项名称`)
        if (new Set(values).size !== values.length) issues.push(`${name}存在重复的选项内部值`)
        if (field.options?.some((option) => !option.label.trim() || !option.value.trim())) {
          issues.push(`${name}存在未填写完整的选项`)
        }
      }
      if (field.type === "computed") {
        const availableKeys = scopeFields
          .filter((item) => item.id !== field.id)
          .map((item) => item.key)
        const error = validateExpression(field.compute?.expression ?? "", availableKeys)
        if (error) issues.push(`${name}的计算规则无效：${error}`)
      }
      if (
        field.visibility?.field &&
        !scopeFields.some((item) => item.key === field.visibility?.field)
      ) {
        issues.push(`${name}依赖的字段「${field.visibility.field}」不存在`)
      }
    }
  }

  checkScope(fields, "")

  for (const field of fields) {
    if (field.type !== "detail_table") continue
    const subFields = field.detail?.fields ?? []
    if (subFields.length === 0) {
      issues.push(`明细「${field.label}」还没有字段`)
      continue
    }
    checkScope(subFields, `明细「${field.label}」内`)
  }

  return issues
}

function updateFieldInNodes(
  nodes: CrfNode[],
  fieldId: string,
  patch: Partial<CrfFieldNode>,
): CrfNode[] {
  return nodes.map((node) => {
    if (node.kind === "field") {
      if (node.id === fieldId) return { ...node, ...patch }
      if (node.detail?.fields.some((field) => field.id === fieldId)) {
        return {
          ...node,
          detail: {
            ...node.detail,
            fields: node.detail.fields.map((field) =>
              field.id === fieldId ? { ...field, ...patch } : field,
            ),
          },
        }
      }
      return node
    }
    return { ...node, children: updateFieldInNodes(node.children, fieldId, patch) }
  })
}

function updateDetailFieldsInNodes(
  nodes: CrfNode[],
  parentFieldId: string,
  updateFields: (fields: CrfFieldNode[]) => CrfFieldNode[],
): CrfNode[] {
  return nodes.map((node) => {
    if (node.kind === "field") {
      if (node.id !== parentFieldId) return node
      return {
        ...node,
        detail: {
          ...node.detail,
          fields: updateFields(node.detail?.fields ?? []),
        },
      }
    }
    return {
      ...node,
      children: updateDetailFieldsInNodes(node.children, parentFieldId, updateFields),
    }
  })
}

function appendFieldToFirstSection(nodes: CrfNode[], field: CrfFieldNode): CrfNode[] {
  if (nodes[0]?.kind === "section") {
    const [first, ...rest] = nodes
    return [{ ...first, children: [...first.children, field] }, ...rest]
  }
  const section: CrfSectionNode = {
    kind: "section",
    id: crypto.randomUUID(),
    title: "默认分组",
    children: [field],
  }
  return [section, ...nodes]
}

function removeFieldFromNodes(nodes: CrfNode[], fieldId: string): CrfNode[] {
  return nodes
    .map((node) =>
      node.kind === "field"
        ? node
        : { ...node, children: removeFieldFromNodes(node.children, fieldId) },
    )
    .filter((node) => node.kind !== "field" || node.id !== fieldId)
}

function reorderFieldInFirstSection(
  nodes: CrfNode[],
  fieldId: string,
  direction: -1 | 1,
): CrfNode[] {
  if (nodes[0]?.kind !== "section") return nodes
  const [first, ...rest] = nodes
  const index = first.children.findIndex(
    (node) => node.kind === "field" && node.id === fieldId,
  )
  const nextIndex = index + direction
  if (index < 0 || nextIndex < 0 || nextIndex >= first.children.length) return nodes
  const children = [...first.children]
  const [moved] = children.splice(index, 1)
  children.splice(nextIndex, 0, moved)
  return [{ ...first, children }, ...rest]
}
