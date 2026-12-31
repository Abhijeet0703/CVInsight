/**
 * Seeds the database with companies from the parsed CSV files.
 * Run: node scripts/seed-companies.js
 */
const mongoose = require('mongoose');
const fs = require('fs');
const Papa = require('papaparse');

// Load env
const envPath = require('path').join(__dirname, '..', '.env.local');
const envContent = fs.readFileSync(envPath, 'utf-8');
for (const line of envContent.split('\n')) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  const eqIdx = trimmed.indexOf('=');
  if (eqIdx === -1) continue;
  const key = trimmed.slice(0, eqIdx).trim();
  const val = trimmed.slice(eqIdx + 1).trim();
  if (!process.env[key]) process.env[key] = val;
}

const CompanySchema = new mongoose.Schema({
  name: String,
  roles: [String],
  eligibleBranches: [String],
  cgpaCutoff: Number,
  stipend: String,
  selectionRounds: [String],
  studentExperience: String,
  experienceEmbedding: { type: [Number], default: undefined, select: false },
  year: Number,
  createdAt: { type: Date, default: Date.now },
});
const Company = mongoose.model('Company', CompanySchema);

async function ingestCsv(filePath, year) {
  const text = fs.readFileSync(filePath, 'utf-8');
  const { data: rows } = Papa.parse(text, { header: true, skipEmptyLines: true });

  let saved = 0, skipped = 0;
  for (const row of rows) {
    const name = (row['Name'] || '').trim();
    if (!name || name.length < 2) continue;

    let branches = [];
    if (row['Branches']) {
      const raw = row['Branches'].replace(/B\.E\.?/gi, '').replace(/[()]/g, '').trim();
      branches = raw.split(/[\/,]/).map(b => b.trim()).filter(b => b);
    }

    let cgpa = 0;
    const cgpaRaw = (row['CGPA'] || '').toLowerCase();
    if (!cgpaRaw.includes('na') && !cgpaRaw.includes('no')) {
      cgpa = parseFloat(cgpaRaw) || 0;
    }

    const exists = await Company.findOne({ name, year });
    if (exists) { skipped++; continue; }

    await Company.create({
      name,
      roles: row['Roles'] ? [row['Roles'].trim()] : [],
      eligibleBranches: branches,
      cgpaCutoff: cgpa,
      stipend: row['Stipend'] || 'Not Mentioned',
      selectionRounds: row['Rounds'] ? [row['Rounds']] : [],
      studentExperience: (row['Experience'] || '').substring(0, 5000),
      year,
    });
    saved++;
  }
  return { total: rows.length, saved, skipped };
}

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');

  const r1 = await ingestCsv('./data/si-chronicles-2024.csv', 2024);
  console.log(`SI Chronicles 2024: ${r1.saved} saved, ${r1.skipped} skipped (${r1.total} total)`);

  const r2 = await ingestCsv('./data/sem2-placements-2025.csv', 2025);
  console.log(`Sem 2 Placements 2025: ${r2.saved} saved, ${r2.skipped} skipped (${r2.total} total)`);

  const total = await Company.countDocuments();
  console.log(`\nTotal companies in DB: ${total}`);

  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });
