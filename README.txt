SHAURYA AI — SECURE GEMINI BACKEND

IMPORTANT SECURITY
- The API key previously pasted into chat is exposed. Revoke it in Google AI Studio.
- Create a replacement key.
- Never put the replacement key in index.html, a public GitHub repository, or a browser setting.
- Keep the real key only in the server-side .env file. The .gitignore already excludes .env.

RUN LOCALLY (Node.js 18 or newer)
1. Copy .env.example and name the copy .env.
2. Open .env and replace PASTE_NEW_KEY_HERE with your NEW key.
3. Open a terminal in this folder and run: npm start
4. Open http://localhost:3000

The website sends chat requests to /api/chat. The server calls Gemini using the secret environment variable. Default model: gemini-2.5-flash.

DEPLOYMENT
Deploy this folder as a Node.js server on a host that supports server-side environment variables. Set GEMINI_API_KEY and (optionally) GEMINI_MODEL in the host's private Environment Variables settings. Do not upload .env. A static-only host such as plain GitHub Pages cannot run server.mjs; it needs a separate backend/API deployment.

SCOPE
This backend enables text chat through Gemini. It does not magically provide image generation, web search, account login, billing, persistent cloud chat history, file extraction for PDFs/images, or agent tool execution. Those require separate integrations.

VERCEL OPTION (recommended if your website is already on Vercel)
- This project includes api/chat.js, which Vercel deploys as the secure /api/chat backend.
- Import the project folder/repository into Vercel.
- In Vercel: Project Settings -> Environment Variables, add GEMINI_API_KEY with your NEW key. Optionally add GEMINI_MODEL = gemini-2.5-flash.
- Redeploy after adding variables. Do not add the key to the HTML or commit a .env file.
