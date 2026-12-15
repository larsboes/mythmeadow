import { accountKeyStorage, readCloudSave, validAccountKey, type CloudSave } from "../../domain/cloud-save";
import { readStorage, writeStorage } from "../storage/local";
import { mountDialog } from "../ui/modal";
import { statusText } from "../ui/status";

const revisionStorage = "fablefurrow:cloud-revision";
const startupSaveTimeoutMs = 10_000;

/** A damaged checkpoint exists but cannot be used to enter an owned room. */
export type CloudHomestead = "missing" | "ready" | "damaged";

export function cloudHomesteadState(remote: { homestead?: boolean; homesteadError?: string }): CloudHomestead {
    if (remote.homestead !== true) return "missing";
    return remote.homesteadError ? "damaged" : "ready";
}

export function accountKey(create = false) {
    const existing = readStorage(accountKeyStorage);
    if (validAccountKey(existing)) return existing;
    if (!create) return;
    const key = `home:${crypto.randomUUID()}`;
    return writeStorage(accountKeyStorage, key) ? key : undefined;
}

export function mountCloudSave(options: {
    root: HTMLElement;
    read: () => CloudSave;
    restore: (profile: CloudSave | undefined, homestead: CloudHomestead, preserveLocalWorld: boolean) => void;
    canRestore: () => boolean;
    canSync: () => boolean;
    onOpen?: () => void;
    onClose?: () => void;
}) {
    const { root } = options;
    const button = root.querySelector<HTMLButtonElement>("#open-cloud")!;
    const dialog = root.querySelector<HTMLDialogElement>("#cloud-save")!;
    const keyField = root.querySelector<HTMLInputElement>("#cloud-key")!;
    const show = statusText(root.querySelector<HTMLElement>("#cloud-status")!);
    const save = root.querySelector<HTMLButtonElement>("#cloud-upload")!;
    const load = root.querySelector<HTMLButtonElement>("#cloud-restore")!;
    const reveal = root.querySelector<HTMLButtonElement>("#cloud-reveal")!;
    const close = root.querySelector<HTMLButtonElement>("#cloud-close")!;
    const last = readStorage(revisionStorage);
    let revision = last && /^\d+$/.test(last) ? Number(last) : undefined;
    let timer: number | undefined;
    let pending = false;
    let busy = false;

    function setRevision(value: number) {
        revision = value;
        writeStorage(revisionStorage, String(value));
    }

    async function request(key: string, { upload, match, signal }: { upload?: CloudSave; match?: number; signal?: AbortSignal } = {}) {
        const headers: Record<string, string> = { Authorization: `Bearer ${key}` };
        if (upload) {
            headers["If-Match"] = `"${match}"`;
            headers["Content-Type"] = "application/json";
        }
        const result = await fetch("/api/cloud-save", {
            method: upload ? "PUT" : "GET",
            headers,
            body: upload ? JSON.stringify(upload) : undefined,
            signal,
        });
        const data = await result.json() as {
            save?: unknown; revision?: number; homestead?: boolean; homesteadError?: string; message?: string;
        };
        if (!result.ok || !Number.isSafeInteger(data.revision)) throw new Error(data.message ?? "Save service unavailable.");
        return { ...data, revision: data.revision! };
    }

    function setBusy(value: boolean) {
        busy = value;
        save.disabled = value || !options.canSync();
        reveal.disabled = !options.canSync();
        load.disabled = value || !options.canRestore();
    }

    async function publish(interactive: boolean) {
        if (busy || !options.canSync()) return;
        const key = accountKey(interactive);
        if (!key || (!interactive && revision === undefined)) return;
        pending = false;
        const profile = options.read();
        setBusy(true);
        try {
            let current = revision;
            if (current === undefined) {
                const remote = await request(key);
                if (remote.save) throw new Error("This account has a saved profile. Restore it before uploading.");
                current = remote.revision;
            }
            const result = await request(key, { upload: profile, match: current });
            setRevision(result.revision);
            button.textContent = "Cloud save";
            show("Your profile is synced. Use the save key to open it on another device.");
        } catch (error) {
            button.textContent = "Cloud save needs attention";
            show(error instanceof Error ? error.message : "Could not save.");
        } finally {
            setBusy(false);
            if (pending) queue();
        }
    }

    function queue() {
        if (revision === undefined || !options.canSync()) return;
        pending = true;
        clearTimeout(timer);
        timer = window.setTimeout(() => void publish(false), 650);
    }

    save.onclick = () => void publish(true);
    load.onclick = async () => {
        if (busy || !options.canRestore() || !options.canSync()) return;
        const key = keyField.value.trim() || accountKey();
        if (!validAccountKey(key)) {
            show("Paste the save key from your other device.");
            return;
        }
        setBusy(true);
        clearTimeout(timer);
        pending = false;
        try {
            const remote = await request(key);
            const profile = readCloudSave(remote.save);
            const homestead = cloudHomesteadState(remote);
            if (!profile && homestead === "missing") throw new Error("There is no save for that key on this server.");
            const current = accountKey();
            if (!writeStorage(accountKeyStorage, key)) throw new Error("This browser could not remember the save key.");
            setRevision(remote.revision);
            const preserveLocalWorld = current === key && homestead !== "ready";
            options.restore(profile ?? (current === key ? options.read() : undefined), homestead, preserveLocalWorld);
            keyField.value = "";
            button.textContent = "Cloud save";
            if (remote.homesteadError) {
                show(profile ? `Profile restored. ${remote.homesteadError}` : remote.homesteadError);
                return;
            }
            show(homestead === "ready" ? "Save restored. Choose Continue to reopen the homestead." : "Profile restored.");
        } catch (error) {
            show(error instanceof Error ? error.message : "Could not restore the save.");
        } finally {
            setBusy(false);
        }
    };
    reveal.onclick = () => {
        if (!options.canSync()) return;
        const key = accountKey(true);
        if (!key) {
            show("Save keys require a secure browser with local storage.");
            return;
        }
        keyField.type = "text";
        keyField.value = key;
        keyField.select();
        show("Anyone with this key can open this save. Copy it somewhere private.");
    };

    mountDialog(dialog, {
        openButton: button,
        closeButton: close,
        onOpen: () => {
            keyField.type = "password";
            keyField.value = "";
            setBusy(busy);
            if (!options.canSync()) show("Cloud save is disabled in a temporary chapter.");
            options.onOpen?.();
        },
        onClose: () => {
            keyField.value = "";
            options.onClose?.();
        },
    });
    return {
        queue,
        async checkHomestead(key: string): Promise<CloudHomestead | undefined> {
            try {
                return cloudHomesteadState(await request(key, { signal: AbortSignal.timeout(startupSaveTimeoutMs) }));
            } catch {
                // An unavailable cloud service must not prevent continuing the browser's own save.
                return undefined;
            }
        },
    };
}
