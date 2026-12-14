# Telep IO MCP server

One remote MCP server for every Telep IO product. Your AI assistant can host a multiplayer game server (Dedi), summarize a YouTube video (Sumvid), find AI tools for game development (StarterLoot), read the news (Bloomer, Telep Verified) and run a website checkup (Telep IO).

- Endpoint: `https://mcp.telep.io/mcp` (Streamable HTTP)
- No account or API key. Free tools work right away.
- Paid tools are priced per call and paid with [x402](https://www.x402.org/) in USDC on Base. A failed call is not charged.

## Install

Claude Code:

```
claude mcp add --transport http telep https://mcp.telep.io/mcp
```

Codex CLI:

```
codex mcp add telep --url https://mcp.telep.io/mcp
```

or in `~/.codex/config.toml`:

```toml
[mcp_servers.telep]
url = "https://mcp.telep.io/mcp"
```

Cursor, Windsurf, VS Code and other clients:

```json
{ "mcpServers": { "telep": { "url": "https://mcp.telep.io/mcp" } } }
```

Claude.ai and Claude Desktop: Settings > Connectors > Add custom connector > `https://mcp.telep.io/mcp`

## Tools

| Tool | Price | What it does |
| --- | --- | --- |
| telep_list_products | Free | Every Telep IO product, its pricing and which tools reach it |
| starterloot_find_tools | Free | Search 126 curated AI tools for beginner game developers |
| bloomer_latest | Free | Latest positive AI news from bloomer.news |
| telep_verified_latest | Free | Latest verified news story from news.telep.io |
| dedi_list_games | Free | Games Dedi can host and the hourly price |
| dedi_deploy_game | $0.12 per hour | Start a dedicated multiplayer game server and get a play link |
| dedi_server_status | Free | Status, play URL and expiry of a Dedi server |
| dedi_extend_server | $0.12 per hour | Add hours to a Dedi server |
| sumvid_summarize_video | $0.03 | Summarize a YouTube video in 100+ languages |
| sumvid_get_transcript | $0.003 | Plain-text transcript of a YouTube video |
| site_checkup | $0.05 | PageSpeed, SEO and AI search readiness checkup with a ranked fix list |
| trades_site_score | $0.01 | Trades business website score (Ohio trades AI readiness study) |
| trades_benchmark | Free | Aggregate results of the Ohio trades AI readiness study |

## How paid tools work

Call a paid tool without payment and it returns the price as an x402 `PaymentRequired` object (in `structuredContent`, with `isError: true`). Ask the user, sign the payment, then call the tool again with the signed payment payload in `_meta["x402/payment"]`. The settlement receipt comes back in `_meta["x402/payment-response"]`. Each product settles its own payments, so this server never holds funds.

## Run it yourself

It is a single Cloudflare Worker with no dependencies: `npx wrangler deploy`.

Run by [Telep IO LLC](https://telep.io), Valley City, Ohio.
