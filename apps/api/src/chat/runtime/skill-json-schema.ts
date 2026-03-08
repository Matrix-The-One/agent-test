import { validate } from '@cfworker/json-schema';
import { z } from 'zod';
import { SkillScriptDto } from '../dto/chat-request.dto';

export type JsonSchemaObject = Record<string, unknown>;

export const legacySkillScriptToolSchema = z.object({
  input: z
    .string()
    .describe(
      'Plain text or JSON string that will be written to the script stdin.',
    ),
});

export type LegacySkillScriptToolInput = z.infer<
  typeof legacySkillScriptToolSchema
>;

export function parseSkillScriptSchemas(script: SkillScriptDto): {
  inputSchema?: JsonSchemaObject;
  outputSchema?: JsonSchemaObject;
  errors: string[];
} {
  const errors: string[] = [];

  const inputSchema = parseOptionalSkillJsonSchema(script.inputSchema, {
    kind: 'input',
    scriptPath: script.path,
  });
  if (inputSchema.error) {
    errors.push(inputSchema.error);
  }

  const outputSchema = parseOptionalSkillJsonSchema(script.outputSchema, {
    kind: 'output',
    scriptPath: script.path,
  });
  if (outputSchema.error) {
    errors.push(outputSchema.error);
  }

  return {
    inputSchema: 'schema' in inputSchema ? inputSchema.schema : undefined,
    outputSchema: 'schema' in outputSchema ? outputSchema.schema : undefined,
    errors,
  };
}

export function validateStructuredOutput(
  outputSchema: JsonSchemaObject,
  parsedOutput: unknown,
  displayPath: string,
): void {
  const result = validate(parsedOutput, outputSchema);
  if (result.valid) {
    return;
  }

  throw new Error(
    [
      `Skill script ${displayPath} produced JSON that did not match outputSchema.`,
      ...result.errors.map(
        (error) => `${error.keywordLocation}: ${error.error}`,
      ),
    ].join('\n'),
  );
}

function parseOptionalSkillJsonSchema(
  value: string | undefined,
  options: {
    kind: 'input' | 'output';
    scriptPath: string;
  },
): { schema?: JsonSchemaObject; error?: string } {
  const trimmed = value?.trim();
  if (!trimmed) {
    return {};
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      error: `Skill script scripts/${options.scriptPath} has an invalid ${options.kind}Schema JSON string.`,
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      error: `Skill script scripts/${options.scriptPath} ${options.kind}Schema must be a JSON object.`,
    };
  }

  if (options.kind === 'input') {
    const normalized = normalizeInputSchema(parsed, options.scriptPath);
    if ('error' in normalized) {
      return normalized;
    }

    return { schema: normalized.schema };
  }

  return { schema: parsed };
}

function normalizeInputSchema(
  schema: JsonSchemaObject,
  scriptPath: string,
): { schema: JsonSchemaObject } | { error: string } {
  const normalized = { ...schema };

  if (
    normalized.type === undefined &&
    typeof normalized.properties === 'object' &&
    normalized.properties !== null
  ) {
    normalized.type = 'object';
  }

  if (normalized.type !== 'object') {
    return {
      error: `Skill script scripts/${scriptPath} inputSchema root must describe an object.`,
    };
  }

  if (
    normalized.properties !== undefined &&
    !isPlainObject(normalized.properties)
  ) {
    return {
      error: `Skill script scripts/${scriptPath} inputSchema properties must be a JSON object.`,
    };
  }

  if (normalized.properties === undefined) {
    normalized.properties = {};
  }

  return { schema: normalized };
}

function isPlainObject(value: unknown): value is JsonSchemaObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
