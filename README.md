# FolkVoice

Say what you remember of an old folktale. FolkVoice finds the traditional tale and tells it back as a narrated video.

**Try it:** https://folk-voice-studio.replit.app/

## How it works

Speech-to-text → AI finds the real folktale → ElevenLabs voice → VEED Fabric video.

Record a half-remembered tale, or type a few clues. FolkVoice matches it to a documented traditional story, writes a short retelling, and brings it to life with a storyteller's voice and portrait. If the match is uncertain, choose from suggested tales before narration or video generation starts.

## Built with

- **Replit:** hosting, AI integration, PostgreSQL and App Storage.
- **ElevenLabs:** speech-to-text and storyteller narration.
- **VEED Fabric 1.0:** portrait animation from the narration.
- **React, TypeScript and Express:** mobile-first interface and API.

## Setup

This is a pnpm workspace built for Replit. Install dependencies with `pnpm install`, copy `.replit.example` to `.replit`, and configure your own database, App Storage, integrations and private runtime settings. Store credentials in Replit Secrets, never in source control.

Private configuration, environment files, uploaded portraits, generated media and logs are intentionally excluded.
