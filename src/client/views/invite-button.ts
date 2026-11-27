/** The menu's invite button: copies a room link, or shows that a solo room takes no guests. */
export function mountInviteButton(copy: HTMLButtonElement) {
    let reset = 0;
    return {
        /** `shared` is false for a room hosted in this tab, which friends cannot join. */
        show(code: string, shared: boolean) {
            clearTimeout(reset);
            copy.disabled = !shared;
            copy.title = shared ? "" : "This farm runs on this device. Friends can join a farm on the room server.";
            copy.textContent = shared ? "Copy invite" : "Playing solo";
            if (!shared) {
                copy.onclick = null;
                return;
            }
            const invite = new URL(location.href);
            invite.searchParams.set("room", code);
            copy.onclick = async () => {
                try {
                    await navigator.clipboard.writeText(invite.href);
                    copy.textContent = "Copied!";
                } catch {
                    prompt("Copy this invite link:", invite.href);
                    copy.textContent = "Link ready";
                }
                clearTimeout(reset);
                reset = window.setTimeout(() => { copy.textContent = "Copy invite"; }, 2200);
            };
        },
    };
}
