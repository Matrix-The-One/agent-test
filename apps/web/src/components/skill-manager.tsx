import { useMemo, useState } from 'react'
import { PencilLine, Plus, Trash2 } from 'lucide-react'
import { useForm, type UseFormSetError } from 'react-hook-form'
import { z } from 'zod'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import {
  SKILL_INPUT_SCHEMA_PLACEHOLDER,
  SKILL_OUTPUT_SCHEMA_PLACEHOLDER,
} from '@/lib/skill-json-schema'
import {
  countEnabledSkillFiles,
  createSkillFileDraft,
  createSkillScriptDraft,
  normalizeSkillDefinition,
  normalizeSkillFileDefinition,
  normalizeSkillScriptDefinition,
  SKILL_SCRIPT_LANGUAGE_OPTIONS,
  validateSkillPackage,
} from '@/lib/skill-package'
import type {
  SkillDefinition,
  SkillPackageFileDefinition,
  SkillScriptDefinition,
  SkillScriptLanguage,
} from '@/types/playground'

const skillSchema = z.object({
  name: z.string().min(1, '请填写 skill 名称'),
  description: z.string().min(1, '请填写 skill 描述'),
  instructions: z.string().min(1, '请填写 skill 指令正文'),
})

type SkillFormValues = z.infer<typeof skillSchema>

type SkillManagerProps = {
  skills: SkillDefinition[]
  onAdd: (skill: SkillDefinition) => void
  onUpdate: (skill: SkillDefinition) => void
  onDelete: (skillId: string) => void
  onToggle: (skillId: string) => void
}

const defaultValues: SkillFormValues = {
  name: '',
  description: '',
  instructions: '',
}

