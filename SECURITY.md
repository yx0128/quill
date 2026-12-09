# Security policy

## Supported versions

| Version | Supported |
| --- | --- |
| 1.x | yes |
| < 1.0 | no |

## Reporting a vulnerability

Please **do not open a public issue** for a security problem. Use GitHub’s private
vulnerability reporting on the repository (Security → Report a vulnerability), or
contact the maintainer through the GitHub profile [@yx0128](https://github.com/yx0128).

Include:

- affected version/commit,
- steps to reproduce,
- impact (data loss, local file access, SSRF, XSS, etc.),
- any suggested fix.

You can expect an acknowledgement within a few days. Please allow time for a fix
before public disclosure.

## Threat model

Quill is a **local, single-user** app:

- The server binds to `127.0.0.1` and has no authentication.
- It is not designed to be exposed to a network or the public internet.
- The library is plain files under `data/` (or `QUILL_DATA_DIR`).
- Outbound requests happen only when the user adds a paper from a URL/DOI.

Do not deploy Quill on a public host, behind a public reverse proxy, or on a shared
machine without adding authentication and transport security.

## Built-in mitigations

- **SSRF guard:** extraction refuses non-HTTP(S), `localhost`, `127.0.0.0/8`,
  `10.0.0.0/8`, `192.168.0.0/16`, `172.16.0.0/12`, link-local `169.254.0.0/16`,
  `::1`, and `.local` hostnames. This is pattern-based, not a DNS-rebinding-proof
  egress firewall.
- **Resource limits:** 12 s outbound timeout, 4 MB page cap, 2 MB request body.
- **No HTML rendering:** publisher HTML is parsed for text; user Markdown is rendered
  as plain text (no `dangerouslySetInnerHTML`).
- **Download safety:** CSV downloads set `X-Content-Type-Options: nosniff`.
- **Path safety:** paper IDs are server-generated; filenames come from slugs and are
  confined to `data/papers/`.
- **No secrets:** the app requires no credentials and stores none.

## User responsibilities

- Keep the server on localhost.
- Back up `data/` (it is your entire library).
- Review quotes and metadata before citing; extraction can be incomplete.
- Treat publisher access terms with respect; Quill only reads public metadata pages.

## Dependency updates

Dependencies are pinned in `package-lock.json`. Run `npm audit` and the full test
gate before upgrading. Avoid adding native modules; they complicate portability.
