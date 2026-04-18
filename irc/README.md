# IRC (ergo)

Replace the placeholder [`Dockerfile`](Dockerfile) with the official **ergo** image and configs from [`docs/04-irc-x402-flow-protocol.md`](../docs/04-irc-x402-flow-protocol.md).

For local demos, Python bots use **pydle** against `IRC_SERVER` / `IRC_CHANNELS` (see [`agents/README.md`](../agents/README.md)); production ops still benefit from ergo’s TLS + WebSocket gateway as in the doc.
