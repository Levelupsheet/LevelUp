# Google Login Setup

Add these values to your EC2 `.env` file:

```env
GOOGLE_CLIENT_ID=your-google-oauth-client-id
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
GOOGLE_REDIRECT_URI=https://your-domain.com/api/auth/google/callback
AUTH_SECRET=generate-a-long-random-secret
```

Recommended Google Cloud OAuth settings:

- Authorized JavaScript origin: `https://your-domain.com`
- Authorized redirect URI: `https://your-domain.com/api/auth/google/callback`

After updating the env file, run your Prisma migration so the `User` table can store Google profile fields:

```bash
npx prisma migrate deploy
```

Then restart the app process on EC2.

## SheeTy Universe managed EC2 deployment

Use the Google OAuth Web application client for both products. Register these exact callback URLs in Google Auth Platform:
- https://cheat.sheethole.net/api/auth/google/callback
- https://onda.sheethole.net/api/auth/google/callback

The unified deployment checkout includes `python3 deploy/universe/configure-google.py` to configure both existing services securely. The canonical callback origin is read from server configuration, not the internal Next.js request URL. PKCE and a short-lived HTTP-only state cookie protect the authorization flow. Browser sessions remain product-specific; this is not universal SSO. Abyss remains guest-only.
