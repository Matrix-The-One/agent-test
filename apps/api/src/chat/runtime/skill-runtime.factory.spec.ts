import { spawnSync } from 'node:child_process';
import { SkillDto } from '../dto/chat-request.dto';
import { buildEnabledSkillSection } from './skill-instructions';
import { createSkillRuntime } from './skill-runtime.factory';

function buildSkill(): SkillDto {
  return {
    id: 'skill-1',
    name: 'Formatter',
    description: 'Format package inputs.',
    instructions: 'Prefer reusable package files before answering.',
    enabled: true,
    scripts: [
      {
        id: 'script-js',
        path: 'echo.js',
        description: 'Return stdin as-is.',
        content: [
          'const chunks = []',
          "process.stdin.setEncoding('utf8')",
          "process.stdin.on('data', (chunk) => chunks.push(chunk))",
          "process.stdin.on('end', () => process.stdout.write(chunks.join('')))",
        ].join('\n'),
        enabled: true,
        language: 'javascript',
      },
      {
        id: 'script-ts',
        path: 'upper.ts',
        description: 'Uppercase stdin.',
        content: [
          'const chunks: string[] = []',
          "process.stdin.setEncoding('utf8')",
          "process.stdin.on('data', (chunk: string) => chunks.push(chunk))",
          "process.stdin.on('end', () => process.stdout.write(chunks.join('').toUpperCase()))",
        ].join('\n'),
        enabled: true,
        language: 'typescript',
      },
      {
        id: 'script-py',
        path: 'echo.py',
        description: 'Return stdin in Python.',
        content: [
          'import sys',
          '',
          'data = sys.stdin.read()',
          'sys.stdout.write(data)',
        ].join('\n'),
        enabled: true,
        language: 'python',
      },
      {
        id: 'script-structured',
        path: 'sum.js',
        description: 'Add numbers from structured JSON input.',
        content: [
          'const chunks = []',
          "process.stdin.setEncoding('utf8')",
          "process.stdin.on('data', (chunk) => chunks.push(chunk))",
          "process.stdin.on('end', () => {",
          "  const { a, b } = JSON.parse(chunks.join('') || '{}')",
          '  process.stdout.write(JSON.stringify({ sum: a + b }))',
          '})',
        ].join('\n'),
        enabled: true,
        language: 'javascript',
        inputSchema: JSON.stringify(
          {
            type: 'object',
            properties: {
              a: { type: 'number' },
              b: { type: 'number' },
            },
            required: ['a', 'b'],
            additionalProperties: false,
          },
          null,
          2,
        ),
        outputSchema: JSON.stringify(
          {
            type: 'object',
            properties: {
              sum: { type: 'number' },
            },
            required: ['sum'],
            additionalProperties: false,
          },
          null,
          2,
        ),
      },
      {
        id: 'script-helper',
        path: 'helpers/keep.txt',
        description: 'Helper file kept in package only.',
        content: 'helper',
        enabled: false,
        language: 'javascript',
      },
    ],
    references: [
      {
        id: 'reference-1',
        path: 'guide.md',
        description: 'Reference guide.',
        content: '# Reference\n\nUse the formatter package.',
        enabled: true,
      },
    ],
    assets: [
      {
        id: 'asset-1',
        path: 'template.txt',
        description: 'Output template.',
        content: 'Template asset.',
        enabled: true,
      },
    ],
    agents: [
      {
        id: 'agent-1',
        path: 'openai.yaml',
        description: 'UI metadata.',
        content: 'display_name: Formatter',
        enabled: true,
      },
    ],
  };
}

function buildBrokenStructuredOutputSkill(): SkillDto {
  return {
    id: 'skill-broken',
    name: 'Broken Formatter',
    description: 'Broken structured output.',
    instructions: 'Return malformed JSON.',
    enabled: true,
    scripts: [
      {
        id: 'script-broken',
        path: 'broken.js',
        description: 'Return invalid JSON.',
        content: "process.stdout.write('not json')",
        enabled: true,
        language: 'javascript',
        inputSchema: JSON.stringify({
          type: 'object',
          properties: {},
        }),
        outputSchema: JSON.stringify({
          type: 'object',
          properties: {
            ok: { type: 'boolean' },
          },
          required: ['ok'],
        }),
      },
    ],
    references: [],
    assets: [],
    agents: [],
  };
}

