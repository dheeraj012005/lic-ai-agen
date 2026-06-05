import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import twilio from 'twilio';
import { nanoid } from 'nanoid';
import { db, initDb } from './db.js';
import { askDeepSeek, summarizeCall } from './deepseek.js';
import { startOutboundCall } from './twilioClient.js';
import { adminAuth } from './auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const VoiceResponse = twilio.twiml.VoiceResponse;

app.use(cors());
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

function nowISO() {
  return new Date().toISOString();
}

function getCall(callSid) {
  return db.data.calls.find(c => c.callSid === callSid);
}

function getLead(leadId) {
  return db.data.leads.find(l => l.id === leadId);
}

function addTranscript(call, speaker, text) {
  call.transcript ||= [];
  call.transcript.push({ at: nowISO(), speaker, text });
}

function transcriptToText(call) {
  return (call?.transcript || []).map(t => `${t.speaker}: ${t.text}`).join('\n');
}

function safeSpeech(text) {
  return String(text || '')
    .replace(/[<>&]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 750);
}

function gatherWithSay(res, message, leadId, callSid) {
  const twiml = new VoiceResponse();
  const gather = twiml.gather({
    input: 'speech dtmf',
    action: `/voice/respond?leadId=${encodeURIComponent(leadId || '')}&callSid=${encodeURIComponent(callSid || '')}`,
    method: 'POST',
    speechTimeout: 'auto',
    timeout: 5,
    language: 'hi-IN',
    hints: 'LIC, policy, premium, maturity, insurance, tax saving, retirement, child plan, family protection'
  });

  gather.say({ language: 'hi-IN', voice: 'Polly.Aditi' }, safeSpeech(message));
  twiml.say({ language: 'hi-IN', voice: 'Polly.Aditi' }, 'Sorry ji, mujhe aapki voice receive nahi hui. Main call end kar raha hoon. Dhanyavaad.');
  res.type('text/xml').send(twiml.toString());
}

app.get('/health', (req, res) => {
  res.json({ ok: true, time: nowISO() });
});

app.post('/api/leads', adminAuth, async (req, res) => {
  const { name, phone, city, note, source } = req.body;
  if (!phone) return res.status(400).json({ error: 'phone is required' });

  const lead = {
    id: nanoid(10),
    name: name || '',
    phone,
    city: city || '',
    note: note || '',
    source: source || 'Manual',
    status: 'NEW',
    createdAt: nowISO(),
    updatedAt: nowISO()
  };
  db.data.leads.unshift(lead);
  await db.write();
  res.json({ lead });
});

app.get('/api/leads', adminAuth, async (req, res) => {
  await db.read();
  res.json({ leads: db.data.leads });
});

