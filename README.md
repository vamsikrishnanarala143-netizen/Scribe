# Clinic Scribe

Record a fictional consultation, review the draft, approve the visit and download a PDF.
The React app calls the FastAPI service directly. Both services deploy from the same GitHub repository.

**Demo only.** Use fictional patients and recordings. Everyone with the shared demo login can read the saved visits. The app has no login rate limiting, signup or EMR integration.

## Deploy from GitHub

Push the whole project to one GitHub repository. Connect the same `main` branch to both hosts.

| Host | Root directory | Configuration | Runtime |
| --- | --- | --- | --- |
| Railway | `/backend` | Set **Config File** to `/backend/railway.json` | Python 3.11 with Railpack |
| Vercel | `frontend` | [vercel.json](frontend/vercel.json) | Node.js 22 with Vite |

### 1. Create the Supabase tables

Create a dedicated Supabase project and run [backend/schema.sql](backend/schema.sql) in its SQL Editor. The script creates the doctor and visits tables and enables row level security. Keep the project URL and [server secret key](https://supabase.com/docs/guides/api/api-keys) for Railway.

### 2. Deploy the API on Railway

Connect the GitHub repository to a Railway service. Set both paths in the table above. Railway resolves the [config file from the repository root](https://docs.railway.com/deployments/monorepo), independently of the service root.

Use [backend/.env.example](backend/.env.example) as the template for **Variables**. Fill every blank value before deploying.

| Variable | Value |
| --- | --- |
| `SUPABASE_URL` | Project URL such as `https://your-project.supabase.co` |
| `SUPABASE_SECRET_KEY` | Supabase secret key or legacy service role key |
| `DEEPGRAM_API_KEY`, `GROQ_API_KEY` | Keys from the respective providers |
| `DEMO_USERNAME`, `DEMO_PASSWORD` | Your private demo login. Choose a unique password. |
| `TOKEN_SECRET` | A separate random value of at least 32 characters. Generate one locally with `python -c "import secrets; print(secrets.token_urlsafe(32))"`. |
| `FRONTEND_ORIGIN` | One exact Vercel production origin, e.g. `https://your-app.vercel.app`. If unknown, keep `http://localhost:5173` until step 4. |
| `DEEPGRAM_MODEL`, `DEEPGRAM_LANGUAGE`, `GROQ_MODEL` | Optional. The template contains the defaults. |

Deploy the service. [railway.json](backend/railway.json) starts Uvicorn on Railway's assigned `PORT` and checks `/health`. Under **Networking**, [generate a public domain](https://docs.railway.com/networking/public-networking). Open `https://your-api.up.railway.app/health` with your domain and check for `{"ok":true}`.

### 3. Deploy the frontend on Vercel

Import the same repository and [select the root directory](https://vercel.com/docs/monorepos) `frontend`. The configuration runs `npm ci`, then `npm run build`, and serves `dist`.

Set **only** `VITE_API_URL` to the Railway public HTTPS origin, for example `https://your-api.up.railway.app`. Leave off `/health` and any other path. Deploy and copy the stable production URL. [Vite embeds client variables in the browser bundle](https://vite.dev/guide/env-and-mode.html), so keep passwords and provider keys on Railway.

### 4. Connect and verify

1. Set Railway's `FRONTEND_ORIGIN` to the Vercel production URL, including `https://`. Apply the change and redeploy the API. Only this origin is allowed by the browser CORS configuration.
2. Open the Vercel URL, log in with the credentials from Railway and save a fictional profile under **Doctor profile**. Refresh the page and reopen **Doctor profile** to verify the saved details.
3. Under **Scribe**, enter a fictional name and age, confirm consent and select **Start recording**. Allow microphone access, record a short fictional visit, review the draft, then save it and download the PDF from **Visit history**. This step calls Deepgram and Groq. The health check alone does not test provider keys.

If the API domain changes, update `VITE_API_URL` and rebuild on Vercel. If the frontend domain changes, update `FRONTEND_ORIGIN` and redeploy on Railway.

## Run locally

Use Python 3.11 and Node.js 22. Complete the Supabase setup above. In PowerShell, start the backend from the repository root.

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
# Fill in .env and keep FRONTEND_ORIGIN=http://localhost:5173
.\.venv\Scripts\python.exe -m uvicorn main:app --reload
```

In a second terminal, start the frontend from the repository root.

```powershell
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`. The default local API is `http://localhost:8000`. To change it, copy [frontend/.env.example](frontend/.env.example) to `frontend/.env` and edit the URL. Keep all real `.env` files out of Git.

Run `.\.venv\Scripts\python.exe -m unittest -v` inside `backend` for offline checks. Run `npm run build` inside `frontend` to verify the static build.

## Data flow and limits

Recording stops before the app sends audio to Deepgram. The app does not save audio in Supabase. It sends the transcript to Groq and stores the transcript with the approved record in Supabase. Refreshing the page discards unsaved drafts.

Download an A4 consultation summary from **Visit history**. The API generates each PDF on demand using the doctor and clinic details saved with the visit. Missing profile fields are omitted. The transcript and draft flags stay out of the PDF. The embedded Bitstream Vera fonts work best for Latin-script reports.

## Visit history and Trash

**Delete** moves a visit and its PDF to **Trash** after confirmation. Use **Restore** to return it to history. No clinical data is erased and files on a device are unaffected.

For existing Supabase projects, run these two statements once in the SQL editor to enable shared Trash. New projects already include them in [schema.sql](backend/schema.sql).

```sql
alter table public.visits add column if not exists trashed_at timestamptz;
grant update (trashed_at) on table public.visits to service_role;
```

Until the column exists, Trash hides visit IDs only in the current browser. Clearing site data or enabling shared Trash makes locally hidden visits visible again. Once enabled, Trash applies to everyone with the shared login. The API excludes those visits from normal history and blocks PDF downloads until restored.
