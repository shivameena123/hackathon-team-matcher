# Turning on optional AI features

HackMatch can use an OpenAI-compatible AI service for the Requirement Analyzer and to read details from pasted hackathon emails. If AI is missing or unavailable, the Requirement Analyzer uses its local keyword suggestions. Email extraction continues to show a clear setup message when it is not configured.

## Set up a provider key

1. Create an API key with your chosen OpenAI-compatible provider and check its billing and usage limits. API calls may cost money.
2. Open `backend/.env` on your computer. Add the settings below and replace the example values with your own. Keep this file private and never commit it to Git.
3. Restart the backend so it reads the new values.
4. From the `backend` folder, run `npm run check:ai`. It sends one small test request and prints only safe status information. It never prints your key or the provider response.

```dotenv
AI_PROVIDER=openai
AI_API_KEY=replace_with_your_provider_key
AI_MODEL=replace_with_a_model_name
# Optional; defaults to the OpenAI-compatible chat endpoint.
# Must use HTTPS and must not contain credentials.
# AI_BASE_URL=https://api.openai.com/v1/chat/completions
```

`AI_PROVIDER`, `AI_API_KEY`, and `AI_MODEL` must all be set for the AI path to run. `AI_BASE_URL` is optional and lets you use a different HTTPS OpenAI-compatible endpoint. Keyword suggestions do not need an API key. If a provider request fails, the analyzer falls back to keyword suggestions.