export function SkillManager({
  skills,
  onAdd,
  onDelete,
  onToggle,
  onUpdate,
}: SkillManagerProps) {
  const [open, setOpen] = useState(false)
  const [editingSkill, setEditingSkill] = useState<SkillDefinition | null>(null)
  const [scriptsDraft, setScriptsDraft] = useState<SkillScriptDefinition[]>([])
  const [referencesDraft, setReferencesDraft] = useState<SkillPackageFileDefinition[]>([])
  const [assetsDraft, setAssetsDraft] = useState<SkillPackageFileDefinition[]>([])
  const [agentsDraft, setAgentsDraft] = useState<SkillPackageFileDefinition[]>([])
  const [draftError, setDraftError] = useState<string | null>(null)

  const form = useForm<SkillFormValues>({
    defaultValues,
  })

  const normalizedSkills = useMemo(
    () => skills.map((skill) => normalizeSkillDefinition(skill)),
    [skills],
  )

  const resetPackageDrafts = (skill?: SkillDefinition | null) => {
    const normalized = normalizeSkillDefinition(skill ?? undefined)

    setScriptsDraft(normalized.scripts)
    setReferencesDraft(normalized.references)
    setAssetsDraft(normalized.assets)
    setAgentsDraft(normalized.agents)
  }

  const openForCreate = () => {
    setEditingSkill(null)
    setDraftError(null)
    form.reset(defaultValues)
    resetPackageDrafts(null)
    setOpen(true)
  }

  const openForEdit = (skill: SkillDefinition) => {
    const normalized = normalizeSkillDefinition(skill)

    setEditingSkill(normalized)
    setDraftError(null)
    form.reset({
      name: normalized.name,
      description: normalized.description,
      instructions: normalized.instructions,
    })
    resetPackageDrafts(normalized)
    setOpen(true)
  }

  const handleSubmit = form.handleSubmit((values) => {
    const parsedValues = skillSchema.safeParse(values)
    if (!parsedValues.success) {
      applySkillFormIssues(parsedValues.error.issues, form.setError)
      return
    }

    form.clearErrors()

    const nextSkill = normalizeSkillDefinition({
      id: editingSkill?.id ?? crypto.randomUUID(),
      enabled: editingSkill?.enabled ?? true,
      name: parsedValues.data.name.trim(),
      description: parsedValues.data.description.trim(),
      instructions: parsedValues.data.instructions.trim(),
      scripts: scriptsDraft.map((script) => normalizeSkillScriptDefinition(script)),
      references: referencesDraft.map((file) => normalizeSkillFileDefinition(file)),
      assets: assetsDraft.map((file) => normalizeSkillFileDefinition(file)),
      agents: agentsDraft.map((file) => normalizeSkillFileDefinition(file)),
    })

    const packageError = validateSkillPackage(nextSkill)
    if (packageError) {
      setDraftError(packageError)
      return
    }

    if (editingSkill) {
      onUpdate(nextSkill)
    } else {
      onAdd(nextSkill)
    }

    setOpen(false)
  })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Skills</h3>
          <p className="text-sm text-muted-foreground">
            现在的 skill 支持常见目录结构：`scripts/`、`references/`、`assets/`、`agents/`。
          </p>
        </div>
        <Button size="sm" onClick={openForCreate}>
          <Plus className="h-4 w-4" />
          新建 Skill
        </Button>
      </div>

      <div className="space-y-3">
        {normalizedSkills.map((skill) => (
          <Card key={skill.id}>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <div className="space-y-1">
                    <CardTitle className="text-base">{skill.name}</CardTitle>
                    <CardDescription>{skill.description}</CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant={skill.enabled ? 'default' : 'outline'}>
                      {skill.enabled ? '已启用' : '未启用'}
                    </Badge>
                    <Badge variant="secondary">
                      scripts/{countEnabledSkillFiles(skill.scripts)}
                    </Badge>
                    <Badge variant="secondary">
                      references/{countEnabledSkillFiles(skill.references)}
                    </Badge>
                    <Badge variant="secondary">
                      assets/{countEnabledSkillFiles(skill.assets)}
                    </Badge>
                    <Badge variant="secondary">
                      agents/{countEnabledSkillFiles(skill.agents)}
                    </Badge>
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="line-clamp-3 whitespace-pre-wrap text-sm text-muted-foreground">
                {skill.instructions}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onToggle(skill.id)}
                >
                  {skill.enabled ? '停用' : '启用'}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => openForEdit(skill)}>
                  <PencilLine className="h-4 w-4" />
                  编辑
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  onClick={() => onDelete(skill.id)}
                >
                  <Trash2 className="h-4 w-4" />
                  删除
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}

        {normalizedSkills.length === 0 ? (
          <Card>
            <CardContent className="pt-6 text-sm text-muted-foreground">
              还没有 Skill。你可以先创建一个带 `references/guide.md` 或 `scripts/echo.py`
              的练习技能。
            </CardContent>
          </Card>
        ) : null}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>{editingSkill ? '编辑 Skill' : '新建 Skill'}</DialogTitle>
            <DialogDescription>
              Skill 会被组装成一个临时 package：脚本可作为动态 Tool 执行，references / assets /
              agents 可按需暴露给 Agent。
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-4" onSubmit={handleSubmit}>
            <Tabs defaultValue="basic">
              <TabsList className="grid w-full grid-cols-5">
                <TabsTrigger value="basic">Basic</TabsTrigger>
                <TabsTrigger value="scripts">scripts/</TabsTrigger>
                <TabsTrigger value="references">references/</TabsTrigger>
                <TabsTrigger value="assets">assets/</TabsTrigger>
                <TabsTrigger value="agents">agents/</TabsTrigger>
              </TabsList>

              <div className="max-h-[62vh] overflow-y-auto pr-2">
                <TabsContent value="basic" className="space-y-4 pt-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">名称</label>
                    <Input
                      {...form.register('name')}
                      placeholder="例如：Frontend Reviewer"
                    />
                    {form.formState.errors.name ? (
                      <p className="text-xs text-destructive">
                        {form.formState.errors.name.message}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium">描述</label>
                    <Input
                      {...form.register('description')}
                      placeholder="一句话说明这个 skill 适用于什么场景"
                    />
                    {form.formState.errors.description ? (
                      <p className="text-xs text-destructive">
                        {form.formState.errors.description.message}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium">指令正文</label>
                    <Textarea
                      {...form.register('instructions')}
                      rows={10}
                      placeholder="例如：当用户要求评审前端实现时，先概述结构，再指出最小可回滚改动。"
                    />
                    {form.formState.errors.instructions ? (
                      <p className="text-xs text-destructive">
                        {form.formState.errors.instructions.message}
                      </p>
                    ) : null}
                  </div>
                </TabsContent>

                <TabsContent value="scripts" className="space-y-4 pt-4">
                  <SkillScriptEditor
                    scripts={scriptsDraft}
                    onAdd={(language) => {
                      setDraftError(null)
                      setScriptsDraft((current) => [
                        ...current,
                        createSkillScriptDraft(language, current),
                      ])
                    }}
                    onChange={(scriptId, patch) => {
                      setDraftError(null)
                      setScriptsDraft((current) =>
                        current.map((script) =>
                          script.id === scriptId ? { ...script, ...patch } : script,
                        ),
                      )
                    }}
                    onDelete={(scriptId) => {
                      setDraftError(null)
                      setScriptsDraft((current) =>
                        current.filter((script) => script.id !== scriptId),
                      )
                    }}
                    onToggle={(scriptId) => {
                      setDraftError(null)
                      setScriptsDraft((current) =>
                        current.map((script) =>
                          script.id === scriptId
                            ? { ...script, enabled: !script.enabled }
                            : script,
                        ),
                      )
                    }}
                  />
                </TabsContent>

                <TabsContent value="references" className="space-y-4 pt-4">
                  <SkillFileEditor
                    directory="references"
                    title="Reference Files"
                    helper="适合放补充文档、规范、领域知识。暴露后，Agent 可通过 read_skill_package_file 按需读取。"
                    files={referencesDraft}
                    onAdd={() => {
                      setDraftError(null)
                      setReferencesDraft((current) => [
                        ...current,
                        createSkillFileDraft('references', current),
                      ])
                    }}
                    onChange={(fileId, patch) => {
                      setDraftError(null)
                      setReferencesDraft((current) =>
                        current.map((file) =>
                          file.id === fileId ? { ...file, ...patch } : file,
                        ),
                      )
                    }}
                    onDelete={(fileId) => {
                      setDraftError(null)
                      setReferencesDraft((current) =>
                        current.filter((file) => file.id !== fileId),
                      )
                    }}
                    onToggle={(fileId) => {
                      setDraftError(null)
                      setReferencesDraft((current) =>
                        current.map((file) =>
                          file.id === fileId ? { ...file, enabled: !file.enabled } : file,
                        ),
                      )
                    }}
                  />
                </TabsContent>

                <TabsContent value="assets" className="space-y-4 pt-4">
                  <SkillFileEditor
                    directory="assets"
                    title="Asset Files"
                    helper="适合放模板、样板代码、输出骨架。脚本运行时也能以相对路径读取它们。"
                    files={assetsDraft}
                    onAdd={() => {
                      setDraftError(null)
                      setAssetsDraft((current) => [
                        ...current,
                        createSkillFileDraft('assets', current),
                      ])
                    }}
                    onChange={(fileId, patch) => {
                      setDraftError(null)
                      setAssetsDraft((current) =>
                        current.map((file) =>
                          file.id === fileId ? { ...file, ...patch } : file,
                        ),
                      )
                    }}
                    onDelete={(fileId) => {
                      setDraftError(null)
                      setAssetsDraft((current) =>
                        current.filter((file) => file.id !== fileId),
                      )
                    }}
                    onToggle={(fileId) => {
                      setDraftError(null)
                      setAssetsDraft((current) =>
                        current.map((file) =>
                          file.id === fileId ? { ...file, enabled: !file.enabled } : file,
                        ),
                      )
                    }}
                  />
                </TabsContent>

                <TabsContent value="agents" className="space-y-4 pt-4">
                  <SkillFileEditor
                    directory="agents"
                    title="Agent Metadata Files"
                    helper="最常见的是 agents/openai.yaml。暴露后，Agent 可读取这些元数据；脚本也能直接读取。"
                    files={agentsDraft}
                    onAdd={() => {
                      setDraftError(null)
                      setAgentsDraft((current) => [
                        ...current,
                        createSkillFileDraft('agents', current),
                      ])
                    }}
                    onChange={(fileId, patch) => {
                      setDraftError(null)
                      setAgentsDraft((current) =>
                        current.map((file) =>
                          file.id === fileId ? { ...file, ...patch } : file,
                        ),
                      )
                    }}
                    onDelete={(fileId) => {
                      setDraftError(null)
                      setAgentsDraft((current) =>
                        current.filter((file) => file.id !== fileId),
                      )
                    }}
                    onToggle={(fileId) => {
                      setDraftError(null)
                      setAgentsDraft((current) =>
                        current.map((file) =>
                          file.id === fileId ? { ...file, enabled: !file.enabled } : file,
                        ),
                      )
                    }}
                  />
                </TabsContent>
              </div>
            </Tabs>

            {draftError ? (
              <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                {draftError}
              </div>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                取消
              </Button>
              <Button type="submit">保存</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function applySkillFormIssues(
  issues: z.ZodIssue[],
  setError: UseFormSetError<SkillFormValues>,
) {
  issues.forEach((issue) => {
    const [field] = issue.path
    if (typeof field === 'string') {
      setError(field as keyof SkillFormValues, {
        type: 'manual',
        message: issue.message,
      })
    }
  })
}

type SkillScriptEditorProps = {
  scripts: SkillScriptDefinition[]
  onAdd: (language: SkillScriptLanguage) => void
  onChange: (
    scriptId: string,
    patch: Partial<SkillScriptDefinition>,
  ) => void
  onDelete: (scriptId: string) => void
  onToggle: (scriptId: string) => void
}

function SkillScriptEditor({
  scripts,
  onAdd,
  onChange,
  onDelete,
  onToggle,
}: SkillScriptEditorProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-muted/30 p-4">
        <div className="space-y-1 text-sm text-muted-foreground">
          <p className="font-medium text-foreground">脚本运行约定</p>
          <p>启用后的脚本会注册成动态 Tool，支持 `js`、`ts`、`py`。</p>
          <p>未配置 inputSchema 时，Agent 会继续把 `input` 字符串写入 stdin。</p>
          <p>配置 inputSchema 后，Agent 会按 JSON Schema 生成参数，脚本从 stdin 读取 JSON。</p>
          <p>配置 outputSchema 后，脚本需要向 stdout 输出合法 JSON，运行时会先校验再返回。</p>
          <p>
            运行目录会包含当前 skill 的 `scripts/`、`references/`、`assets/`、`agents/`。
          </p>
          <p>关闭暴露后，文件仍会保留在 package 中，方便其它脚本 import / 读取。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {SKILL_SCRIPT_LANGUAGE_OPTIONS.map((item) => (
            <Button key={item.value} type="button" size="sm" onClick={() => onAdd(item.value)}>
              <Plus className="h-4 w-4" />
              新增 {item.label}
            </Button>
          ))}
        </div>
      </div>

      {scripts.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            还没有脚本。你可以先加一个 `echo.py` 或 `generate.ts` 作为演示 Tool。
          </CardContent>
        </Card>
      ) : null}

      {scripts.map((script) => (
        <Card key={script.id}>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">scripts/{script.path || '(未命名)'}</CardTitle>
                <CardDescription>
                  {script.description || '脚本描述会显示在 Tool 说明里，帮助 Agent 判断是否调用。'}
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">{script.language}</Badge>
                {script.inputSchema.trim() ? (
                  <Badge variant="secondary">结构化入参</Badge>
                ) : null}
                {script.outputSchema.trim() ? (
                  <Badge variant="secondary">结构化出参</Badge>
                ) : null}
                <Badge variant={script.enabled ? 'default' : 'outline'}>
                  {script.enabled ? '暴露为 Tool' : '仅保留文件'}
                </Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_180px_auto_auto]">
              <div className="space-y-2">
                <label className="text-sm font-medium">文件路径（相对 scripts/）</label>
                <Input
                  value={script.path}
                  onChange={(event) => onChange(script.id, { path: event.target.value })}
                  placeholder="echo.py"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">语言</label>
                <select
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={script.language}
                  onChange={(event) =>
                    onChange(script.id, {
                      language: event.target.value as SkillScriptLanguage,
                    })
                  }
                >
                  {SKILL_SCRIPT_LANGUAGE_OPTIONS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <Button type="button" variant="outline" onClick={() => onToggle(script.id)}>
                  {script.enabled ? '取消暴露' : '暴露 Tool'}
                </Button>
              </div>
              <div className="flex items-end">
                <Button type="button" variant="ghost" onClick={() => onDelete(script.id)}>
                  <Trash2 className="h-4 w-4" />
                  删除
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">描述</label>
              <Input
                value={script.description}
                onChange={(event) =>
                  onChange(script.id, { description: event.target.value })
                }
                placeholder="例如：把输入内容格式化成 JSON 摘要"
              />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium">inputSchema（可选）</label>
                <Textarea
                  className="font-mono text-xs"
                  rows={10}
                  value={script.inputSchema}
                  onChange={(event) =>
                    onChange(script.id, { inputSchema: event.target.value })
                  }
                  placeholder={SKILL_INPUT_SCHEMA_PLACEHOLDER}
                />
                <p className="text-xs text-muted-foreground">
                  填写 JSON Schema 后，脚本 Tool 会暴露结构化入参；留空则继续使用旧版
                  `input: string`。
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">outputSchema（可选）</label>
                <Textarea
                  className="font-mono text-xs"
                  rows={10}
                  value={script.outputSchema}
                  onChange={(event) =>
                    onChange(script.id, { outputSchema: event.target.value })
                  }
                  placeholder={SKILL_OUTPUT_SCHEMA_PLACEHOLDER}
                />
                <p className="text-xs text-muted-foreground">
                  填写后，运行时会把 stdout 当作 JSON 解析并校验；不符合 schema 会报错。
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">脚本内容</label>
              <Textarea
                className="font-mono text-xs"
                rows={12}
                value={script.content}
                onChange={(event) => onChange(script.id, { content: event.target.value })}
              />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

type SkillFileEditorProps = {
  directory: 'references' | 'assets' | 'agents'
  title: string
  helper: string
  files: SkillPackageFileDefinition[]
  onAdd: () => void
  onChange: (
    fileId: string,
    patch: Partial<SkillPackageFileDefinition>,
  ) => void
  onDelete: (fileId: string) => void
  onToggle: (fileId: string) => void
}

function SkillFileEditor({
  directory,
  title,
  helper,
  files,
  onAdd,
  onChange,
  onDelete,
  onToggle,
}: SkillFileEditorProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-muted/30 p-4">
        <div className="space-y-1 text-sm text-muted-foreground">
          <p className="font-medium text-foreground">{title}</p>
          <p>{helper}</p>
          <p>关闭暴露后，文件仍会写入临时 skill package，但不会出现在 Agent 清单中。</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="secondary">已暴露 {countEnabledSkillFiles(files)}</Badge>
          <Button type="button" size="sm" onClick={onAdd}>
            <Plus className="h-4 w-4" />
            新增文件
          </Button>
        </div>
      </div>

      {files.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            还没有文件。可以先添加一个 `{directory}/example` 试试。
          </CardContent>
        </Card>
      ) : null}

      {files.map((file) => (
        <Card key={file.id}>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">{directory}/{file.path || '(未命名)'}</CardTitle>
                <CardDescription>
                  {file.description || '这段描述会帮助 Agent 判断是否读取该文件。'}
                </CardDescription>
              </div>
              <Badge variant={file.enabled ? 'default' : 'outline'}>
                {file.enabled ? '允许读取' : '仅保留文件'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto_auto]">
              <div className="space-y-2">
                <label className="text-sm font-medium">文件路径（相对 {directory}/）</label>
                <Input
                  value={file.path}
                  onChange={(event) => onChange(file.id, { path: event.target.value })}
                  placeholder="guide.md"
                />
              </div>
              <div className="flex items-end">
                <Button type="button" variant="outline" onClick={() => onToggle(file.id)}>
                  {file.enabled ? '取消暴露' : '允许读取'}
                </Button>
              </div>
              <div className="flex items-end">
                <Button type="button" variant="ghost" onClick={() => onDelete(file.id)}>
                  <Trash2 className="h-4 w-4" />
                  删除
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">描述</label>
              <Input
                value={file.description}
                onChange={(event) => onChange(file.id, { description: event.target.value })}
                placeholder="例如：设计系统规范、输出模板、UI 元数据"
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">文件内容</label>
              <Textarea
                className="font-mono text-xs"
                rows={10}
                value={file.content}
                onChange={(event) => onChange(file.id, { content: event.target.value })}
              />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

