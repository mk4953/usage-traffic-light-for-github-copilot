const PREMIUM_KEY = 'premium_interactions';
const LABELS = {
    premium_interactions: 'Premium requests',
    chat: 'Chat messages',
    completions: 'Code completions'
};

function toLimit(key, snapshot) {
    if (!snapshot || typeof snapshot !== 'object') {
        return null;
    }

    if (snapshot.unlimited === true) {
        return { key, label: LABELS[key] || key, unlimited: true, percentUsed: 0 };
    }

    if (typeof snapshot.entitlement !== 'number' || snapshot.entitlement <= 0 || typeof snapshot.percent_remaining !== 'number') {
        return null;
    }

    const percentUsed = Math.min(100, Math.max(0, Math.round(100 - snapshot.percent_remaining)));
    return {
        key,
        label: LABELS[key] || key,
        unlimited: false,
        percentUsed,
        used: Math.max(0, Math.round(snapshot.entitlement - snapshot.remaining)),
        entitlement: snapshot.entitlement
    };
}

// Returns null when the response has no quota we can show
function parseQuota(response) {
    if (!response || typeof response.quota_snapshots !== 'object' || response.quota_snapshots === null) {
        return null;
    }

    const limits = [];
    for (const key of Object.keys(response.quota_snapshots)) {
        const limit = toLimit(key, response.quota_snapshots[key]);
        if (limit) {
            limits.push(limit);
        }
    }

    if (limits.length === 0) {
        return null;
    }

    // Premium requests are what paid plans run out of, so they lead when they are limited
    let main = limits.find(limit => limit.key === PREMIUM_KEY && !limit.unlimited);
    if (!main) {
        const limited = limits.filter(limit => !limit.unlimited);
        main = limited.length > 0
            ? limited.reduce((highest, limit) => (limit.percentUsed > highest.percentUsed ? limit : highest))
            : limits[0];
    }

    return {
        main,
        limits,
        resetDate: typeof response.quota_reset_date === 'string' ? response.quota_reset_date : '',
        plan: typeof response.copilot_plan === 'string' ? response.copilot_plan : ''
    };
}

module.exports = { parseQuota };
