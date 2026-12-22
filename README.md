# TechieSchool

## Deployment

- Deploy `frontend/` as a Next.js project on Vercel and set
  `NEXT_PUBLIC_API_URL` to the public API URL ending in `/api`.
- Deploy `backend/` as a Node.js web service on Render (`npm ci` to build,
  `npm start` to run).
- Create a PostgreSQL database on Neon, then run `backend/schema.sql` against it.
- Configure the backend with `DATABASE_URL`, a strong `JWT_SECRET`,
  `CORS_ORIGIN` set to the frontend origin, and `FRONTEND_URL` set to the same
  origin. Keep provider credentials in the hosting platform's secret settings;
  do not commit `.env` files.
- The example OTP provider is for development only. Configure a real OTP
  provider and payment credentials before enabling those production flows.
- Login ID and password credentials can be set or reset by a super admin from
  the dashboard's **User credentials** section. Run `backend/schema.sql` to add
  the credential columns and unique login ID index before using password login.