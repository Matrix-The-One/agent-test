import type {
  SkillDefinition,
  SkillPackageFileDefinition,
  SkillScriptDefinition,
  SkillScriptLanguage,
} from '@/types/playground'
import { validateSkillJsonSchemaText } from '@/lib/skill-json-schema'

export const SKILL_SCRIPT_LANGUAGE_OPTIONS: Array<{
  value: SkillScriptLanguage
  label: string
  extension: string
}> = [
  { value: 'javascript', label: 'JavaScript', extension: 'js' },
  { value: 'typescript', label: 'TypeScript', extension: 'ts' },
  { value: 'python', label: 'Python', extension: 'py' },
]

export function countEnabledSkillFiles(files: SkillPackageFileDefinition[]): number {
  return files.filter((file) => file.enabled).length
}

export function normalizeSkillDefinition(
  input: Partial<SkillDefinition> | undefined,
): SkillDefinition {
  return {
    id: normalizeId(input?.id),
    name: typeof input?.name === 'string' ? input.name : '',
    description: typeof input?.description === 'string' ? input.description : '',
    instructions:
      typeof input?.instructions === 'string' ? input.instructions : '',
    enabled: input?.enabled ?? true,
    scripts: normalizeSkillScripts(input?.scripts),
    references: normalizeSkillFiles(input?.references),
    assets: normalizeSkillFiles(input?.assets),
    agents: normalizeSkillFiles(input?.agents),
  }
}

export function createSkillScriptDraft(
  language: SkillScriptLanguage,
  existingScripts: SkillScriptDefinition[] = [],
): SkillScriptDefinition {
  const extension =
    SKILL_SCRIPT_LANGUAGE_OPTIONS.find((item) => item.value === language)?.extension ??
    'txt'

  return normalizeSkillScriptDefinition({
    path: nextRelativePath(existingScripts, 'script', extension),
    description: '',
    content: defaultScriptContent(language),
    inputSchema: '',
    outputSchema: '',
    enabled: true,
    language,
  })
}

export function createSkillFileDraft(
  directory: 'references' | 'assets' | 'agents',
  existingFiles: SkillPackageFileDefinition[] = [],
): SkillPackageFileDefinition {
  const defaults = {
    references: {
      baseName: 'guide',
      extension: 'md',
      content: '# Reference\n\n补充说明写在这里。\n',
    },
    assets: {
      baseName: 'template',
      extension: 'txt',
      content: '在这里放模板、提示词片段或样板代码。\n',
    },
    agents: {
      baseName: 'openai',
      extension: 'yaml',
      content: [
        'display_name: Demo Skill',
        'short_description: A packaged skill for the playground.',
        'default_prompt: Use this skill when the task matches its workflow.',
      ].join('\n'),
    },
  }[directory]

  return normalizeSkillFileDefinition({
    path: nextRelativePath(existingFiles, defaults.baseName, defaults.extension),
    description: '',
    content: defaults.content,
    enabled: true,
  })
}

export function normalizeSkillScripts(
  files: Partial<SkillScriptDefinition>[] | undefined,
): SkillScriptDefinition[] {
  if (!Array.isArray(files)) {
    return []
  }

  return files.map((file) => normalizeSkillScriptDefinition(file))
}

export function normalizeSkillFiles(
  files: Partial<SkillPackageFileDefinition>[] | undefined,
): SkillPackageFileDefinition[] {
  if (!Array.isArray(files)) {
    return []
  }

  return files.map((file) => normalizeSkillFileDefinition(file))
}

export function normalizeSkillScriptDefinition(
  input: Partial<SkillScriptDefinition> | undefined,
): SkillScriptDefinition {
  return {
    ...normalizeSkillFileDefinition(input),
    language: normalizeScriptLanguage(input?.language),
    inputSchema: typeof input?.inputSchema === 'string' ? input.inputSchema : '',
    outputSchema: typeof input?.outputSchema === 'string' ? input.outputSchema : '',
  }
}

export function normalizeSkillFileDefinition(
  input: Partial<SkillPackageFileDefinition> | undefined,
): SkillPackageFileDefinition {
  return {
    id: normalizeId(input?.id),
    path: typeof input?.path === 'string' ? input.path : '',
    description: typeof input?.description === 'string' ? input.description : '',
    content: typeof input?.content === 'string' ? input.content : '',
    enabled: input?.enabled ?? true,
  }
}

export function validateSkillPackage(
  skill: Pick<SkillDefinition, 'scripts' | 'references' | 'assets' | 'agents'>,
): string | null {
  for (const script of skill.scripts) {
    if (!script.path.trim()) {
      return 'scripts/ 中的每个文件都需要路径。'
    }

    if (!script.content.trim()) {
      return `scripts/${script.path} 需要脚本内容。`
    }

    const inputSchemaError = validateSkillJsonSchemaText(script.inputSchema, {
      kind: 'input',
      scriptPath: script.path,
    })
    if (inputSchemaError) {
      return inputSchemaError
    }

    const outputSchemaError = validateSkillJsonSchemaText(script.outputSchema, {
      kind: 'output',
      scriptPath: script.path,
    })
    if (outputSchemaError) {
      return outputSchemaError
    }

    if (!isSafeRelativePath(script.path)) {
      return `scripts/${script.path} 不是合法的相对路径。`
    }
  }

  for (const [directory, files] of [
    ['references', skill.references],
    ['assets', skill.assets],
    ['agents', skill.agents],
  ] as const) {
    for (const file of files) {
      if (!file.path.trim()) {
        return `${directory}/ 中的每个文件都需要路径。`
      }

      if (!isSafeRelativePath(file.path)) {
        return `${directory}/${file.path} 不是合法的相对路径。`
      }
    }
  }

  return null
}

function nextRelativePath(
  files: Array<Pick<SkillPackageFileDefinition, 'path'>>,
  baseName: string,
  extension: string,
): string {
  const existing = new Set(
    files
      .map((file) => file.path.trim().toLowerCase())
      .filter((path) => path.length > 0),
  )

  let index = 1
  while (true) {
    const candidate = `${baseName}${index === 1 ? '' : `-${index}`}.${extension}`
    if (!existing.has(candidate.toLowerCase())) {
      return candidate
    }

    index += 1
  }
}

function defaultScriptContent(language: SkillScriptLanguage): string {
  if (language === 'python') {
    return [
      'import sys',
      '',
      "data = sys.stdin.read()",
      "sys.stdout.write(data or 'python script ok')",
      '',
    ].join('\n')
  }

  if (language === 'typescript') {
    return [
      "const chunks: string[] = []",
      "process.stdin.setEncoding('utf8')",
      "process.stdin.on('data', (chunk: string) => chunks.push(chunk))",
      "process.stdin.on('end', () => {",
      "  const input = chunks.join('')",
      "  process.stdout.write(input || 'typescript script ok')",
      '})',
      '',
    ].join('\n')
  }

  return [
    "const chunks = []",
    "process.stdin.setEncoding('utf8')",
    "process.stdin.on('data', (chunk) => chunks.push(chunk))",
    "process.stdin.on('end', () => {",
    "  const input = chunks.join('')",
    "  process.stdout.write(input || 'javascript script ok')",
    '})',
    '',
  ].join('\n')
}

function isSafeRelativePath(path: string): boolean {
  const normalized = path.replace(/\\/g, '/').trim()

  if (!normalized || normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) {
    return false
  }

  return normalized
    .split('/')
    .every((segment) => segment.length > 0 && segment !== '.' && segment !== '..')
}

function normalizeId(value: string | undefined): string {
  return typeof value === 'string' && value.trim().length > 0
    ? value
    : crypto.randomUUID()
}

function normalizeScriptLanguage(
  value: SkillScriptLanguage | undefined,
): SkillScriptLanguage {
  return SKILL_SCRIPT_LANGUAGE_OPTIONS.some((item) => item.value === value)
    ? (value as SkillScriptLanguage)
    : 'javascript'
}

