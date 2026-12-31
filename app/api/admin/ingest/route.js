import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import Papa from 'papaparse';
import connectDB from '@/config/database';
import Company from '@/models/Company';
import { verifyAdminToken } from '@/lib/adminAuth';

export async function POST(req) {
  try {
    // ── Auth check (was missing before) ──
    const store = await cookies();
    if (!verifyAdminToken(store.get('admin_token')?.value)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const data = await req.formData();
    const file = data.get('file');
    const year = data.get('year');

    if (!file || !year) {
      return NextResponse.json({ error: 'Missing file or year' }, { status: 400 });
    }

    // File size guard: 5 MB max.
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: 'CSV too large (5 MB max)' }, { status: 413 });
    }

    const text = await file.text();
    const { data: rows } = Papa.parse(text, {
      header: true,
      skipEmptyLines: true,
    });

    console.log(`Found ${rows.length} rows in CSV.`);

    await connectDB();
    let savedCount = 0;

    for (const row of rows) {
      let branches = [];
      if (row['Branches']) {
        const rawBranch = row['Branches']
          .replace('B.E', '')
          .replace('(', '')
          .replace(')', '')
          .trim();
        branches = rawBranch.split(/[\/,]/).map(b => b.trim()).filter(b => b);
      }

      let cgpa = 0;
      if (row['CGPA']) {
        const cleanCgpa = row['CGPA'].toString().toLowerCase();
        if (cleanCgpa.includes('no') || cleanCgpa.includes('nan')) {
          cgpa = 0;
        } else {
          cgpa = parseFloat(cleanCgpa) || 0;
        }
      }

      const companyData = {
        name: row['Name']?.trim(),
        roles: row['Roles'] ? [row['Roles'].trim()] : [],
        eligibleBranches: branches,
        cgpaCutoff: cgpa,
        stipend: row['Stipend'] || 'Not Mentioned',
        selectionRounds: row['Rounds'] ? [row['Rounds']] : [],
        studentExperience: row['Experience'] || '',
        year: parseInt(year),
      };

      if (!companyData.name) continue;

      const exists = await Company.findOne({
        name: companyData.name,
        year: parseInt(year),
      });

      if (!exists) {
        await Company.create(companyData);
        savedCount++;
      }
    }

    return NextResponse.json(
      {
        success: true,
        message: `CSV Processed. Found ${rows.length} rows. Saved ${savedCount} new companies.`,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('CSV Error:', error);
    return NextResponse.json({ error: 'Failed to process CSV: ' + error.message }, { status: 500 });
  }
}
