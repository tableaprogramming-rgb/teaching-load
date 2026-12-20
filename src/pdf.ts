import { jsPDF } from 'jspdf';
import autoTable, { type CellDef, type RowInput } from 'jspdf-autotable';
import { downloadBlob, slug } from './files';
import { assignmentMinutes, fmtHours, isPlaced, teacherMinutes } from './scheduler';
import { capitalize, formatDaysShort, formatTime } from './time';
import type { AppData, Assignment, Day, Issue } from './types';

export interface PdfOptions {
  timetables: boolean;
  rooms: boolean;
  warnings: boolean;
}

const MARGIN = 36;
const ACCENT: [number, number, number] = [30, 64, 175];
const LAB_FILL: [number, number, number] = [220, 237, 255];
const LEC_FILL: [number, number, number] = [232, 240, 254];
const BAD_FILL: [number, number, number] = [254, 226, 226];

/** jsPDF's built-in fonts only cover Latin-1, so swap a few typographic characters. */
const clean = (s: string) => s.replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...');
const range = (a: Assignment) => (a.start == null ? '' : `${formatTime(a.start)} - ${formatTime(a.end)}`);

function lastY(doc: jsPDF): number {
  return (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? MARGIN;
}

export function exportPdf(data: AppData, issues: Issue[], opts: PdfOptions) {
  const built = buildPdf(data, issues, opts);
  if (built) void downloadBlob(built.doc.output('blob'), built.filename);
}

export function buildPdf(data: AppData, issues: Issue[], opts: PdfOptions): { doc: jsPDF; filename: string } | null {
  const { settings, schedule } = data;
  if (!schedule) return null;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const teacherById = new Map(data.teachers.map((t) => [t.id, t]));
  const roomById = new Map(data.rooms.map((r) => [r.id, r]));
  const subjectByCode = new Map(data.subjects.map((s) => [s.code.toLowerCase(), s]));
  const placed = schedule.assignments.filter(isPlaced);
  const conflicts = issues.filter((i) => i.severity === 'conflict');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const conflictIds = new Set(conflicts.map((i) => i.assignmentId).filter(Boolean));
  const headerLine = [settings.institution, settings.department, settings.term].filter(Boolean).join('  |  ');

  const heading = (title: string, sub?: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(20);
    doc.text(clean(title), MARGIN, MARGIN + 30);
    if (sub) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(90);
      doc.text(clean(sub), MARGIN, MARGIN + 46);
    }
    return MARGIN + (sub ? 60 : 44);
  };

  const sectionTitle = (text: string, y: number) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...ACCENT);
    doc.text(clean(text), MARGIN, y);
    return y + 6;
  };

  const tableStyle = {
    margin: { left: MARGIN, right: MARGIN, top: MARGIN + 24, bottom: MARGIN },
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 4, textColor: 30, lineColor: 210, lineWidth: 0.5 },
    headStyles: { fillColor: ACCENT, textColor: 255, fontStyle: 'bold' as const },
    alternateRowStyles: { fillColor: [247, 248, 250] as [number, number, number] },
  };

  // ---------------------------------------------------------------- summary
  let y = heading(
    'Faculty Teaching Load Schedule',
    `${settings.term ? settings.term + '  -  ' : ''}Generated ${new Date().toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })}`,
  );
  doc.setFontSize(10);
  doc.setTextColor(40);
  const total = schedule.assignments.length;
  doc.text(
    clean(
      `${placed.length} of ${total} sections scheduled  |  ${fmtHours(placed.reduce((n, a) => n + assignmentMinutes(a), 0))} teaching hours per week  |  ${data.teachers.length} teachers  |  ${conflicts.length} unresolved conflict${conflicts.length === 1 ? '' : 's'}`,
    ),
    MARGIN,
    y + 4,
  );
  y += 22;

  y = sectionTitle('Teaching load summary', y);
  autoTable(doc, {
    ...tableStyle,
    startY: y,
    head: [['Teacher', 'Preferred time', 'Subjects handled', 'Classes', 'Hours/wk', 'Max', 'Status']],
    body: data.teachers.map((t) => {
      const mine = placed.filter((a) => a.teacherId === t.id);
      const mins = teacherMinutes(schedule, t.id);
      const codes = [...new Set(mine.map((a) => a.subjectCode))].join(', ');
      const status = mins > t.maxHours * 60 ? 'Overloaded' : mine.length === 0 ? 'No load' : 'OK';
      return [
        t.name,
        t.preferred.length ? t.preferred.map(capitalize).join(', ') : 'Any',
        codes || '-',
        String(mine.length),
        fmtHours(mins),
        String(t.maxHours),
        status,
      ];
    }),
    columnStyles: { 3: { halign: 'center' }, 4: { halign: 'center' }, 5: { halign: 'center' } },
    didParseCell: (h) => {
      if (h.section === 'body' && h.column.index === 6 && h.cell.raw !== 'OK') h.cell.styles.textColor = [185, 28, 28];
    },
  });
  y = lastY(doc) + 22;

  const issueTable = (title: string, list: Issue[], color: [number, number, number]) => {
    if (y > doc.internal.pageSize.getHeight() - 100) {
      doc.addPage();
      y = MARGIN + 40;
    }
    y = sectionTitle(title, y);
    autoTable(doc, {
      ...tableStyle,
      startY: y,
      head: [['#', 'Details']],
      headStyles: { ...tableStyle.headStyles, fillColor: color },
      body: list.map((i, k) => [String(k + 1), clean(i.message)]),
      columnStyles: { 0: { cellWidth: 24, halign: 'center' } },
    });
    y = lastY(doc) + 22;
  };

  if (conflicts.length) issueTable(`Unresolved conflicts (${conflicts.length})`, conflicts, [185, 28, 28]);
  else {
    y = sectionTitle('Conflicts', y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(21, 128, 61);
    doc.text('No unresolved conflicts.', MARGIN, y + 10);
    y += 32;
  }
  if (opts.warnings && warnings.length) issueTable(`Warnings (${warnings.length})`, warnings, [180, 83, 9]);

  // Signature block
  if (y > doc.internal.pageSize.getHeight() - 90) {
    doc.addPage();
    y = MARGIN + 40;
  }
  const sigY = y + 34;
  doc.setDrawColor(120);
  doc.setTextColor(40);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const sig = (x: number, label: string, name: string) => {
    doc.text(label, x, sigY - 30);
    doc.line(x, sigY, x + 200, sigY);
    if (name) doc.text(clean(name), x, sigY - 4);
    doc.setFontSize(8.5);
    doc.setTextColor(110);
    doc.text(label === 'Prepared by:' ? 'Department Chair' : 'Dean', x, sigY + 12);
    doc.setFontSize(9.5);
    doc.setTextColor(40);
  };
  sig(MARGIN, 'Prepared by:', settings.preparedBy);
  sig(MARGIN + 280, 'Approved by:', '');

  // ------------------------------------------------------------ per teacher
  const classRows = (list: Assignment[], who: 'teacher' | 'room') =>
    [...list]
      .sort((a, b) => dayOrder(a.days) - dayOrder(b.days) || (a.start ?? 0) - (b.start ?? 0))
      .map((a) => [
        `${a.subjectCode}-${a.section}`,
        clean(subjectByCode.get(a.subjectCode.toLowerCase())?.title ?? ''),
        formatDaysShort(a.days),
        range(a),
        who === 'teacher' ? (roomById.get(a.roomId ?? '')?.name ?? '-') : (teacherById.get(a.teacherId ?? '')?.name ?? '-'),
        fmtHours(assignmentMinutes(a)),
      ]);

  for (const t of data.teachers) {
    doc.addPage();
    const mine = placed.filter((a) => a.teacherId === t.id);
    const mins = teacherMinutes(schedule, t.id);
    let ty = heading(
      t.name,
      `Preferred: ${t.preferred.length ? t.preferred.map(capitalize).join(', ') : 'Any time'}   |   Load: ${fmtHours(mins)} of ${t.maxHours} hours per week   |   ${mine.length} class${mine.length === 1 ? '' : 'es'}`,
    );
    if (mine.length === 0) {
      doc.setFontSize(10);
      doc.setTextColor(120);
      doc.text('No classes assigned.', MARGIN, ty + 10);
      continue;
    }
    autoTable(doc, {
      ...tableStyle,
      startY: ty,
      head: [['Class', 'Descriptive title', 'Days', 'Time', 'Room', 'Hours/wk']],
      body: classRows(mine, 'teacher'),
      columnStyles: { 5: { halign: 'center' } },
      foot: [['', '', '', '', 'Total', fmtHours(mins)]],
      footStyles: { fillColor: [241, 245, 249], textColor: 30, fontStyle: 'bold', halign: 'center' },
    });
    ty = lastY(doc) + 16;
    if (opts.timetables) drawGrid(doc, mine, settings.days, ty, (a) => roomById.get(a.roomId ?? '')?.name ?? '');
  }

  // --------------------------------------------------------------- per room
  if (opts.rooms) {
    for (const r of data.rooms) {
      doc.addPage();
      const mine = placed.filter((a) => a.roomId === r.id);
      let ty = heading(`Room ${r.name}`, `${r.type}${r.capacity ? `  |  capacity ${r.capacity}` : ''}  |  ${mine.length} classes`);
      if (mine.length === 0) {
        doc.setFontSize(10);
        doc.setTextColor(120);
        doc.text('No classes in this room.', MARGIN, ty + 10);
        continue;
      }
      if (!opts.timetables) {
        autoTable(doc, {
          ...tableStyle,
          startY: ty,
          head: [['Class', 'Descriptive title', 'Days', 'Time', 'Teacher', 'Hours/wk']],
          body: classRows(mine, 'room'),
        });
        ty = lastY(doc) + 16;
      } else {
        drawGrid(doc, mine, settings.days, ty, (a) => teacherById.get(a.teacherId ?? '')?.name ?? '');
      }
    }
  }

  // ------------------------------------------------- page header & footer
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(110);
    if (headerLine) doc.text(clean(headerLine), MARGIN, MARGIN);
    doc.text(`Page ${p} of ${pages}`, pageW - MARGIN, doc.internal.pageSize.getHeight() - MARGIN / 2, { align: 'right' });
    doc.setDrawColor(...ACCENT);
    doc.setLineWidth(1);
    doc.line(MARGIN, MARGIN + 6, pageW - MARGIN, MARGIN + 6);
  }

  const filename = `teaching-load-${slug(settings.term || settings.department || 'schedule')}.pdf`;
  return { doc, filename };

  // ---------------------------------------------------------------- helpers
  function drawGrid(d: jsPDF, list: Assignment[], days: Day[], startY: number, secondLine: (a: Assignment) => string) {
    const step = 30;
    const from = Math.floor(Math.min(...list.map((a) => a.start!)) / 60) * 60;
    const to = Math.ceil(Math.max(...list.map((a) => a.end!)) / 60) * 60;
    const rows = (to - from) / step;
    // Pre-compute, for each day, the cell that starts at each slot.
    const body: RowInput[] = [];
    const coveredUntil = new Map<Day, number>();
    const starting = new Map<string, CellDef>();
    for (const day of days) {
      const items = list.filter((a) => a.days.includes(day)).sort((a, b) => a.start! - b.start!);
      let lastCell: CellDef | null = null;
      let lastEnd = -1;
      for (const a of items) {
        const label = `${a.subjectCode}-${a.section}\n${clean(secondLine(a))}`;
        if (lastCell && a.start! < lastEnd) {
          // Overlap (a conflict): show both in the same block.
          lastCell.content = `${lastCell.content}\n+ ${label}`;
          lastCell.styles = { ...lastCell.styles, fillColor: BAD_FILL };
          continue;
        }
        const slotIdx = Math.floor((a.start! - from) / step);
        const span = Math.max(1, Math.ceil((a.end! - a.start!) / step));
        const subject = subjectByCode.get(a.subjectCode.toLowerCase());
        const cell: CellDef = {
          content: label,
          rowSpan: span,
          styles: {
            fillColor: conflictIds.has(a.id) ? BAD_FILL : subject?.roomType.toLowerCase() === 'lab' ? LAB_FILL : LEC_FILL,
            fontStyle: 'bold',
            halign: 'center',
            valign: 'middle',
            fontSize: 7.5,
          },
        };
        starting.set(`${day}|${slotIdx}`, cell);
        lastCell = cell;
        lastEnd = a.end!;
      }
    }
    for (let i = 0; i < rows; i++) {
      const t = from + i * step;
      const row: CellDef[] = [
        { content: t % 60 === 0 ? formatTime(t) : '', styles: { textColor: 100, fontSize: 7, valign: 'top' } },
      ];
      for (const day of days) {
        if ((coveredUntil.get(day) ?? -1) > i) continue;
        const cell = starting.get(`${day}|${i}`);
        if (cell) {
          row.push(cell);
          coveredUntil.set(day, i + (cell.rowSpan ?? 1));
        } else row.push({ content: '' });
      }
      body.push(row);
    }
    autoTable(d, {
      ...tableStyle,
      startY,
      head: [['Time', ...days]],
      body,
      theme: 'grid',
      alternateRowStyles: {},
      styles: { ...tableStyle.styles, fontSize: 7, cellPadding: 1.5, minCellHeight: 12, lineColor: 225 },
      headStyles: { ...tableStyle.headStyles, halign: 'center' },
      columnStyles: Object.fromEntries([
        [0, { cellWidth: 48 }],
        ...days.map((_, i) => [i + 1, { cellWidth: (d.internal.pageSize.getWidth() - 2 * MARGIN - 48) / days.length }]),
      ]),
      rowPageBreak: 'avoid',
    });
  }
}

const DAY_IDX: Record<Day, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
function dayOrder(days: Day[]): number {
  return days.length ? DAY_IDX[days[0]] : 99;
}
