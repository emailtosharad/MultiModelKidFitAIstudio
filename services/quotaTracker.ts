type Provider = 'gemini' | 'openai';

export type QuotaCooldown = {
    provider: Provider;
    retryAt: string;
    message: string;
    model?: string;
};

const STORAGE_KEY = 'ai_quota_cooldowns_v1';

const readCooldowns = (): Record<string, QuotaCooldown> => {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch {
        return {};
    }
};

const writeCooldowns = (cooldowns: Record<string, QuotaCooldown>) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cooldowns));
};

const extractRetrySeconds = (message: string) => {
    const retryInfoMatch = message.match(/retryDelay["']?\s*:\s*["']?(\d+)s/i);
    if (retryInfoMatch?.[1]) return Number(retryInfoMatch[1]);

    const plainRetryMatch = message.match(/retry in\s+(\d+(?:\.\d+)?)s/i);
    if (plainRetryMatch?.[1]) return Math.ceil(Number(plainRetryMatch[1]));

    return null;
};

export const recordQuotaError = (provider: Provider, error: unknown, model?: string) => {
    const message = error instanceof Error ? error.message : String(error || '');
    const isQuotaError = message.includes('429') || message.toLowerCase().includes('quota') || message.includes('RESOURCE_EXHAUSTED');
    if (!isQuotaError) return;

    const retrySeconds = extractRetrySeconds(message);
    const retryAt = new Date(Date.now() + (retrySeconds ?? 60) * 1000).toISOString();
    const cooldowns = readCooldowns();

    cooldowns[provider] = {
        provider,
        retryAt,
        model,
        message: retrySeconds
            ? `The API asked the app to wait about ${retrySeconds} seconds before retrying.`
            : 'The API reported quota exhaustion. Daily free quotas reset at midnight Pacific Time.',
    };

    writeCooldowns(cooldowns);
};

export const getQuotaCooldowns = () => {
    const cooldowns = readCooldowns();
    const now = Date.now();

    for (const [key, cooldown] of Object.entries(cooldowns)) {
        if (new Date(cooldown.retryAt).getTime() <= now) {
            delete cooldowns[key];
        }
    }

    writeCooldowns(cooldowns);
    return Object.values(cooldowns);
};

export const getNextPacificResetLabel = () => {
    return 'Midnight Pacific Time';
};
