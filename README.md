# Vinxa Web 🎙️

### AI-Powered Meeting Recorder & Smart Notetaker

Vinxa Web is an AI-powered, browser-based meeting recorder and notetaker designed to simplify meeting documentation. It captures meeting audio, processes conversations using AI, and generates structured meeting notes, summaries, important decisions, and action items.

The goal is to help users focus on conversations instead of manually taking notes.

---

## ✨ Key Features

- 🎤 **Meeting Recording:** Capture microphone and supported browser-tab audio.
- 📝 **Live Transcription:** Convert meeting conversations into text.
- 🤖 **AI-Powered Summaries:** Generate concise meeting summaries using Google Gemini.
- 💡 **Key Discussion Points:** Extract important topics discussed during meetings.
- ✅ **Action Items:** Identify tasks and responsibilities from conversations.
- 📌 **Decision Tracking:** Highlight important decisions made during meetings.
- 💾 **Meeting History:** Save and access previous meeting information.
- 🔗 **Shareable Meetings:** Share meeting notes through links.

*Note: Features are being developed and tested incrementally. Availability depends on the current implementation and API configuration.*

---

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| React | Frontend development |
| TypeScript | Type-safe development |
| Vite | Development server and build tool |
| Tailwind CSS | UI styling |
| Browser APIs | Microphone and browser-tab audio capture |
| MediaRecorder API | Audio recording |
| Web Audio API | Audio processing |
| Google Gemini API | AI-powered meeting analysis and summaries |
| Supabase | Backend services |
| PostgreSQL | Database |
| Supabase Storage | Audio file storage |
| Supabase Edge Functions | Backend operations and AI integration |

---

## 🏗️ System Architecture

```text
             USER
               |
               v
       React + TypeScript
          Frontend
               |
               v
        Browser APIs
               |
       Audio Recording
               |
               v
      Audio Processing
               |
               v
     Transcription Pipeline
               |
               v
        Meeting Transcript
               |
               v
      Supabase Edge Functions
               |
               v
          Gemini API
               |
       AI Meeting Analysis
               |
      ---------------------
      |         |         |
   Summary  Decisions  Action Items
      |         |         |
      ---------------------
               |
               v
       Supabase Database
               |
               v
        Meeting Dashboard
```

---

## ⚙️ Getting Started

Follow these steps to run the project locally.

### 1. Clone the Repository

```bash
git clone <YOUR_REPOSITORY_URL>
```

### 2. Navigate to the Project

```bash
cd vinxa-web
```

### 3. Install Dependencies

```bash
npm ci
```

### 4. Configure Environment Variables

Create a `.env` file in the project root using the provided `.env.example`.

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

Configure any additional variables required by the existing Supabase Edge Functions.

**Important:** Never expose your Gemini API key or Supabase service-role key in frontend environment variables. Keep secret keys on the backend.

### 5. Start the Development Server

```bash
npm run dev
```

Open the local URL displayed in your terminal.

---

## 🗄️ Backend Setup

Vinxa Web uses Supabase for backend services.

Supabase provides:

- PostgreSQL database for meeting information.
- Storage for recorded audio files.
- Edge Functions for backend processing.
- Row Level Security (RLS) for database access control.

The Gemini API is integrated through backend functions to process meeting content and generate AI-powered notes.

---

## 🔐 Security

Security is an important part of Vinxa Web.

- Supabase Row Level Security (RLS) protects meeting data.
- Secret API keys must remain on the backend.
- Access to meeting records should be restricted to authorized users.
- Shared meeting links should provide read-only access.
- Backend functions should implement appropriate authorization and rate limiting.

---

## 🚀 Future Enhancements

- Multilingual meeting transcription.
- Improved speaker identification.
- AI-powered meeting highlights.
- Search and question-answering across previous meetings.
- Jira and Azure DevOps integration.
- Improved audio processing and transcription reliability.

---

## 📁 Project Structure

```text
vinxa-web/
│
├── public/
├── src/
│   ├── components/
│   ├── pages/
│   ├── hooks/
│   ├── lib/
│   └── ...
│
├── supabase/
│   ├── functions/
│   └── migrations/
│
├── .env.example
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

*The structure above is illustrative; actual folders may differ.*

---

## 🧪 Testing and Build

Run the available project checks:

```bash
npm run build
```

For local development:

```bash
npm run dev
```

Audio recording, transcription, Gemini integration, Supabase permissions, and sharing should also be tested separately in a configured environment.

---

## 🎯 Project Objective

The primary objective of Vinxa Web is to make meetings more productive by automating the process of recording, transcribing, summarizing, and organizing meeting information using Artificial Intelligence.

---

## 👨‍💻 Project Status

**Development in Progress**

Vinxa Web is under active development. Features and integrations are being implemented and validated incrementally.

---

