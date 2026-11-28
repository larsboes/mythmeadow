/** Show the shareable room code and keep the existing copy-link shortcut. */
export function mountInviteButton(copy: HTMLButtonElement, roomCode: HTMLElement) {
    let reset = 0;
    return (code: string | undefined) => {
        clearTimeout(reset);
        copy.hidden = roomCode.hidden = !code;
        if (!code) {
            copy.onclick = null;
            roomCode.textContent = "";
            return;
        }
        roomCode.textContent = `Room code: ${code}`;
        copy.textContent = "Copy invite";
        const invite = new URL(location.href);
        invite.searchParams.delete("solo");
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
    };
}
