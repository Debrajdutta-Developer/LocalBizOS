# LocalBizOS — WhatsApp Customer Bot Setup

LocalBizOS V9 exposes a Meta WhatsApp Cloud API webhook at:

`https://YOUR_DOMAIN/api/whatsapp/webhook`

For the current Render deployment this is expected to be:

`https://localbizos.onrender.com/api/whatsapp/webhook`

## What the customer experiences

A customer sends a normal WhatsApp message to the business WhatsApp number. Meta sends the inbound message to LocalBizOS. LocalBizOS links the WhatsApp phone number to a customer record when possible, reads only the business data required for the request, stores the conversation, generates a safe reply, and sends the reply back through WhatsApp Cloud API.

Supported customer commands currently include:

- hello / hi
- my due / outstanding
- last invoice
- product stock / availability
- pay 500 / payment request

Accounting mutations are intentionally not executed directly from arbitrary customer messages.

## Required Render environment variables

Set these in the Render service Environment page. Never commit real secrets to GitHub.

- `WHATSAPP_VERIFY_TOKEN` — a private random string you choose. Enter the same string in Meta when configuring the webhook.
- `WHATSAPP_APP_SECRET` — the Meta app secret, used to verify webhook signatures.
- `WHATSAPP_ACCESS_TOKEN` — WhatsApp Cloud API access token.
- `WHATSAPP_PHONE_NUMBER_ID` — the Phone Number ID shown in WhatsApp API setup.
- `WHATSAPP_API_VERSION` — Graph API version used by the deployment.
- `BUSINESS_NAME` — name shown in payment responses.
- `BUSINESS_UPI_ID` — optional, required for customer UPI payment-link responses.

## Meta webhook configuration

In your Meta app's WhatsApp webhook configuration:

1. Set Callback URL to `https://localbizos.onrender.com/api/whatsapp/webhook`.
2. Set Verify Token to exactly the same value as `WHATSAPP_VERIFY_TOKEN` in Render.
3. Verify/save the webhook.
4. Subscribe the WhatsApp Business Account webhook to the `messages` field so inbound customer messages reach LocalBizOS.

## Number and Cloud API setup

Use a WhatsApp Business Platform phone number attached to the Meta WhatsApp Cloud API setup. Put its Phone Number ID in `WHATSAPP_PHONE_NUMBER_ID`. Put a valid API access token in `WHATSAPP_ACCESS_TOKEN`.

Do not paste access tokens or the Meta App Secret into chat, screenshots, commits, or public files. Enter them directly in Render's environment-variable UI.

## Test

After Render deploys the latest commit and Meta confirms the webhook:

1. Send `hi` to the WhatsApp Business number from a different/customer WhatsApp account.
2. LocalBizOS should record the inbound message and send a reply through Cloud API.
3. Sign in to LocalBizOS and open **WhatsApp Inbox** to see the conversation.
4. Create a LocalBizOS customer with the same phone number, including country code where practical, then send `my due` or `last invoice` to test customer-linked answers.

## Security notes

- POST webhook signatures are validated when `WHATSAPP_APP_SECRET` is configured.
- Duplicate Meta message IDs are ignored.
- Admin conversation endpoints require a valid signed LocalBizOS admin session.
- The customer bot is deliberately read-only for accounting data. High-impact bookkeeping changes should require owner/admin confirmation.

## Not included automatically

Meta account creation, phone-number ownership verification, business/platform verification where required, and issuing production access tokens happen in Meta's own account UI and cannot be completed by repository code alone.
