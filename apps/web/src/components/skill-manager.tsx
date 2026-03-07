import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { PencilLine, Plus, Trash2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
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
import type { SkillDefinition } from '@/types/playground'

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

  const form = useForm<SkillFormValues>({
    resolver: zodResolver(skillSchema),
    defaultValues,
  })

  const openForCreate = () => {
    setEditingSkill(null)
    form.reset(defaultValues)
    setOpen(true)
  }

  const openForEdit = (skill: SkillDefinition) => {
    setEditingSkill(skill)
    form.reset({
      name: skill.name,
      description: skill.description,
      instructions: skill.instructions,
    })
    setOpen(true)
  }

  const handleSubmit = form.handleSubmit((values) => {
    const nextSkill: SkillDefinition = {
      id: editingSkill?.id ?? crypto.randomUUID(),
      enabled: editingSkill?.enabled ?? true,
      ...values,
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
            用 Markdown 风格指令块描述 agent 的附加能力。
          </p>
        </div>
        <Button size="sm" onClick={openForCreate}>
          <Plus className="h-4 w-4" />
          新建 Skill
        </Button>
      </div>

      <div className="space-y-3">
        {skills.map((skill) => (
          <Card key={skill.id}>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <CardTitle className="text-base">{skill.name}</CardTitle>
                  <CardDescription>{skill.description}</CardDescription>
                </div>
                <Badge variant={skill.enabled ? 'default' : 'outline'}>
                  {skill.enabled ? '已启用' : '未启用'}
                </Badge>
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

        {skills.length === 0 ? (
          <Card>
            <CardContent className="pt-6 text-sm text-muted-foreground">
              还没有 Skill。你可以先创建一个“回答前先解释思路”的练习技能。
            </CardContent>
          </Card>
        ) : null}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingSkill ? '编辑 Skill' : '新建 Skill'}</DialogTitle>
            <DialogDescription>
              Skill 会在发送消息时一并传给后端，并被拼接到 agent instructions 里。
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <label className="text-sm font-medium">名称</label>
              <Input {...form.register('name')} placeholder="例如：Explain First" />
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
                rows={8}
                placeholder="例如：当用户询问架构设计时，先给出可选方案，再推荐最小实现路径。"
              />
              {form.formState.errors.instructions ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.instructions.message}
                </p>
              ) : null}
            </div>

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
