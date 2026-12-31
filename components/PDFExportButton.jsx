'use client';
import { useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';

/**
 * Client-side PDF report generator using jsPDF.
 * Produces a clean, professional analysis report on click.
 */
export default function PDFExportButton({ result, fileName }) {
  const [generating, setGenerating] = useState(false);

  const exportPDF = async () => {
    setGenerating(true);
    try {
      // Dynamic import to avoid loading jspdf on page load.
      const { default: jsPDF } = await import('jspdf');
      const doc = new jsPDF();

      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 20;
      const contentWidth = pageWidth - margin * 2;
      let y = 20;

      // ── Helper: check page overflow ──
      const checkPage = (needed = 15) => {
        if (y + needed > doc.internal.pageSize.getHeight() - 20) {
          doc.addPage();
          y = 20;
        }
      };

      // ── Header ──
      doc.setFillColor(37, 99, 235); // blue-600
      doc.rect(0, 0, pageWidth, 40, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(22);
      doc.setFont('helvetica', 'bold');
      doc.text('CVInsight Analysis Report', margin, 27);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text(`Generated: ${new Date().toLocaleDateString()}`, pageWidth - margin - 60, 27);

      y = 55;
      doc.setTextColor(30, 30, 30);

      // ── Score ──
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text(`Overall Score: ${result.score}/100`, margin, y);
      y += 8;
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text(`File: ${fileName || 'resume.pdf'}`, margin, y);
      y += 12;

      // ── Summary ──
      if (result.summary) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.text('Summary', margin, y);
        y += 7;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        const lines = doc.splitTextToSize(result.summary, contentWidth);
        doc.text(lines, margin, y);
        y += lines.length * 5 + 8;
      }

      // ── Sub-scores ──
      if (result.subScores && Object.keys(result.subScores).length > 0) {
        checkPage(40);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.text('Score Breakdown', margin, y);
        y += 8;
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');

        for (const [key, val] of Object.entries(result.subScores)) {
          const label = key.replace(/([A-Z])/g, ' $1').trim();
          doc.text(`${label}: ${val}/100`, margin + 4, y);
          // Mini progress bar
          doc.setFillColor(229, 231, 235);
          doc.rect(margin + 55, y - 3, 80, 4, 'F');
          const color = val >= 80 ? [34, 197, 94] : val >= 50 ? [234, 179, 8] : [239, 68, 68];
          doc.setFillColor(...color);
          doc.rect(margin + 55, y - 3, Math.max(0, Math.min(80, val * 0.8)), 4, 'F');
          y += 8;
        }

        if (typeof result.keywordRecall === 'number') {
          y += 2;
          doc.setFontSize(8);
          doc.setTextColor(107, 114, 128);
          doc.text(
            `Hybrid score: 70% LLM (${result.llmScore}) + 30% keyword recall (${Math.round(result.keywordRecall * 100)}%)`,
            margin,
            y
          );
          doc.setTextColor(30, 30, 30);
          y += 10;
        } else {
          y += 6;
        }
      }

      // ── Strengths ──
      const printList = (title, items, bulletColor) => {
        if (!items || items.length === 0) return;
        checkPage(30);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.text(title, margin, y);
        y += 7;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        for (const item of items) {
          checkPage(12);
          doc.setTextColor(...bulletColor);
          doc.text('•', margin + 2, y);
          doc.setTextColor(30, 30, 30);
          const lines = doc.splitTextToSize(item, contentWidth - 10);
          doc.text(lines, margin + 8, y);
          y += lines.length * 5 + 3;
        }
        y += 5;
      };

      printList('Strengths', result.strengths, [34, 197, 94]);
      printList('Weaknesses', result.weaknesses, [239, 68, 68]);
      printList('Improvements', result.improvements, [59, 130, 246]);

      // ── Skills ──
      if (result.matchedSkills?.length > 0 || result.missingSkills?.length > 0) {
        checkPage(30);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.text('Skill Match', margin, y);
        y += 8;
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');

        if (result.matchedSkills?.length > 0) {
          doc.setTextColor(21, 128, 61);
          doc.text(`Matched (${result.matchedSkills.length}): ${result.matchedSkills.join(', ')}`, margin + 2, y);
          y += 7;
        }
        if (result.missingSkills?.length > 0) {
          doc.setTextColor(220, 38, 38);
          doc.text(`Missing (${result.missingSkills.length}): ${result.missingSkills.join(', ')}`, margin + 2, y);
          y += 7;
        }
        doc.setTextColor(30, 30, 30);
      }

      // ── Footer ──
      const totalPages = doc.internal.getNumberOfPages();
      for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(156, 163, 175);
        doc.text(
          `CVInsight Report — Page ${i} of ${totalPages}`,
          pageWidth / 2,
          doc.internal.pageSize.getHeight() - 10,
          { align: 'center' }
        );
      }

      doc.save(`CVInsight-Report-${(fileName || 'resume').replace(/\.pdf$/i, '')}.pdf`);
    } catch (err) {
      console.error('PDF export failed:', err);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <button
      onClick={exportPDF}
      disabled={generating}
      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 disabled:opacity-50 transition"
    >
      {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
      Export PDF Report
    </button>
  );
}
