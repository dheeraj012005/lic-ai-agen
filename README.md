# LIC Mitra AI - Twilio + DeepSeek Voice Calling Agent

This is a full VS Code-ready project for a Hinglish LIC policy guidance voice-calling AI agent.

## Features

- Real outbound phone calls using Twilio Programmable Voice
- DeepSeek API as AI brain
- Hinglish Hindi + English call conversation
- Speech input using Twilio `<Gather>`
- Hindi text-to-speech using Twilio `<Say>` voice
- Dashboard for leads, calls, transcripts, summaries
- Lead statuses: NEW, HOT_LEAD, WARM_LEAD, CALLBACK, NOT_INTERESTED
- JSON database using `lowdb`
- Deploy-ready for Render/Railway/VPS

## Important safety and compliance

Use this only for customers/leads who gave consent to receive calls. Do not spam or auto-call random numbers. Do not promise fake returns, guaranteed bonus, or exact maturity unless you calculate from official LIC data.

## Requirements

- Node.js 18+
- Twilio account
- Twilio phone number with voice calling enabled
- DeepSeek API key
- Public HTTPS URL for webhooks. For local testing, use ngrok.

## Setup

```bash
npm install
cp .env.example .env
npm run dev
```

Edit `.env`:

```env
PORT=3000
BASE_URL=https://your-public-domain.com
ADMIN_PASSWORD=change-this-password
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=xxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_PHONE_NUMBER=+1XXXXXXXXXX
DEEPSEEK_API_KEY=sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxx
DEEPSEEK_MODEL=deepseek-chat
```

## Local testing with ngrok

```bash
npm run dev
ngrok http 3000
```

Set `BASE_URL` in `.env` to your ngrok HTTPS URL, for example:

```env
BASE_URL=https://abc123.ngrok-free.app
```

Restart the server after changing `.env`.

## Open dashboard

```text
http://localhost:3000
```

Enter your `ADMIN_PASSWORD` in the dashboard.

## How calling works

1. Add lead in dashboard.
2. Click Call.
3. Backend creates Twilio outbound call.
4. Twilio hits `/voice/start`.
5. Customer hears LIC Mitra AI greeting.
6. Customer speech is captured by Twilio `<Gather>`.
7. Speech text goes to DeepSeek.
8. DeepSeek returns Hinglish answer.
9. Twilio speaks answer and gathers next response.
10. Transcript is stored in `data/db.json`.
11. Click Summarize to update lead status.

## Deploy on Render

1. Push this folder to GitHub.
2. Create a new Render Web Service.
3. Set build command:

```bash
npm install
```

4. Set start command:

```bash
npm start
```

5. Add environment variables from `.env` in Render dashboard.
6. Use your Render HTTPS URL as `BASE_URL`.
7. Restart deployment.

## API endpoints

### Add Lead

```http
POST /api/leads
Authorization: Bearer ADMIN_PASSWORD
Content-Type: application/json

{
  "name": "Rahul",
  "phone": "+91XXXXXXXXXX",
  "city": "Delhi",
  "source": "Manual",
  "note": "Interested in family protection"
}
```

### Start Call

```http
POST /api/calls/start
Authorization: Bearer ADMIN_PASSWORD
Content-Type: application/json

{
  "leadId": "lead_id_here"
}
```

### Direct Call

```http
POST /api/calls/start
Authorization: Bearer ADMIN_PASSWORD
Content-Type: application/json

{
  "phone": "+91XXXXXXXXXX"
}
```

### Dashboard data

```http
GET /api/dashboard
Authorization: Bearer ADMIN_PASSWORD
```

## Notes

This project uses Twilio `<Gather>` and `<Say>`, not real-time streaming. It is easier to deploy and test. For a very natural low-latency human-like calling agent, upgrade later to Twilio Media Streams + real-time STT/TTS.
