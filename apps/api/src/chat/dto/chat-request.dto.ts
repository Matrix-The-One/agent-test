import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  ValidateNested,
} from 'class-validator';
import { SUPPORTED_MODEL_PROVIDERS } from '../types/model-provider';

export class ChatMessageDto {
  @IsIn(['user', 'assistant'])
  role!: 'user' | 'assistant';

  @IsString()
  @IsNotEmpty()
  content!: string;
}

export class SkillDto {
  @IsString()
  @IsNotEmpty()
  id!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  instructions?: string;

  @IsBoolean()
  enabled!: boolean;
}

export class KeyValuePairDto {
  @IsString()
  @IsNotEmpty()
  key!: string;

  @IsString()
  value!: string;
}

export class McpServerDto {
  @IsString()
  @IsNotEmpty()
  id!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsBoolean()
  enabled!: boolean;

  @IsIn(['streamable-http', 'stdio'])
  transport!: 'streamable-http' | 'stdio';

  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  url?: string;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => KeyValuePairDto)
  headers?: KeyValuePairDto[];

  @IsOptional()
  @IsString()
  command?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  args?: string[];

  @IsOptional()
  @IsString()
  cwd?: string;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => KeyValuePairDto)
  env?: KeyValuePairDto[];
}

export class ChatRequestDto {
  @IsString()
  @IsNotEmpty()
  message!: string;

  @IsOptional()
  @IsIn(SUPPORTED_MODEL_PROVIDERS)
  provider?: (typeof SUPPORTED_MODEL_PROVIDERS)[number];

  @IsOptional()
  @IsString()
  model?: string;

  @IsOptional()
  @IsString()
  systemPrompt?: string;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ChatMessageDto)
  messages?: ChatMessageDto[];

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => SkillDto)
  skills?: SkillDto[];

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => McpServerDto)
  mcpServers?: McpServerDto[];
}
