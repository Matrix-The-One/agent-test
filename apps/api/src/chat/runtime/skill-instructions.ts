import { SkillDto } from '../dto/chat-request.dto';

export function buildEnabledSkillSection(skills: SkillDto[]): string {
  if (skills.length === 0) {
    return 'No skills are enabled for the current request.';
  }

  return skills
    .map((skill) => {
      const scriptLines = formatFileLines(
        'scripts',
        skill.scripts?.filter((script) => script.enabled) ?? [],
        (script) =>
          `- scripts/${script.path} (${script.language}; ${describeScriptContract(script)})${script.description ? `: ${script.description}` : ''}`,
      );
      const referenceLines = formatFileLines(
        'references',
        skill.references?.filter((file) => file.enabled) ?? [],
      );
      const assetLines = formatFileLines(
        'assets',
        skill.assets?.filter((file) => file.enabled) ?? [],
      );
      const agentLines = formatFileLines(
        'agents',
        skill.agents?.filter((file) => file.enabled) ?? [],
      );

      return [
        `## Skill: ${skill.name}`,
        `- Description: ${skill.description ?? 'Not provided'}`,
        '- Instructions:',
        skill.instructions ?? 'Not provided',
        '- Package structure:',
        ...scriptLines,
        ...referenceLines,
        ...assetLines,
        ...agentLines,
        '- Runtime guidance:',
        '  - Exposed scripts are available as dynamic tools.',
        '  - Use `read_skill_package_file` when you need the exact content of references/, assets/, or agents/ files.',
      ].join('\n');
    })
    .join('\n\n');
}

function describeScriptContract(script: {
  inputSchema?: string;
  outputSchema?: string;
}): string {
  const contract = [
    script.inputSchema?.trim() ? 'structured input' : 'text input',
    script.outputSchema?.trim() ? 'structured output' : 'text output',
  ];

  return contract.join(', ');
}

function formatFileLines<T extends { path: string; description?: string }>(
  directory: 'scripts' | 'references' | 'assets' | 'agents',
  files: T[],
  formatter?: (file: T) => string,
): string[] {
  if (files.length === 0) {
    return [`  - ${directory}/: none exposed`];
  }

  return files.map((file) =>
    formatter
      ? `  ${formatter(file)}`
      : `  - ${directory}/${file.path}${file.description ? `: ${file.description}` : ''}`,
  );
}
