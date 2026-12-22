const assert = require('node:assert');
const test = require('node:test');
const { parseQuota } = require('../src/quotaParser');

test('premium requests lead when they are limited', () => {
    const quota = parseQuota({
        quota_reset_date: '2027-01-01',
        quota_snapshots: {
            chat: { unlimited: true, entitlement: 0, remaining: 0, percent_remaining: 100 },
            premium_interactions: { unlimited: false, entitlement: 300, remaining: 69, percent_remaining: 23 }
        }
    });

    assert.strictEqual(quota.main.key, 'premium_interactions');
    assert.strictEqual(quota.main.percentUsed, 77);
    assert.strictEqual(quota.main.used, 231);
    assert.strictEqual(quota.resetDate, '2027-01-01');
});

test('the fullest limit leads on a plan without premium requests', () => {
    const quota = parseQuota({
        quota_snapshots: {
            chat: { unlimited: false, entitlement: 50, remaining: 40, percent_remaining: 80 },
            completions: { unlimited: false, entitlement: 2000, remaining: 200, percent_remaining: 10 }
        }
    });

    assert.strictEqual(quota.main.key, 'completions');
    assert.strictEqual(quota.main.percentUsed, 90);
});

test('returns null when there is nothing to show', () => {
    assert.strictEqual(parseQuota({ login: 'someone' }), null);
    assert.strictEqual(parseQuota({ quota_snapshots: { chat: { entitlement: 0 } } }), null);
});
