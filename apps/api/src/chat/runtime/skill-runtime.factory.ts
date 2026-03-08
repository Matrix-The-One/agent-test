import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import type { DynamicStructuredTool } from '@langchain/core/tools';
import { tool } from '@langchain/core/tools';
import ts from 'typescript';
import { z } from 'zod';
import {
  SkillDto,
  SkillPackageFileDto,
  SkillScriptDto,
} from '../dto/chat-request.dto';
import {
  JsonSchemaObject,
  legacySkillScriptToolSchema,
  LegacySkillScriptToolInput,
  parseSkillScriptSchemas,
  validateStructuredOutput,
} from './skill-json-schema';

type SkillResourceKind = 'reference' | 'asset' | 'agent';

type SkillWorkspace = {
  skill: SkillDto;
  rootDir: string;
  scripts: PreparedScript[];
  resources: SkillResource[];
  close: () => Promise<void>;
};

type PreparedScript = {
  id: string;
  rootDir: string;
  skillId: string;
  skillName: string;
  relativePath: string;
  displayPath: string;
  description: string;
  executablePath: string;
  language: SkillScriptDto['language'];
  baseToolName: string;
  inputSchema?: JsonSchemaObject;
  outputSchema?: JsonSchemaObject;
};

type SkillResource = {
  id: string;
  skillId: string;
  skillName: string;
  kind: SkillResourceKind;
  relativePath: string;
  displayPath: string;
  description: string;
  content: string;
};

export type SkillRuntime = {
  tools: DynamicStructuredTool[];
  warnings: string[];
  close: () => Promise<void>;
};

const SCRIPT_TIMEOUT_MS = 15_000;

const readSkillPackageFileToolSchema = z.object({
  path: z
    .string()
    .describe(
      'Relative path such as references/guide.md, assets/template.txt, or agents/openai.yaml.',
    ),
  skill: z
    .string()
    .optional()
    .describe(
      'Optional skill name or skill id when multiple skills expose the same path.',
    ),
});

type ReadSkillPackageFileToolInput = z.infer<
  typeof readSkillPackageFileToolSchema
>;

export async function createSkillRuntime(
  skills: SkillDto[],
): Promise<SkillRuntime> {
  const warnings: string[] = [];
  const workspaces = await Promise.all(
    skills.map((skill) => createSkillWorkspace(skill, warnings)),
  );

  const preparedScripts = workspaces.flatMap((workspace) => workspace.scripts);
  const resources = workspaces.flatMap((workspace) => workspace.resources);
  const toolNames = assignToolNames(preparedScripts);

  const tools: DynamicStructuredTool[] = preparedScripts.map((script) =>
    createSkillScriptTool(
      script,
      toolNames.get(script.id) ?? script.baseToolName,
    ),
  );

  if (resources.length > 0) {
    tools.push(createReadSkillPackageFileTool(resources));
  }

  return {
    tools,
    warnings,
    close: async () => {
      await Promise.allSettled(
        workspaces.map((workspace) => workspace.close()),
      );
    },
  };
}

async function createSkillWorkspace(
  skill: SkillDto,
  warnings: string[],
): Promise<SkillWorkspace> {
  const rootDir = await mkdtemp(join(tmpdir(), 'agent-playground-skill-'));
  const resources: SkillResource[] = [];
  const scripts = await writeScriptFiles(skill, rootDir, warnings);

  await writeRegularFiles(
    skill,
    rootDir,
    'references',
    skill.references,
    'reference',
    warnings,
    resources,
  );
  await writeRegularFiles(
    skill,
    rootDir,
    'assets',
    skill.assets,
    'asset',
    warnings,
    resources,
  );
  await writeRegularFiles(
    skill,
    rootDir,
    'agents',
    skill.agents,
    'agent',
    warnings,
    resources,
  );
  await writeGeneratedSkillMarkdown(skill, rootDir, scripts, resources);

  return {
    skill,
    rootDir,
    scripts,
    resources,
    close: async () => {
      await rm(rootDir, { recursive: true, force: true });
    },
  };
}

