import { Low } from 'lowdb';
import { JSONFile } from 'lowdb/node';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const file = path.join(__dirname, '../data/db.json');
const adapter = new JSONFile(file);
export const db = new Low(adapter, { leads: [], calls: [], settings: {} });

export async function initDb() {
  await db.read();
  db.data ||= { leads: [], calls: [], settings: {} };
  db.data.leads ||= [];
  db.data.calls ||= [];
  db.data.settings ||= {
    agentName: 'LIC Mitra AI',
    language: 'Hinglish',
    humanAgentPhone: '',
    defaultCampaign: 'LIC Policy Guidance'
  };
  await db.write();
}
