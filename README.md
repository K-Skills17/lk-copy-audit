# LK Digital — Copy Audit Engine v2.0

AI-powered copywriting audit tool. Paste copy or scan any URL — scored against LK Digital's 12 Principles SOP.

## Features

- **Paste Mode** — paste any copy, get instant scoring (runs in browser, no API needed)
- **URL Scan Mode** — enter any public URL, AI extracts and audits all copy with rewrite suggestions
- **12 SOP Principle Scoring** — each principle scored 0-100 with actionable tips
- **Banned Word Detection** — 40+ weak/vague words flagged
- **CTA Analysis** — weak vs strong call-to-action language
- **Readability Stats** — Flesch-Kincaid, passive voice %, sentence analysis
- **AI Rewrites** — side-by-side current vs. improved copy (URL mode)

## Deploy to Vercel

### 1. Push to GitHub

Upload all files to your repo. The structure must be:

```
(repo root)
├── api/
│   └── audit.js        ← Serverless function
├── src/
│   ├── App.jsx
│   └── main.jsx
├── public/
│   └── favicon.svg
├── index.html
├── package.json
├── vercel.json
└── vite.config.js
```

### 2. Deploy on Vercel

- Go to vercel.com → Import your repo
- Framework: Vite (auto-detected)
- Deploy

### 3. Add your Anthropic API Key (required for URL scanning)

- In Vercel dashboard → your project → **Settings** → **Environment Variables**
- Add: `ANTHROPIC_API_KEY` = `sk-ant-...` (your key from console.anthropic.com)
- Click **Save** → **Redeploy**

Paste mode works without an API key. URL scanning requires the key.

## Get an Anthropic API Key

1. Go to https://console.anthropic.com
2. Sign up / sign in
3. Go to API Keys → Create Key
4. Copy the key and add it to Vercel environment variables

## Local Development

```bash
npm install
npm run dev
```
