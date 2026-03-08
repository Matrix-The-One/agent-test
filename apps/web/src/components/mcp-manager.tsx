import { useState } from 'react'
import { PencilLine, Plus, Trash2 } from 'lucide-react'
import { useForm, useWatch, type UseFormSetError } from 'react-hook-form'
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
import { Textarea } from '@/components/ui/textarea'
import {
  parseKeyValueText,
  parseLineList,
  serializeKeyValueText,
  serializeLineList,
} from '@/lib/utils'
import type { McpDefinition } from '@/types/playground'

const mcpSchema = z
  .object({
    name: z.string().min(1, '请填写 MCP 名称'),
    description: z.string().min(1, '请填写 MCP 描述'),
    transport: z.enum(['streamable-http', 'stdio']),
    url: z.string(),
    command: z.string(),
    argsText: z.string(),
    cwd: z.string(),
    headersText: z.string(),
    envText: z.string(),
  })
  .superRefine((value, ctx) => {
    if (value.transport === 'streamable-http' && !value.url.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['url'],
        message: 'streamable-http 需要 URL',
      })
    }

    if (value.transport === 'stdio' && !value.command.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['command'],
        message: 'stdio 需要 command',
      })
    }
  })

type McpFormValues = z.infer<typeof mcpSchema>

type McpManagerProps = {
  mcpServers: McpDefinition[]
  onAdd: (server: McpDefinition) => void
  onUpdate: (server: McpDefinition) => void
  onDelete: (serverId: string) => void
  onToggle: (serverId: string) => void
}

const defaultValues: McpFormValues = {
  name: '',
  description: '',
  transport: 'streamable-http',
  url: '',
  command: '',
  argsText: '',
  cwd: '',
  headersText: '',
  envText: '',
}

export function McpManager({
  mcpServers,
  onAdd,
  onDelete,
  onToggle,
  onUpdate,
}: McpManagerProps) {
  const [open, setOpen] = useState(false)
  const [editingServer, setEditingServer] = useState<McpDefinition | null>(null)

  const form = useForm<McpFormValues>({
    defaultValues,
  })

  const transport = useWatch({
    control: form.control,
    name: 'transport',
  })

  const openForCreate = () => {
    setEditingServer(null)
    form.reset(defaultValues)
    setOpen(true)
  }

  const openForEdit = (server: McpDefinition) => {
    setEditingServer(server)
    form.reset({
      name: server.name,
      description: server.description,
      transport: server.transport,
      url: server.url,
      command: server.command,
      argsText: serializeLineList(server.args),
      cwd: server.cwd,
      headersText: serializeKeyValueText(server.headers),
      envText: serializeKeyValueText(server.env),
    })
    setOpen(true)
  }

  const handleSubmit = form.handleSubmit((values) => {
    const parsedValues = mcpSchema.safeParse(values)
    if (!parsedValues.success) {
      applyMcpFormIssues(parsedValues.error.issues, form.setError)
      return
    }

    form.clearErrors()

    const nextServer: McpDefinition = {
      id: editingServer?.id ?? crypto.randomUUID(),
      enabled: editingServer?.enabled ?? true,
      name: parsedValues.data.name,
      description: parsedValues.data.description,
      transport: parsedValues.data.transport,
      url: parsedValues.data.url.trim(),
      command: parsedValues.data.command.trim(),
      args: parseLineList(parsedValues.data.argsText),
      cwd: parsedValues.data.cwd.trim(),
      headers: parseKeyValueText(parsedValues.data.headersText),
      env: parseKeyValueText(parsedValues.data.envText),
    }

    if (editingServer) {
      onUpdate(nextServer)
    } else {
      onAdd(nextServer)
    }

    setOpen(false)
  })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">MCP Servers</h3>
          <p className="text-sm text-muted-foreground">
            优先支持社区主流的 streamable-http 与 stdio 两种接法。
          </p>
        </div>
        <Button size="sm" onClick={openForCreate}>
          <Plus className="h-4 w-4" />
          新建 MCP
        </Button>
      </div>

      <div className="space-y-3">
        {mcpServers.map((server) => (
          <Card key={server.id}>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <CardTitle className="text-base">{server.name}</CardTitle>
                  <CardDescription>{server.description}</CardDescription>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Badge variant="secondary">{server.transport}</Badge>
                  <Badge variant={server.enabled ? 'default' : 'outline'}>
                    {server.enabled ? '已启用' : '未启用'}
                  </Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p>
                {server.transport === 'streamable-http'
                  ? server.url || '未配置 URL'
                  : `${server.command || '未配置 command'} ${server.args.join(' ')}`}
              </p>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onToggle(server.id)}
                >
                  {server.enabled ? '停用' : '启用'}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => openForEdit(server)}>
                  <PencilLine className="h-4 w-4" />
                  编辑
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  onClick={() => onDelete(server.id)}
                >
                  <Trash2 className="h-4 w-4" />
                  删除
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}

        {mcpServers.length === 0 ? (
          <Card>
            <CardContent className="pt-6 text-sm text-muted-foreground">
              还没有 MCP 配置。建议先接一个远端 streamable-http server，再试本地 stdio server。
            </CardContent>
          </Card>
        ) : null}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingServer ? '编辑 MCP' : '新建 MCP'}</DialogTitle>
            <DialogDescription>
              这里保存的是 MCP 连接配置，真正连接发生在后端发送消息时。
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium">名称</label>
                <Input {...form.register('name')} placeholder="例如：Filesystem MCP" />
                {form.formState.errors.name ? (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.name.message}
                  </p>
                ) : null}
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">传输类型</label>
                <select
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  {...form.register('transport')}
                >
                  <option value="streamable-http">streamable-http</option>
                  <option value="stdio">stdio</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">描述</label>
              <Input
                {...form.register('description')}
                placeholder="一句话说明这个 MCP 提供什么工具"
              />
              {form.formState.errors.description ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.description.message}
                </p>
              ) : null}
            </div>

            {transport === 'streamable-http' ? (
              <>
                <div className="space-y-2">
                  <label className="text-sm font-medium">URL</label>
                  <Input
                    {...form.register('url')}
                    placeholder="https://your-mcp-server.example.com/mcp"
                  />
                  {form.formState.errors.url ? (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.url.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Headers（可选）</label>
                  <Textarea
                    {...form.register('headersText')}
                    rows={4}
                    placeholder={'Authorization=Bearer xxx\nX-Api-Key=demo'}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Command</label>
                  <Input
                    {...form.register('command')}
                    placeholder="例如：npx"
                  />
                  {form.formState.errors.command ? (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.command.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Args（每行一个）</label>
                  <Textarea
                    {...form.register('argsText')}
                    rows={4}
                    placeholder={'-y\n@mymcp/server'}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">CWD（可选）</label>
                  <Input {...form.register('cwd')} placeholder="例如：C:\\workspace\\demo" />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Env（可选）</label>
                  <Textarea
                    {...form.register('envText')}
                    rows={4}
                    placeholder={'NODE_ENV=development\nAPI_KEY=demo'}
                  />
                </div>
              </>
            )}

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

function applyMcpFormIssues(
  issues: z.ZodIssue[],
  setError: UseFormSetError<McpFormValues>,
) {
  issues.forEach((issue) => {
    const [field] = issue.path
    if (typeof field === 'string') {
      setError(field as keyof McpFormValues, {
        type: 'manual',
        message: issue.message,
      })
    }
  })
}
