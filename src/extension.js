const vscode = require('vscode');
const { fetchQuota, NotSignedInError, RequestFailedError } = require('./githubQuota');
const { parseQuota } = require('./quotaParser');

const REFRESH_MILLISECONDS = 5 * 60 * 1000;
const WARNING_PERCENT = 75;
const MAX_PERCENT = 100;

let statusBarItem;
let refreshTimer;
let isRefreshing = false;

function activate(context) {
    statusBarItem = vscode.window.createStatusBarItem('copilotUsageStatus', vscode.StatusBarAlignment.Right, 100);
    statusBarItem.name = 'Copilot Usage';
    statusBarItem.command = 'copilotUsageStatus.refresh';
    statusBarItem.text = '$(sync~spin) Copilot';
    statusBarItem.show();

    refreshTimer = setInterval(() => refresh(false), REFRESH_MILLISECONDS);

    context.subscriptions.push(
        statusBarItem,
        // A click is the moment we may ask the user to sign in
        vscode.commands.registerCommand('copilotUsageStatus.refresh', () => refresh(true)),
        vscode.authentication.onDidChangeSessions(event => {
            if (event.provider.id === 'github') {
                refresh(false);
            }
        }),
        { dispose: () => clearInterval(refreshTimer) }
    );

    refresh(false);
    return { statusBarItem };
}

async function refresh(askUser) {
    if (isRefreshing) {
        return;
    }

    isRefreshing = true;
    try {
        const quota = parseQuota(await fetchQuota(askUser));
        if (quota) {
            showQuota(quota);
        } else {
            showProblem('$(warning) Copilot', 'GitHub did not report a Copilot allowance for this account.');
        }
    } catch (error) {
        if (error instanceof NotSignedInError) {
            showProblem('$(account) Copilot: sign in', 'Click to sign in with GitHub and see your Copilot usage.');
        } else if (error instanceof RequestFailedError && (error.status === 401 || error.status === 403 || error.status === 404)) {
            showProblem('$(warning) Copilot', 'GitHub did not share Copilot usage for this account. Check that it has Copilot.');
        } else if (error.message && error.message.includes('User did not consent')) {
            showProblem('$(account) Copilot: sign in', 'Click to sign in with GitHub and see your Copilot usage.');
        } else {
            showProblem('$(warning) Copilot', 'Could not read Copilot usage from GitHub. Click to try again.');
        }
    } finally {
        isRefreshing = false;
    }
}

function showQuota(quota) {
    const main = quota.main;

    if (main.unlimited) {
        statusBarItem.text = '$(pulse) Copilot unlimited';
    } else {
        statusBarItem.text = `$(pulse) Copilot ${main.percentUsed}%`;
    }

    const percent = main.unlimited ? 0 : main.percentUsed;
    statusBarItem.backgroundColor = getBackgroundColor(percent);
    statusBarItem.color = percent >= WARNING_PERCENT ? undefined : new vscode.ThemeColor('charts.green');

    const lines = [getStatusText(percent), ''];
    for (const limit of quota.limits) {
        lines.push(describeLimit(limit));
    }

    lines.push('');
    if (quota.resetDate) {
        lines.push('Resets ' + formatDate(quota.resetDate));
    }

    lines.push(`Updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Click to refresh.`);
    statusBarItem.tooltip = lines.join('\n');
}

function showProblem(text, message) {
    statusBarItem.text = text;
    statusBarItem.backgroundColor = undefined;
    statusBarItem.color = undefined;
    statusBarItem.tooltip = message;
}

function describeLimit(limit) {
    if (limit.unlimited) {
        return `${limit.label}: unlimited`;
    }

    return `${limit.label}: ${limit.percentUsed}% used (${limit.used} of ${limit.entitlement})`;
}

function formatDate(isoDate) {
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) {
        return isoDate;
    }

    return date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}

function getStatusText(percentUsed) {
    if (percentUsed >= MAX_PERCENT) {
        return 'Limit reached';
    }

    if (percentUsed >= WARNING_PERCENT) {
        return 'Close to the limit';
    }

    return 'Plenty left';
}

function getBackgroundColor(percentUsed) {
    if (percentUsed >= MAX_PERCENT) {
        return new vscode.ThemeColor('statusBarItem.errorBackground');
    }

    if (percentUsed >= WARNING_PERCENT) {
        return new vscode.ThemeColor('statusBarItem.warningBackground');
    }

    return undefined;
}

module.exports = { activate };