describe('skill runtime', () => {
  it('builds script tools and reads exposed package files', async () => {
    const runtime = await createSkillRuntime([buildSkill()]);

    try {
      const jsTool = runtime.tools.find(
        (item) => item.name === 'skill_formatter_echo',
      );
      const tsTool = runtime.tools.find(
        (item) => item.name === 'skill_formatter_upper',
      );
      const structuredTool = runtime.tools.find(
        (item) => item.name === 'skill_formatter_sum',
      );
      const readTool = runtime.tools.find(
        (item) => item.name === 'read_skill_package_file',
      );

      expect(jsTool).toBeDefined();
      expect(tsTool).toBeDefined();
      expect(structuredTool).toBeDefined();
      expect(readTool).toBeDefined();

      await expect(jsTool!.invoke({ input: 'hello js' })).resolves.toBe(
        'hello js',
      );
      await expect(tsTool!.invoke({ input: 'hello ts' })).resolves.toBe(
        'HELLO TS',
      );
      await expect(structuredTool!.invoke({ a: 2, b: 3 })).resolves.toBe(
        '{\n  "sum": 5\n}',
      );
      await expect(structuredTool!.invoke({ a: 2 })).rejects.toThrow(
        'Received tool input did not match expected schema',
      );
      await expect(
        readTool!.invoke({ skill: 'Formatter', path: 'references/guide.md' }),
      ).resolves.toMatchObject({
        skill: 'Formatter',
        kind: 'reference',
        path: 'references/guide.md',
        content: '# Reference\n\nUse the formatter package.',
      });
    } finally {
      await runtime.close();
    }
  });

  it('supports python skill scripts when a python runtime exists', async () => {
    if (!hasPythonRuntime()) {
      return;
    }

    const runtime = await createSkillRuntime([buildSkill()]);

    try {
      const pyTool = runtime.tools.find(
        (item) => item.name === 'skill_formatter_echo_2',
      );
      await expect(pyTool!.invoke({ input: 'hello py' })).resolves.toBe(
        'hello py',
      );
    } finally {
      await runtime.close();
    }
  });

  it('rejects malformed structured stdout when outputSchema is enabled', async () => {
    const runtime = await createSkillRuntime([
      buildBrokenStructuredOutputSkill(),
    ]);

    try {
      const brokenTool = runtime.tools.find(
        (item) => item.name === 'skill_broken_formatter_broken',
      );

      expect(brokenTool).toBeDefined();
      await expect(brokenTool!.invoke({})).rejects.toThrow(
        'must emit valid JSON because outputSchema is enabled',
      );
    } finally {
      await runtime.close();
    }
  });
});

describe('buildEnabledSkillSection', () => {
  it('includes exposed package directories in the prompt section', () => {
    const result = buildEnabledSkillSection([buildSkill()]);

    expect(result).toContain(
      'scripts/echo.js (javascript; text input, text output)',
    );
    expect(result).toContain(
      'scripts/sum.js (javascript; structured input, structured output)',
    );
    expect(result).toContain('references/guide.md');
    expect(result).toContain('assets/template.txt');
    expect(result).toContain('agents/openai.yaml');
    expect(result).toContain('read_skill_package_file');
  });
});

function hasPythonRuntime(): boolean {
  const candidates: Array<{ command: string; args: string[] }> = [
    { command: 'python', args: ['--version'] },
    { command: 'python3', args: ['--version'] },
    { command: 'py', args: ['-3', '--version'] },
  ];

  return candidates.some(({ command, args }) => {
    const result = spawnSync(command, args, { stdio: 'ignore' });
    return !result.error && result.status === 0;
  });
}
