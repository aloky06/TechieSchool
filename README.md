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
- School admins add students to configured classes with a parent/guardian
  mobile number. Parents must sign in with that number to see the matching
  student on the school's QR storefront.
- A super admin can create school-admin and publisher accounts for existing
  schools and publishers, and set or reset credentials from the dashboard's
  **User accounts** section. The admin overview includes platform-wide school,
  publisher, parent, student-order, and order data. Run `backend/schema.sql` to
  add the credential columns and unique login ID index before using password login.