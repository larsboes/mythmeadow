# Security policy

## Report a vulnerability

Do not open a public issue for a security problem. Report it privately:

- Use **Security → Report a vulnerability** on GitHub when private vulnerability reporting is turned on for this repository.
- Until then, send the maintainer a private message through GitHub and ask for a private channel. Do not include exploit details in the first message.

Include the affected commit or release tag, the component (room server, WebSocket, cloud save, homestead save, optional Gemini adapter, container image), the steps to reproduce, and the effect. You get a reply within seven days. This is a hobby project, so fix times vary.

## Supported versions

Only `main` and the latest release tag get security fixes.

## Scope

In scope: the Bun server in `src/server/`, the room protocol in `src/game/`, save and profile handling, and the files in `deploy/` and the `Dockerfile`. A self-hosted server is the host's responsibility; [Host Fablefurrow](docs/hosting.md) lists the settings that keep it safe. Out of scope: denial of service by traffic volume, and problems that need control of the host machine.
