# Streaming Architecture Report

## Architecture Patterns
- **Embeds & Iframes**: Most streaming sites embed third-party HLS/DASH streams via responsive iframe containers.
- **Player Controls**: Custom skinning over native HTML5 video players or JW Player / Video.js.
- **Multi-Server Redundancy**: Offering 3-5 alternative server feeds (Server 1 HD, Server 2 SD, Server 3 Mobile) to handle traffic spikes during major fixtures (El Clásico, Champions League finals).
