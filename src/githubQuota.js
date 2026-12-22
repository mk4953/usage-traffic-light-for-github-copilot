const vscode = require('vscode');

const QUOTA_URL = 'https://api.github.com/copilot_internal/user';
const SCOPES = ['read:user'];
const TIMEOUT_MILLISECONDS = 30 * 1000;

class NotSignedInError extends Error {
}

class RequestFailedError extends Error {
    constructor(status) {
        super('GitHub answered ' + status);
        this.status = status;
    }
}

async function getSession(askUser) {
    if (askUser) {
        return vscode.authentication.getSession('github', SCOPES, { createIfNone: true });
    }

    return vscode.authentication.getSession('github', SCOPES, { silent: true });
}

// GitHub has not documented this endpoint, so anything in the answer may be missing
async function fetchQuota(askUser) {
    const session = await getSession(askUser);
    if (!session) {
        throw new NotSignedInError('Not signed in to GitHub');
    }

    const response = await fetch(QUOTA_URL, {
        headers: {
            authorization: 'token ' + session.accessToken,
            accept: 'application/json',
            'user-agent': 'usage-traffic-light-for-github-copilot',
            'x-github-api-version': '2025-04-01'
        },
        signal: AbortSignal.timeout(TIMEOUT_MILLISECONDS)
    });

    if (!response.ok) {
        throw new RequestFailedError(response.status);
    }

    return response.json();
}

module.exports = { fetchQuota, NotSignedInError, RequestFailedError };
