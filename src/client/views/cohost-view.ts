import { cohostNameLimit } from "../../domain/cloud-save";
import { statusText } from "../ui/status";
import { accountKey } from "./cloud-view";

type Grant = { id: string; name: string; created: number };

/** URL parameter that carries a co-host invite token. */
export const cohostParam = "cohost";

/** The link a co-host opens. It carries the grant token, so the owner shares it privately. */
export function cohostLink(token: string, base: string) {
    const url = new URL("/", base);
    url.searchParams.set(cohostParam, token);
    return url.href;
}

/** Let the owner issue, list and revoke co-host invites inside the Cloud save dialog. */
export function mountCohosts(root: HTMLElement, canManage: () => boolean) {
    const section = root.querySelector<HTMLElement>("#cohosts")!;
    const form = section.querySelector<HTMLFormElement>("#cohost-form")!;
    const name = section.querySelector<HTMLInputElement>("#cohost-name")!;
    const link = section.querySelector<HTMLInputElement>("#cohost-link")!;
    const list = section.querySelector<HTMLUListElement>("#cohost-list")!;
    const show = statusText(section.querySelector<HTMLElement>("#cohost-status")!);
    name.maxLength = cohostNameLimit;

    async function api<T>(path = "", init: RequestInit = {}): Promise<T | undefined> {
        const key = accountKey();
        if (!key) throw new Error("Create or continue your farm first. Co-hosts open the farm saved with your key.");
        const headers: Record<string, string> = { Authorization: `Bearer ${key}` };
        if (init.body) headers["Content-Type"] = "application/json";
        const response = await fetch(`/api/cohosts${path}`, { ...init, headers });
        if (response.status === 204) return undefined;
        const data = await response.json() as T & { message?: string };
        if (!response.ok) throw new Error(data.message ?? "Co-host service unavailable.");
        return data;
    }

    function render(grants: readonly Grant[]) {
        if (!grants.length) {
            const empty = document.createElement("li");
            empty.textContent = "No co-hosts yet.";
            list.replaceChildren(empty);
            return;
        }
        list.replaceChildren(...grants.map((grant) => {
            const item = document.createElement("li");
            const label = document.createElement("span");
            label.textContent = grant.name;
            const revoke = document.createElement("button");
            revoke.type = "button";
            revoke.textContent = "Revoke";
            revoke.setAttribute("aria-label", `Revoke ${grant.name}`);
            revoke.onclick = async () => {
                revoke.disabled = true;
                try {
                    await api(`/${grant.id}`, { method: "DELETE" });
                    show(`${grant.name} can no longer open this farm. A room already open keeps running.`);
                } catch (error) {
                    show(error instanceof Error ? error.message : "Could not revoke the invite.");
                }
                await refresh();
            };
            item.append(label, revoke);
            return item;
        }));
    }

    async function refresh() {
        try {
            render((await api<{ grants: Grant[] }>())?.grants ?? []);
        } catch (error) {
            list.replaceChildren();
            show(error instanceof Error ? error.message : "Could not load co-hosts.");
        }
    }

    form.onsubmit = async (event) => {
        event.preventDefault();
        try {
            const grant = await api<Grant & { token: string }>("", { method: "POST", body: JSON.stringify({ name: name.value }) });
            link.hidden = false;
            link.value = cohostLink(grant!.token, location.href);
            link.select();
            name.value = "";
            show(`Send this link to ${grant!.name} privately. It appears only once.`);
        } catch (error) {
            show(error instanceof Error ? error.message : "Could not create the invite.");
        }
        await refresh();
    };

    return {
        /** Refresh the list when the dialog opens. A co-host session or temporary chapter cannot manage grants. */
        open() {
            link.hidden = true;
            link.value = "";
            section.hidden = !canManage();
            if (!section.hidden) void refresh();
        },
        close() { link.value = ""; },
    };
}