async function writeScriptFiles(
  skill: SkillDto,
  rootDir: string,
  warnings: string[],
): Promise<PreparedScript[]> {
  const scripts: PreparedScript[] = [];

  for (const script of skill.scripts ?? []) {
    const relativePath = normalizeRelativePath(script.path);
    if (!relativePath) {
      warnings.push(
        `Skill ${skill.name} has an invalid script path: ${script.path ?? '(empty)'}.`,
      );
      continue;
    }

    const absolutePath = join(rootDir, 'scripts', ...relativePath.split('/'));
    await ensureParentDirectory(absolutePath);
    await writeFile(absolutePath, script.content ?? '', 'utf8');

    if (!script.enabled) {
      continue;
    }

    if (!(script.content ?? '').trim()) {
      warnings.push(
        `Skill ${skill.name} script scripts/${relativePath} is empty and was not exposed.`,
      );
      continue;
    }

    const { inputSchema, outputSchema, errors } = parseSkillScriptSchemas({
      ...script,
      path: relativePath,
    });
    if (errors.length > 0) {
      warnings.push(...errors);
      continue;
    }

    let executablePath = absolutePath;
    if (script.language === 'typescript') {
      executablePath = await writeCompiledTypescript(
        script,
        rootDir,
        relativePath,
      );
    }

    scripts.push({
      id: script.id,
      rootDir,
      skillId: skill.id,
      skillName: skill.name,
      relativePath,
      displayPath: `scripts/${relativePath}`,
      description: script.description ?? '',
      executablePath,
      language: script.language,
      baseToolName: buildScriptToolName(skill.name, relativePath),
      inputSchema,
      outputSchema,
    });
  }

  return scripts;
}

async function writeRegularFiles(
  skill: SkillDto,
  rootDir: string,
  directory: 'references' | 'assets' | 'agents',
  files: SkillPackageFileDto[] | undefined,
  kind: SkillResourceKind,
  warnings: string[],
  resources: SkillResource[],
): Promise<void> {
  for (const file of files ?? []) {
    const relativePath = normalizeRelativePath(file.path);
    if (!relativePath) {
      warnings.push(
        `Skill ${skill.name} has an invalid ${directory} path: ${file.path ?? '(empty)'}.`,
      );
      continue;
    }

    const absolutePath = join(rootDir, directory, ...relativePath.split('/'));
    await ensureParentDirectory(absolutePath);
    await writeFile(absolutePath, file.content ?? '', 'utf8');

    if (!file.enabled) {
      continue;
    }

    resources.push({
      id: file.id,
      skillId: skill.id,
      skillName: skill.name,
      kind,
      relativePath,
      displayPath: `${directory}/${relativePath}`,
      description: file.description ?? '',
      content: file.content ?? '',
    });
  }
}

async function writeGeneratedSkillMarkdown(
  skill: SkillDto,
  rootDir: string,
  scripts: PreparedScript[],
  resources: SkillResource[],
): Promise<void> {
  const skillMarkdown = [
    `# ${skill.name}`,
    '',
    skill.description ?? '',
    '',
    '## Instructions',
    '',
    skill.instructions ?? '',
    '',
    '## Exposed Scripts',
    '',
    scripts.length === 0
      ? '- None'
      : scripts
          .map((script) => {
            const contract = [
              script.inputSchema ? 'structured input' : 'text input',
              script.outputSchema ? 'structured output' : 'text output',
            ].join(', ');

            return `- ${script.displayPath} (${script.language}; ${contract})${script.description ? `: ${script.description}` : ''}`;
          })
          .join('\n'),
    '',
    '## Exposed Resources',
    '',
    resources.length === 0
      ? '- None'
      : resources
          .map(
            (resource) =>
              `- ${resource.displayPath}${resource.description ? `: ${resource.description}` : ''}`,
          )
          .join('\n'),
    '',
  ].join('\n');

  await writeFile(join(rootDir, 'SKILL.md'), skillMarkdown, 'utf8');
}

async function writeCompiledTypescript(
  script: SkillScriptDto,
  rootDir: string,
  relativePath: string,
): Promise<string> {
  const { outputExtension, moduleKind } = resolveTypescriptOutput(relativePath);
  const compiledRelativePath = replaceExtension(relativePath, outputExtension);
  const compiledPath = join(
    rootDir,
    '.compiled',
    'scripts',
    ...compiledRelativePath.split('/'),
  );

  const transpiled = ts.transpileModule(script.content ?? '', {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: moduleKind,
      esModuleInterop: true,
      isolatedModules: true,
    },
    fileName: relativePath,
  });

  await ensureParentDirectory(compiledPath);
  await writeFile(compiledPath, transpiled.outputText, 'utf8');

  return compiledPath;
}

function createSkillScriptTool(
  script: PreparedScript,
  toolName: string,
): DynamicStructuredTool {
  return tool(
    async (input: LegacySkillScriptToolInput | Record<string, unknown>) => {
      const serializedInput = serializePreparedScriptInput(script, input);
      const output = await runPreparedScript(script, serializedInput);
      return formatPreparedScriptOutput(script, output);
    },
    {
      name: toolName,
      description: [
        `Run ${script.displayPath} from skill "${script.skillName}".`,
        script.description || 'No description provided.',
        describePreparedScriptContract(script),
        'The script runs inside a skill package that contains scripts/, references/, assets/, and agents/.',
      ].join(' '),
      schema: script.inputSchema ?? legacySkillScriptToolSchema,
      responseFormat: script.outputSchema ? 'content_and_artifact' : 'content',
    },
  );
}

