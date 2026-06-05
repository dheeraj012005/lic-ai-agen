import twilio from 'twilio';

export function getTwilioClient() {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) throw new Error('Missing Twilio credentials in .env');
  return twilio(sid, token);
}

export async function startOutboundCall({ to, leadId }) {
  const client = getTwilioClient();
  const from = process.env.TWILIO_PHONE_NUMBER;
  const baseUrl = process.env.BASE_URL;

  if (!from) throw new Error('Missing TWILIO_PHONE_NUMBER in .env');
  if (!baseUrl) throw new Error('Missing BASE_URL in .env');

  return client.calls.create({
    to,
    from,
    url: `${baseUrl}/voice/start?leadId=${encodeURIComponent(leadId || '')}`,
    statusCallback: `${baseUrl}/voice/status?leadId=${encodeURIComponent(leadId || '')}`,
    statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed'],
    statusCallbackMethod: 'POST'
  });
}
