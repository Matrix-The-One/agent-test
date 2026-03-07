import { SkillDto } from '../dto/chat-request.dto';

// Skill 在这个项目里本质上是“额外的系统说明”，因此单独抽到一个文件拼装，
// 便于你理解：Skill 不是模型 SDK 的内建概念，而是你在应用层定义出来的能力片段。
export function buildEnabledSkillSection(skills: SkillDto[]): string {
  if (skills.length === 0) {
    return 'No skills are enabled for the current request.';
  }

  return skills
    .map((skill) =>
      [
        `## Skill: ${skill.name}`,
        `- Description: ${skill.description ?? 'Not provided'}`,
        '- Instructions:',
        skill.instructions ?? 'Not provided',
      ].join('\n'),
    )
    .join('\n\n');
}
