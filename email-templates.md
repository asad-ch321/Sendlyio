# Sendlyio — Supabase Auth Email Templates

Branded, email-client-safe HTML (inline CSS, bulletproof button) for Supabase →
**Authentication → Emails**. For each template, set the **Subject** and paste the
**HTML** into the message body.

Brand: primary `#7C3AED` → `#A855F7` (violet), text `#1A1B2E`, muted `#6B7280`.
Logo: text wordmark "Sendlyio" (swap for an `<img>` if you host a logo at a public
URL, e.g. `https://sendlyio.com/logo.png`).

Supabase variables used: `{{ .ConfirmationURL }}` (action link), `{{ .Email }}`.

---

## 1. Confirm signup
**Subject:** `Confirm your Sendlyio account`

```html
<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f5f5fb;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5fb;padding:32px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #ececf5;border-radius:16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
          <tr><td style="padding:28px 32px 0;">
            <img src="https://sendlyio.com/logo.png" alt="Sendlyio" width="130" style="display:block;border:0;height:auto;" />
          </td></tr>
          <tr><td style="padding:20px 32px 28px;">
            <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#1a1b2e;">Confirm your email</h1>
            <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4b4b63;">Welcome to Sendlyio! Confirm your email to activate your account and start sending cold email that actually replies.</p>
            <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#7C3AED;background-image:linear-gradient(135deg,#7C3AED,#A855F7);color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 30px;border-radius:10px;">Confirm email</a>
            <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#9090a8;">If you didn't create a Sendlyio account, you can safely ignore this email.</p>
          </td></tr>
          <tr><td style="padding:20px 32px 26px;border-top:1px solid #f0f0f7;">
            <p style="margin:0;font-size:12px;line-height:1.5;color:#a0a0b8;">Sendlyio · AI cold email that actually replies<br>Sent to {{ .Email }}</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>
```

---

## 2. Reset password
**Subject:** `Reset your Sendlyio password`

```html
<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f5f5fb;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5fb;padding:32px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #ececf5;border-radius:16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
          <tr><td style="padding:28px 32px 0;">
            <img src="https://sendlyio.com/logo.png" alt="Sendlyio" width="130" style="display:block;border:0;height:auto;" />
          </td></tr>
          <tr><td style="padding:20px 32px 28px;">
            <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#1a1b2e;">Reset your password</h1>
            <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4b4b63;">We received a request to reset your password. Choose a new one using the button below. This link expires in 1 hour.</p>
            <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#7C3AED;background-image:linear-gradient(135deg,#7C3AED,#A855F7);color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 30px;border-radius:10px;">Reset password</a>
            <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#9090a8;">If you didn't request this, you can safely ignore this email — your password won't change.</p>
          </td></tr>
          <tr><td style="padding:20px 32px 26px;border-top:1px solid #f0f0f7;">
            <p style="margin:0;font-size:12px;line-height:1.5;color:#a0a0b8;">Sendlyio · AI cold email that actually replies<br>Sent to {{ .Email }}</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>
```

---

## 3. Magic Link
**Subject:** `Your Sendlyio sign-in link`

```html
<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f5f5fb;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5fb;padding:32px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #ececf5;border-radius:16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
          <tr><td style="padding:28px 32px 0;">
            <img src="https://sendlyio.com/logo.png" alt="Sendlyio" width="130" style="display:block;border:0;height:auto;" />
          </td></tr>
          <tr><td style="padding:20px 32px 28px;">
            <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#1a1b2e;">Sign in to Sendlyio</h1>
            <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4b4b63;">Tap the button below to securely sign in. This link expires shortly and can only be used once.</p>
            <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#7C3AED;background-image:linear-gradient(135deg,#7C3AED,#A855F7);color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 30px;border-radius:10px;">Sign in</a>
            <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#9090a8;">If you didn't try to sign in, you can ignore this email.</p>
          </td></tr>
          <tr><td style="padding:20px 32px 26px;border-top:1px solid #f0f0f7;">
            <p style="margin:0;font-size:12px;line-height:1.5;color:#a0a0b8;">Sendlyio · AI cold email that actually replies<br>Sent to {{ .Email }}</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>
```

---

## 4. Invite user
**Subject:** `You've been invited to Sendlyio`

```html
<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f5f5fb;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5fb;padding:32px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #ececf5;border-radius:16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
          <tr><td style="padding:28px 32px 0;">
            <img src="https://sendlyio.com/logo.png" alt="Sendlyio" width="130" style="display:block;border:0;height:auto;" />
          </td></tr>
          <tr><td style="padding:20px 32px 28px;">
            <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#1a1b2e;">You're invited to Sendlyio</h1>
            <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4b4b63;">You've been invited to join Sendlyio. Accept the invite below to set up your account and get started.</p>
            <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#7C3AED;background-image:linear-gradient(135deg,#7C3AED,#A855F7);color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 30px;border-radius:10px;">Accept invite</a>
            <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#9090a8;">If you weren't expecting this invite, you can ignore this email.</p>
          </td></tr>
          <tr><td style="padding:20px 32px 26px;border-top:1px solid #f0f0f7;">
            <p style="margin:0;font-size:12px;line-height:1.5;color:#a0a0b8;">Sendlyio · AI cold email that actually replies<br>Sent to {{ .Email }}</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>
```

---

## 5. Change Email Address
**Subject:** `Confirm your new email`

```html
<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f5f5fb;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5fb;padding:32px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #ececf5;border-radius:16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
          <tr><td style="padding:28px 32px 0;">
            <img src="https://sendlyio.com/logo.png" alt="Sendlyio" width="130" style="display:block;border:0;height:auto;" />
          </td></tr>
          <tr><td style="padding:20px 32px 28px;">
            <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#1a1b2e;">Confirm your new email</h1>
            <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4b4b63;">Confirm this address as the new email for your Sendlyio account using the button below.</p>
            <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#7C3AED;background-image:linear-gradient(135deg,#7C3AED,#A855F7);color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 30px;border-radius:10px;">Confirm new email</a>
            <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#9090a8;">If you didn't request this change, contact support and secure your account.</p>
          </td></tr>
          <tr><td style="padding:20px 32px 26px;border-top:1px solid #f0f0f7;">
            <p style="margin:0;font-size:12px;line-height:1.5;color:#a0a0b8;">Sendlyio · AI cold email that actually replies<br>Sent to {{ .Email }}</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>
```
