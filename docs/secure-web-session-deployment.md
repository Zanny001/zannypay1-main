# Secure browser session deployment

The Expo web build uses the same-origin path `/api/v1` for all API requests. The
`public/_redirects` rule proxies that path to the backend so the browser receives
the backend's Secure, HttpOnly session cookie as a first-party cookie.

## Required backend configuration

Set `CORS_ORIGINS` on the backend to the exact HTTPS origin(s) serving the web
application, comma-separated. Do not use `*`. Browser login, signup and logout
reject requests without an exact allowed Origin. Keep `JWT_SECRET` configured
and use HTTPS in production so the Secure cookie is accepted.

The proxy target currently matches the native client's default backend:
`https://zannypay-backend.onrender.com`. If the production backend hostname
changes, update `public/_redirects` and the native API default together.

## Acceptance checks before enabling browser sign-in

- Confirm `GET /api/v1/auth/web/session` returns unauthenticated before login.
- Sign up and log in through the web UI; verify the cookie is Secure, HttpOnly,
  SameSite=Lax and scoped to `/api/v1`.
- Reload the page and confirm the session is restored from the server.
- Confirm customer profile, balance, transaction and request-queue data are not
  persisted in localStorage/AsyncStorage on web.
- Log out and confirm the server session is revoked and the cookie is cleared.
- Reset the customer's PIN and confirm the browser session is rejected.
- Reject login/signup/logout from an unlisted Origin.
- Verify the same-origin proxy preserves POST bodies, status codes and Set-Cookie.

This proxy does not configure Render environment variables. The backend's
`CORS_ORIGINS` allowlist must be set by the deployment owner before web login
can succeed.
