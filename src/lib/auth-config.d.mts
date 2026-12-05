export type AuthConfiguration = { secret: string; reader: string; author: string };
export function authConfiguration(env?: Record<string, string | undefined>): AuthConfiguration;
export function constantTimeEqual(a: string, b: string): boolean;
export function credentialVersion(config?: AuthConfiguration, extra?: string): string;
