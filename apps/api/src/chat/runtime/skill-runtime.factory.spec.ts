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
      const readTool = runtime.tools.find(
        (item) => item.name === 'read_skill_package_file',
      );

      expect(jsTool).toBeDefined();
      expect(tsTool).toBeDefined();
      expect(readTool).toBeDefined();

      await expect(jsTool!.invoke({ input: 'hello js' })).resolves.toBe(
        'hello js',
      );
      await expect(tsTool!.invoke({ input: 'hello ts' })).resolves.toBe(
        'HELLO TS',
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
});

describe('buildEnabledSkillSection', () => {
  it('includes exposed package directories in the prompt section', () => {
    const result = buildEnabledSkillSection([buildSkill()]);

    expect(result).toContain('scripts/echo.js (javascript)');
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