function serializePreparedScriptInput(
  script: PreparedScript,
  input: LegacySkillScriptToolInput | Record<string, unknown>,
): string {
  if (!script.inputSchema) {
    const legacyInput =
      typeof input === 'object' &&
      input !== null &&
      'input' in input &&
      typeof input.input === 'string'
        ? input.input
        : '';

    return legacyInput;
  }

  return JSON.stringify(input);
}

function formatPreparedScriptOutput(
  script: PreparedScript,
  output: string,
): string | [string, unknown] {
  if (!script.outputSchema) {
    return output.length > 0 ? output : 'Script completed without stdout.';
  }

  if (!output.length) {
    throw new Error(
      `Skill script ${script.displayPath} must write JSON to stdout because outputSchema is enabled.`,
    );
  }

  let parsedOutput: unknown;
  try {
    parsedOutput = JSON.parse(output);
  } catch {
    throw new Error(
      `Skill script ${script.displayPath} must emit valid JSON because outputSchema is enabled.`,
    );
  }

  validateStructuredOutput(
    script.outputSchema,
    parsedOutput,
    script.displayPath,
  );

  const content = JSON.stringify(parsedOutput, null, 2);
  return [content, parsedOutput];
}

function describePreparedScriptContract(script: PreparedScript): string {
  if (script.inputSchema && script.outputSchema) {
    return 'This tool expects JSON arguments that match its inputSchema, writes them to stdin, and validates stdout against outputSchema.';
  }

  if (script.inputSchema) {
    return 'This tool expects JSON arguments that match its inputSchema and writes them to stdin as JSON.';
  }

  if (script.outputSchema) {
    return 'Pass plain text or a JSON string in `input`; the value is written to stdin. Stdout must be valid JSON that matches outputSchema.';
  }

  return 'Pass plain text or a JSON string in `input`; the value is written to stdin.';
}

function createReadSkillPackageFileTool(
  resources: SkillResource[],
): DynamicStructuredTool {
  return tool(
    ({ path, skill }: ReadSkillPackageFileToolInput) => {
      const normalizedPath = normalizeRuntimeLookup(path);
      if (!normalizedPath) {
        throw new Error(
          '`path` must be a relative skill package path such as references/guide.md.',
        );
      }

      const matchingResources = resources.filter((resource) => {
        const matchesPath =
          resource.displayPath.toLowerCase() === normalizedPath;
        if (!matchesPath) {
          return false;
        }

        if (!skill?.trim()) {
          return true;
        }

        const lookup = skill.trim().toLowerCase();
        return (
          resource.skillId.toLowerCase() === lookup ||
          resource.skillName.trim().toLowerCase() === lookup
        );
      });

      if (matchingResources.length === 0) {
        throw new Error(`No exposed skill file matched ${path}.`);
      }

      if (matchingResources.length > 1) {
        throw new Error(
          `Multiple skills expose ${path}. Please provide the skill name or id. Matches: ${matchingResources
            .map((resource) => resource.skillName)
            .join(', ')}.`,
        );
      }

      const [resource] = matchingResources;
      return {
        skill: resource.skillName,
        kind: resource.kind,
        path: resource.displayPath,
        description: resource.description,
        content: resource.content,
      };
    },
    {
      name: 'read_skill_package_file',
      description:
        'Read the content of an exposed skill package file from references/, assets/, or agents/. Use it when a skill manifest mentions supporting files and you need their exact content.',
      schema: readSkillPackageFileToolSchema,
    },
  );
}

async function runPreparedScript(
  script: PreparedScript,
  input: string,
): Promise<string> {
  const plans = buildExecutionPlans(script);

  for (const plan of plans) {
    const result = await executeCommand({
      command: plan.command,
      args: plan.args,
      cwd: script.rootDir,
      input,
      env: {
        SKILL_ID: script.skillId,
        SKILL_NAME: script.skillName,
        SKILL_SCRIPT_PATH: script.displayPath,
        SKILL_INPUT_SCHEMA_ENABLED: script.inputSchema ? '1' : '0',
        SKILL_OUTPUT_SCHEMA_ENABLED: script.outputSchema ? '1' : '0',
      },
    });

    if (result.errorCode === 'ENOENT') {
      continue;
    }

    if (result.exitCode !== 0) {
      throw new Error(
        [
          `Skill script ${script.displayPath} exited with code ${result.exitCode}.`,
          result.stderr.trim(),
          result.stdout.trim(),
        ]
          .filter(Boolean)
          .join('\n'),
      );
    }

    return result.stdout.trim();
  }

  throw new Error(
    `No runtime was available for ${script.displayPath}. Install Node.js for js/ts scripts, or Python for py scripts.`,
  );
}

