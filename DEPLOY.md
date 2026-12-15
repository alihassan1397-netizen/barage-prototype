# Put Pitlean live on pitlean.com

You can do step 1 right now. The site works straight away in Preview mode (accounts stay in each browser).
Steps 2 to 4 turn on real accounts and email codes.

## 1. Host the site (Netlify, free, about 5 minutes)
1. Unzip `pitlean-web.zip`. You get a folder called `pitlean-web`.
2. Go to https://app.netlify.com/drop, sign up, and drag the `pitlean-web` folder onto the page.
3. Netlify gives you a test address (something.netlify.app). Open it on your iPhone in Safari to try it.
4. Site configuration > Domain management > Add a domain > `pitlean.com`.
5. Netlify shows the DNS records to add. At the company where you bought pitlean.com, open DNS settings and add them
   (usually an A record for `@` and a CNAME for `www`). Netlify then turns on HTTPS by itself. DNS can take up to a few hours.

To update the site later: Netlify > Deploys > drag the new folder in again.

## 2. Create the account server (Supabase, free)
1. https://supabase.com > New project (region: closest to the UAE, e.g. Mumbai or Frankfurt). Save the database password somewhere safe.
2. SQL Editor > New query > paste everything from `pl/supabase-setup.sql` > Run.
3. Authentication > Sign In / Providers > Email: keep Email on and "Confirm email" on. Minimum password length 8.
4. Authentication > URL Configuration > Site URL: `https://pitlean.com`.
5. Project Settings > API: copy the **Project URL** and the **anon public** key into `pl/config.js`, then re-upload the folder (step 1.6).

## 3. Email sending (needed, Supabase's built-in email only reaches your own team)
1. Make a free account at https://resend.com, add the domain `pitlean.com`, and add the DNS records it shows at your registrar.
2. Supabase > Authentication > Emails > SMTP Settings > Enable custom SMTP:
   host `smtp.resend.com`, port `465`, user `resend`, password = your Resend API key, sender `no-reply@pitlean.com`, name `Pitlean`.
3. Supabase > Authentication > Emails > Templates: in BOTH "Confirm signup" and "Magic Link", put the code in the email, for example:
   `<h2>Your Pitlean code</h2><p style="font-size:28px;letter-spacing:6px"><b>{{ .Token }}</b></p><p>It expires in 1 hour.</p>`
4. Authentication > Rate Limits: raise "emails per hour" (e.g. 100) once SMTP works.

## 4. Check it
Open https://pitlean.com, Create account, enter your email, type the 6-digit code, pick a username and password.
Sign out (bottom of Your profile or Settings), then sign in with your username and password.
On a computer, tapping RIDE says riding is on your phone. On iPhone Safari, RIDE opens the recorder.
