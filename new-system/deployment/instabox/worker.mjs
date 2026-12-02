import {inServiceHours} from './service-hours.mjs';

const machineStates = new Set([
    "creating", "starting", "running", "stopping", "stopped", "suspending",
    "suspended", "resuming", "deleting", "deleted", "error",
]);

function safeTimestamp(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(value)) return null;
    const milliseconds = Date.parse(value);
    return Number.isFinite(milliseconds) ? new Date(milliseconds).toISOString() : null;
}

async function checkMachine(machine, rawId, rawToken, scheduledAt) {
    const id = typeof rawId === "string" ? rawId.trim() : null;
    const token = typeof rawToken === "string" ? rawToken.trim() : null;
    if (rawId == null || rawToken == null || id === "" || token === "") {
        console.warn("Instabox status monitoring awaits read-only credentials", {
            machine, scheduledAt, stage: "config", code: "credentials_missing",
        });
        return null;
    }
    const fail = (stage, code, httpStatus) => {
        console.warn("Instabox management check failed", {
            machine, scheduledAt, stage, code, ...(httpStatus === undefined ? {} : {httpStatus}),
        });
        return new Error(`${machine}: ${code}`);
    };
    let endpoint;
    try {
        if (id === null || id === "." || id === "..") return fail("config", "invalid_machine_id");
        endpoint = `https://api.instabox.sh/v1/machines/${encodeURIComponent(id)}`;
    } catch {
        return fail("config", "invalid_machine_id");
    }
    let headers;
    try {
        if (token === null || !/^[\x21-\x7e]+$/.test(token)) {
            return fail("config", "invalid_read_key_header");
        }
        headers = new Headers({"X-API-Key": token, Accept: "application/json"});
    } catch {
        return fail("config", "invalid_read_key_header");
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let stage = "fetch";
    let httpStatus;
    try {
        // Older Workers compatibility dates reject redirect: "error" before sending the request.
        const response = await fetch(endpoint, {headers, redirect: "manual", signal: controller.signal});
        httpStatus = response.status;
        if (!response.ok) {
            void response.body?.cancel().catch(() => {});
            const code = [301, 302, 303, 307, 308].includes(httpStatus) ? "unexpected_redirect" : "http_error";
            return fail("response", code, httpStatus);
        }

        stage = "body";
        const body = await response.text();
        let payload;
        try {
            payload = JSON.parse(body);
        } catch {
            return fail("json", "invalid_json", httpStatus);
        }
        if (typeof payload?.state !== "string" || !payload.state.trim()) {
            return fail("json", "invalid_machine_status", httpStatus);
        }

        console.log("Instabox machine status", {
            machine, scheduledAt,
            state: machineStates.has(payload.state) ? payload.state : "unknown",
            runStartedAt: safeTimestamp(payload.runStartedAt),
            maxRunMinutes: Number.isSafeInteger(payload.maxRunMinutes) ? payload.maxRunMinutes : null,
            cooldownUntil: safeTimestamp(payload.cooldownUntil),
        });
        return null;
    } catch {
        return fail(stage, controller.signal.aborted ? "timeout" : `${stage}_failed`, httpStatus);
    } finally {
        clearTimeout(timeout);
    }
}

export default {
    async scheduled(event, env) {
        if (!inServiceHours(event.scheduledTime) || !inServiceHours(Date.now())) return;

        const scheduledAt = new Date(event.scheduledTime).toISOString();
        const machines = [
            ["codesomething", env.INSTABOX_MACHINE_ID, env.INSTABOX_READ_TOKEN],
            ["maqibu", env.INSTABOX_JAVA_MACHINE_ID, env.INSTABOX_JAVA_READ_TOKEN],
            ["maqibu2", env.INSTABOX_BUILD_MACHINE_ID, env.INSTABOX_BUILD_READ_TOKEN],
        ];
        const results = await Promise.all(machines.map(([machine, id, token]) =>
            checkMachine(machine, id, token, scheduledAt)));
        const failed = results.filter(Boolean);
        if (failed.length) {
            throw new AggregateError(failed, "Instabox management checks failed");
        }
    },
};
