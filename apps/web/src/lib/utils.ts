import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

import type { KeyValuePair } from '@/types/playground'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function parseKeyValueText(input: string): KeyValuePair[] {
  return input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [key, ...rest] = line.split('=')

      return {
        key: key?.trim() ?? '',
        value: rest.join('=').trim(),
      }
    })
    .filter((entry) => entry.key.length > 0)
}

export function serializeKeyValueText(entries: KeyValuePair[]): string {
  return entries.map((entry) => `${entry.key}=${entry.value}`).join('\n')
}

export function parseLineList(input: string): string[] {
  return input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

export function serializeLineList(values: string[]): string {
  return values.join('\n')
}

export function formatTimestamp(value: number): string {
  return new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(value)
}