function buildExecutionPlans(
  script: PreparedScript,
): Array<{ command: string; args: string[] }> {
  if (script.language === 'python') {
    return [
      { command: 'python', args: [script.executablePath] },
      { command: 'python3', args: [script.executablePath] },
      { command: 'py', args: ['-3', script.executablePath] },
    ];
  }

  return [{ command: process.execPath, args: [script.executablePath] }];
}

function executeCommand(input: {
  command: string;
  args: string[];
  cwd: string;
  env: Record<string, string>;
  input: string;
}): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number;
  errorCode?: string;
}> {
  return new Promise((resolve, reject) => {
    const child = spawn(input.command, input.args, {
      cwd: input.cwd,
      env: {
        ...process.env,
        ...input.env,
      },
      stdio: 'pipe',
    });

    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let settled = false;

    const timeout = setTimeout(() => {
      if (!settled) {
        child.kill();
      }
    }, SCRIPT_TIMEOUT_MS);

    child.stdout.on('data', (chunk: Buffer) => {
      stdoutChunks.push(chunk);
    });

    child.stderr.on('data', (chunk: Buffer) => {
      stderrChunks.push(chunk);
    });

    child.on('error', (error: NodeJS.ErrnoException) => {
      clearTimeout(timeout);
      if (settled) {
        return;
      }

      settled = true;
      if (error.code === 'ENOENT') {
        resolve({
          stdout: '',
          stderr: '',
          exitCode: -1,
          errorCode: 'ENOENT',
        });
        return;
      }

      reject(error);
    });

    child.on('close', (code) => {
      clearTimeout(timeout);
      if (settled) {
        return;
      }

      settled = true;
      resolve({
        stdout: Buffer.concat(stdoutChunks).toString('utf8'),
        stderr: Buffer.concat(stderrChunks).toString('utf8'),
        exitCode: code ?? -1,
      });
    });

    child.stdin.end(input.input);
  });
}

function assignToolNames(scripts: PreparedScript[]): Map<string, string> {
  const counts = new Map<string, number>();
  const results = new Map<string, string>();

  for (const script of scripts) {
    const count = counts.get(script.baseToolName) ?? 0;
    counts.set(script.baseToolName, count + 1);
    results.set(
      script.id,
      count === 0 ? script.baseToolName : `${script.baseToolName}_${count + 1}`,
    );
  }

  return results;
}

function buildScriptToolName(skillName: string, relativePath: string): string {
  const skillSlug = slugify(skillName);
  const fileSlug = slugify(relativePath.replace(/\.[^.]+$/, ''));
  return `skill_${skillSlug}_${fileSlug}`.slice(0, 64);
}

function normalizeRelativePath(value: string | undefined): string | null {
  if (!value) {
    return null;
  }

  const normalized = value.replace(/\\/g, '/').trim().replace(/^\.\//, '');
  if (
    !normalized ||
    normalized.startsWith('/') ||
    /^[A-Za-z]:/.test(normalized)
  ) {
    return null;
  }

  return normalized
    .split('/')
    .every(
      (segment) => segment.length > 0 && segment !== '.' && segment !== '..',
    )
    ? normalized
    : null;
}

function normalizeRuntimeLookup(value: string): string | null {
  const normalized = value.replace(/\\/g, '/').trim().toLowerCase();
  return normalized.length > 0 ? normalized : null;
}

function resolveTypescriptOutput(relativePath: string): {
  outputExtension: '.mjs' | '.cjs';
  moduleKind: ts.ModuleKind;
} {
  const extension = extname(relativePath).toLowerCase();
  if (extension === '.mts') {
    return {
      outputExtension: '.mjs',
      moduleKind: ts.ModuleKind.ES2022,
    };
  }

  return {
    outputExtension: '.cjs',
    moduleKind: ts.ModuleKind.CommonJS,
  };
}

function replaceExtension(
  relativePath: string,
  nextExtension: '.mjs' | '.cjs',
): string {
  const extension = extname(relativePath);
  return extension.length > 0
    ? `${relativePath.slice(0, -extension.length)}${nextExtension}`
    : `${relativePath}${nextExtension}`;
}

async function ensureParentDirectory(path: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
}

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  return slug.length > 0 ? slug : 'skill';
}