app.patch('/api/leads/:id', adminAuth, async (req, res) => {
  const lead = getLead(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Lead not found' });
  Object.assign(lead, req.body, { updatedAt: nowISO() });
  await db.write();
  res.json({ lead });
});

app.post('/api/calls/start', adminAuth, async (req, res) => {
  const { leadId, phone } = req.body;
  const lead = leadId ? getLead(leadId) : null;
  const to = phone || lead?.phone;
  if (!to) return res.status(400).json({ error: 'phone or leadId is required' });

  const call = await startOutboundCall({ to, leadId: leadId || '' });

  const callRow = {
    id: nanoid(10),
    callSid: call.sid,
    leadId: leadId || '',
    to,
    from: process.env.TWILIO_PHONE_NUMBER,
    status: call.status || 'queued',
    transcript: [],
    summary: null,
    createdAt: nowISO(),
    updatedAt: nowISO()
  };
  db.data.calls.unshift(callRow);
  if (lead) {
    lead.status = 'CALL_STARTED';
    lead.updatedAt = nowISO();
  }
  await db.write();
  res.json({ message: 'Call started', callSid: call.sid, call: callRow });
});

app.get('/api/calls', adminAuth, async (req, res) => {
  await db.read();
  res.json({ calls: db.data.calls });
});

app.get('/api/dashboard', adminAuth, async (req, res) => {
  await db.read();
  const leads = db.data.leads;
  const calls = db.data.calls;
  const stats = {
    leads: leads.length,
    calls: calls.length,
    hotLeads: leads.filter(l => l.status === 'HOT_LEAD').length,
    callbacks: leads.filter(l => l.status === 'CALLBACK').length,
    notInterested: leads.filter(l => l.status === 'NOT_INTERESTED').length
  };
  res.json({ stats, leads: leads.slice(0, 50), calls: calls.slice(0, 50) });
});

app.post('/voice/status', async (req, res) => {
  const { CallSid, CallStatus } = req.body;
  const call = getCall(CallSid);
  if (call) {
    call.status = CallStatus;
    call.updatedAt = nowISO();
    await db.write();
  }
  res.sendStatus(200);
});

app.post('/voice/start', async (req, res) => {
  const leadId = req.query.leadId || req.body.leadId || '';
  const callSid = req.body.CallSid || req.query.callSid || '';
  const lead = getLead(leadId) || {};
  let call = getCall(callSid);

  if (!call && callSid) {
    call = {
      id: nanoid(10),
      callSid,
      leadId,
      to: req.body.To || lead.phone || '',
      from: req.body.From || process.env.TWILIO_PHONE_NUMBER,
      status: 'in-progress',
      transcript: [],
      summary: null,
      createdAt: nowISO(),
      updatedAt: nowISO()
    };
    db.data.calls.unshift(call);
  }

  const greeting = lead.name
    ? `Namaste ${lead.name} ji, main LIC Mitra AI bol raha hoon. Ye ek short financial security guidance call hai. Kya main aapka 1 minute le sakta hoon?`
    : 'Namaste ji, main LIC Mitra AI bol raha hoon. Ye ek short financial security guidance call hai. Kya main aapka 1 minute le sakta hoon?';

  if (call) addTranscript(call, 'AI', greeting);
  await db.write();
  gatherWithSay(res, greeting, leadId, callSid);
});

app.post('/voice/respond', async (req, res) => {
  const leadId = req.query.leadId || '';
  const callSid = req.query.callSid || req.body.CallSid || '';
  const customerText = req.body.SpeechResult || req.body.Digits || '';
  const call = getCall(callSid);
  const lead = getLead(leadId) || {};

  if (!call) {
    const twiml = new VoiceResponse();
    twiml.say({ language: 'hi-IN', voice: 'Polly.Aditi' }, 'Technical issue ho gaya ji. Hum aapko baad mein call karenge. Dhanyavaad.');
    return res.type('text/xml').send(twiml.toString());
  }

  addTranscript(call, 'Customer', customerText || '[No speech detected]');

  const lower = String(customerText || '').toLowerCase();
  const wantsEnd = ['stop', 'band', 'nahi chahiye', 'not interested', 'mat call', 'no'].some(x => lower.includes(x));
  if (wantsEnd) {
    const goodbye = 'Bilkul ji, no problem. Main aapko disturb nahi karunga. Thank you aapne time diya. Dhanyavaad.';
    addTranscript(call, 'AI', goodbye);
    call.status = 'completed_by_ai';
    call.summary = { interestStatus: 'NOT_INTERESTED', summary: 'Customer refused or asked to stop.', nextAction: 'Do not call unless consent is given again.' };
    if (lead.id) {
      lead.status = 'NOT_INTERESTED';
      lead.updatedAt = nowISO();
    }
    await db.write();
    const twiml = new VoiceResponse();
    twiml.say({ language: 'hi-IN', voice: 'Polly.Aditi' }, goodbye);
    twiml.hangup();
    return res.type('text/xml').send(twiml.toString());
  }

  try {
    const aiReply = await askDeepSeek({
      transcript: transcriptToText(call),
      customerText,
      lead
    });
    addTranscript(call, 'AI', aiReply);
    call.updatedAt = nowISO();
    await db.write();
    gatherWithSay(res, aiReply, leadId, callSid);
  } catch (err) {
    console.error(err);
    const fallback = 'Sorry ji, system mein thoda issue aa gaya. Hamara advisor aapko baad mein call karega. Dhanyavaad.';
    addTranscript(call, 'AI', fallback);
    call.status = 'ai_error';
    await db.write();
    const twiml = new VoiceResponse();
    twiml.say({ language: 'hi-IN', voice: 'Polly.Aditi' }, fallback);
    twiml.hangup();
    res.type('text/xml').send(twiml.toString());
  }
});

app.post('/api/calls/:callSid/summarize', adminAuth, async (req, res) => {
  const call = getCall(req.params.callSid);
  if (!call) return res.status(404).json({ error: 'Call not found' });

  const summary = await summarizeCall(transcriptToText(call));
  call.summary = summary;
  call.updatedAt = nowISO();

  const lead = getLead(call.leadId);
  if (lead && summary.interestStatus) {
    lead.status = summary.interestStatus;
    lead.policyGoal = summary.policyGoal || lead.policyGoal;
    lead.budget = summary.budget || lead.budget;
    lead.callbackTime = summary.callbackTime || lead.callbackTime;
    lead.updatedAt = nowISO();
  }

  await db.write();
  res.json({ summary, call, lead });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

const port = process.env.PORT || 3000;
await initDb();
app.listen(port, () => {
  console.log(`LIC AI Agent running on http://localhost:${port}`);
});
