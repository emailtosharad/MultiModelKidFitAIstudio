
/**
 * Simple usage tracker for Gemini API calls.
 */
class UsageTracker {
    private static STORAGE_KEY = 'gemini_usage_stats_v2';

    private static getToday() {
        return new Date().toISOString().split('T')[0];
    }

    private static getWeek() {
        const d = new Date();
        const day = d.getDay() || 7;
        d.setHours(-24 * (day - 1));
        return d.toISOString().split('T')[0];
    }

    private static getMonth() {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }

    static increment() {
        const stats = this.getStats();
        const today = this.getToday();
        const week = this.getWeek();
        const month = this.getMonth();

        // Total
        stats.totalCalls += 1;

        // Daily
        if (stats.daily.resetDate !== today) {
            stats.daily.count = 1;
            stats.daily.resetDate = today;
        } else {
            stats.daily.count += 1;
        }

        // Weekly
        if (stats.weekly.resetDate !== week) {
            stats.weekly.count = 1;
            stats.weekly.resetDate = week;
        } else {
            stats.weekly.count += 1;
        }

        // Monthly
        if (stats.monthly.resetDate !== month) {
            stats.monthly.count = 1;
            stats.monthly.resetDate = month;
        } else {
            stats.monthly.count += 1;
        }

        stats.lastUpdate = new Date().toISOString();
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(stats));
    }

    static setLimits(daily: number) {
        const stats = this.getStats();
        stats.daily.limit = daily;
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(stats));
    }

    static getStats() {
        const stored = localStorage.getItem(this.STORAGE_KEY);
        const today = this.getToday();
        const week = this.getWeek();
        const month = this.getMonth();

        let stats;
        if (stored) {
            stats = JSON.parse(stored);
        } else {
            stats = {
                totalCalls: 0,
                daily: { count: 0, resetDate: today, limit: 50 },
                weekly: { count: 0, resetDate: week, limit: 300 },
                monthly: { count: 0, resetDate: month, limit: 1200 },
                lastUpdate: new Date().toISOString()
            };
        }

        // Ensure current periods are up to date (resets if new period started since last get)
        if (stats.daily.resetDate !== today) {
            stats.daily.count = 0;
            stats.daily.resetDate = today;
        }
        if (stats.weekly.resetDate !== week) {
            stats.weekly.count = 0;
            stats.weekly.resetDate = week;
        }
        if (stats.monthly.resetDate !== month) {
            stats.monthly.count = 0;
            stats.monthly.resetDate = month;
        }

        return stats;
    }

    static reset() {
        localStorage.removeItem(this.STORAGE_KEY);
    }
}

export default UsageTracker;
