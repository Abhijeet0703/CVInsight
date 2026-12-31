/**
 * Parses the placement chronicles text files into CSV for admin ingest.
 * Run: node scripts/parse-chronicles.js
 */
const fs = require('fs');

function parseChronicles(text, year, isSemester2) {
  const companies = [];

  // Split into pages
  const pages = text.split(/---+Page \(\d+\) Break---+/);

  let currentCompany = null;
  let currentStudents = [];
  let currentStudentText = '';
  let currentStudentName = '';

  for (const page of pages) {
    const lines = page.split('\n').map(l => l.trim()).filter(l => l.length > 0);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Detect company header block (starts with "Eligibility:")
      if (line.startsWith('Eligibility:')) {
        // Save previous company
        if (currentCompany) {
          if (currentStudentName && currentStudentText) {
            currentStudents.push({ name: currentStudentName, text: currentStudentText.trim() });
          }
          currentCompany.students = currentStudents;
          companies.push(currentCompany);
        }

        // Look backwards for company name (usually 1-3 lines before Eligibility)
        let companyName = '';
        for (let j = i - 1; j >= Math.max(0, i - 5); j--) {
          const prev = lines[j];
          // Skip page numbers and empty-ish lines
          if (/^\d+$/.test(prev)) continue;
          if (prev.length < 2) continue;
          companyName = prev;
          break;
        }

        const eligibility = line.replace('Eligibility:', '').trim();
        
        // Parse next few lines for metadata
        let cgpa = '0', roles = '', selects = '', rounds = '', stipend = '';
        for (let j = i + 1; j < Math.min(i + 8, lines.length); j++) {
          const ml = lines[j];
          if (ml.startsWith('CGPA Cut-off:') || ml.startsWith('CGPA Cut- off:') || ml.startsWith('CGPA:') && !ml.includes('Name')) {
            if (!ml.includes('Name:')) cgpa = ml.split(':').slice(1).join(':').trim();
          }
          if (ml.startsWith('Roles:') || ml.startsWith('Role:') && !ml.includes('Name')) {
            if (!ml.includes('Name:')) roles = ml.split(':').slice(1).join(':').trim();
          }
          if (ml.startsWith('Selects:')) selects = ml.split(':').slice(1).join(':').trim();
          if (ml.startsWith('Selection Rounds:')) rounds = ml.split(':').slice(1).join(':').trim();
          if (ml.startsWith('Stipend:')) stipend = ml.split(':').slice(1).join(':').trim();
          if (ml.startsWith('CTC:')) stipend = ml.split(':').slice(1).join(':').trim();
        }

        currentCompany = {
          name: companyName,
          eligibility,
          cgpa,
          roles,
          selects,
          rounds,
          stipend,
        };
        currentStudents = [];
        currentStudentText = '';
        currentStudentName = '';
        continue;
      }

      // Detect student entry
      if (line.startsWith('Name:') && currentCompany) {
        // Save previous student
        if (currentStudentName && currentStudentText) {
          currentStudents.push({ name: currentStudentName, text: currentStudentText.trim() });
        }
        currentStudentName = line.replace('Name:', '').trim();
        currentStudentText = '';
        continue;
      }

      // Accumulate student experience text
      if (currentStudentName && currentCompany) {
        currentStudentText += ' ' + line;
      }
    }
  }

  // Save last company
  if (currentCompany) {
    if (currentStudentName && currentStudentText) {
      currentStudents.push({ name: currentStudentName, text: currentStudentText.trim() });
    }
    currentCompany.students = currentStudents;
    companies.push(currentCompany);
  }

  return companies;
}

function escapeCsv(val) {
  const s = String(val || '').replace(/"/g, '""');
  return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s}"` : s;
}

// Parse both PDFs
const text1 = fs.readFileSync('/tmp/chronicles1.txt', 'utf-8');
const text2 = fs.readFileSync('/tmp/chronicles2.txt', 'utf-8');

const companies1 = parseChronicles(text1, 2024, false);
const companies2 = parseChronicles(text2, 2025, true);

console.log(`PDF 1 (SI Chronicles): ${companies1.length} companies`);
console.log(`PDF 2 (Sem 2 Placements): ${companies2.length} companies`);

// Build CSV for each
function buildCsv(companies) {
  const header = 'Name,Roles,Branches,CGPA,Stipend,Rounds,Experience';
  const rows = companies
    .filter(c => c.name && c.name.length > 1)
    .map(c => {
      // Combine all student experiences into one text block
      const experience = c.students
        .map(s => `${s.name}: ${s.text.substring(0, 800)}`)
        .join(' | ')
        .substring(0, 3000);

      return [
        escapeCsv(c.name),
        escapeCsv(c.roles),
        escapeCsv(c.eligibility),
        escapeCsv(c.cgpa),
        escapeCsv(c.stipend),
        escapeCsv(c.rounds),
        escapeCsv(experience),
      ].join(',');
    });

  return header + '\n' + rows.join('\n');
}

const csv1 = buildCsv(companies1);
const csv2 = buildCsv(companies2);

fs.writeFileSync('/Users/absingh2602/Desktop/cv insight/CVInsight/data/si-chronicles-2024.csv', csv1);
fs.writeFileSync('/Users/absingh2602/Desktop/cv insight/CVInsight/data/sem2-placements-2025.csv', csv2);

console.log(`\nWritten:`);
console.log(`  data/si-chronicles-2024.csv (${companies1.filter(c => c.name?.length > 1).length} rows)`);
console.log(`  data/sem2-placements-2025.csv (${companies2.filter(c => c.name?.length > 1).length} rows)`);

// Print first few for sanity check
console.log('\n--- Sample from PDF 1 ---');
companies1.slice(0, 3).forEach(c => {
  console.log(`  ${c.name} | ${c.roles} | ${c.eligibility} | CGPA: ${c.cgpa} | ${c.students.length} students`);
});
console.log('\n--- Sample from PDF 2 ---');
companies2.slice(0, 3).forEach(c => {
  console.log(`  ${c.name} | ${c.roles} | ${c.eligibility} | CGPA: ${c.cgpa} | ${c.students.length} students`);
});
