export const SKILL_INPUT_SCHEMA_PLACEHOLDER = `{
  "type": "object",
  "properties": {
    "topic": {
      "type": "string",
      "description": "The topic to summarize"
    },
    "maxItems": {
      "type": "integer",
      "minimum": 1,
      "default": 3
    }
  },
  "required": ["topic"]
}`

export const SKILL_OUTPUT_SCHEMA_PLACEHOLDER = `{
  "type": "object",
  "properties": {
    "summary": {
      "type": "string"
    },
    "items": {
      "type": "array",
      "items": {
        "type": "string"
      }
    }
  },
  "required": ["summary", "items"]
}`

type SkillSchemaKind = 'input' | 'output'

export function validateSkillJsonSchemaText(
  value: string | undefined,
  options: {
    kind: SkillSchemaKind
    scriptPath: string
  },
): string | null {
  const trimmed = value?.trim()
  if (!trimmed) {
    return null
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return `scripts/${options.scriptPath} 的 ${options.kind}Schema 不是合法 JSON。`
  }

  if (!isPlainObject(parsed)) {
    return `scripts/${options.scriptPath} 的 ${options.kind}Schema 必须是 JSON object。`
  }

  if (options.kind === 'input' && !isObjectLikeInputSchema(parsed)) {
    return `scripts/${options.scriptPath} 的 inputSchema 根节点必须是 object schema。`
  }

  return null
}

function isObjectLikeInputSchema(schema: Record<string, unknown>): boolean {
  return schema.type === 'object' || typeof schema.properties === 'object'
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
