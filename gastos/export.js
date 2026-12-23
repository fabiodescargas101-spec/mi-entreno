/* Exportación a PDF y Excel. Las librerías (vendor/) se cargan solo al exportar. */
const Exporter = (() => {
  const loaded = {};
  const load = (src) => loaded[src] || (loaded[src] = new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok;
    s.onerror = () => { delete loaded[src]; s.remove(); fail(new Error('No se pudo cargar ' + src)); };
    document.head.append(s);
  }));
  const num = (n) => n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pctText = (m) => (m.limit ? Math.round(m.pct) + ' %' : '-');
  // Las fuentes estándar de PDF solo tienen caracteres latinos
  const latin = (s) => s.replace(/[–—−]/g, '-').replace(/[^\x20-\x7e\u00a1-\u00ff]/gu, '').trim();

  async function pdf(r) {
    await load('vendor/jspdf.umd.min.js');
    await load('vendor/jspdf.plugin.autotable.min.js');
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'letter' });
    const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 14;
    doc.setProperties({ title: 'Informe de gastos' });
    doc.setFont('helvetica', 'bold').setFontSize(20).text('Informe de gastos', M, 20);
    doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(90)
      .text(latin(`${Core.longDate(r.from)} - ${Core.longDate(r.to)}   |   Importes en ${r.currency}   |   ${r.count} gastos`), M, 27);
    doc.setTextColor(20).setFont('helvetica', 'bold').setFontSize(16).text(`Total gastado: ${num(r.total)}`, M, 37);
    let y = 45;
    const right = (...c) => Object.fromEntries(c.map((i) => [i, { halign: 'right' }]));
    const table = (title, head, body, columnStyles) => {
      if (y > H - 45) { doc.addPage(); y = 18; }
      doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(20).text(title, M, y);
      doc.autoTable({ startY: y + 3, margin: { left: M, right: M, bottom: 16 }, head: [head], body, columnStyles, theme: 'plain',
        styles: { fontSize: 9, cellPadding: 1.8, lineColor: 220, lineWidth: { bottom: 0.1 } },
        headStyles: { fillColor: [11, 93, 99], textColor: 255 }, rowPageBreak: 'avoid',
        didParseCell: (d) => {
          if (d.section === 'head' && (columnStyles[d.column.index] || {}).halign) d.cell.styles.halign = 'right';
          if (d.section === 'body' && ['Excedido', 'Límite alcanzado'].includes(d.cell.raw)) Object.assign(d.cell.styles, { textColor: [180, 30, 30], fontStyle: 'bold' });
          if (d.section === 'body' && d.cell.raw === 'Por acabarse') Object.assign(d.cell.styles, { textColor: [150, 90, 0], fontStyle: 'bold' });
        } });
      y = doc.lastAutoTable.finalY + 11;
    };
    const cols = (m) => [num(m.spent), m.limit ? num(m.limit) : '-', m.limit ? num(m.left) : '-', pctText(m), Core.LEVEL[m.level]];
    const H5 = ['Gastado', 'Límite', 'Disponible', 'Usado', 'Estado'];
    table('Por forma de pago', ['Forma de pago', ...H5], r.methods.map((m) => [m.name, ...cols(m)]), right(1, 2, 3, 4));
    if (r.rows.length > r.methods.length) table('Límites por periodo', ['Periodo', 'Forma de pago', ...H5], r.rows.map((m) => [latin(m.label), m.name, ...cols(m)]), right(2, 3, 4, 5));
    if (r.cats.length) table('Por categoría', ['Categoría', ...H5], r.cats.map((c) => [c.name, ...cols(c)]), right(1, 2, 3, 4));
    table('Detalle de gastos', ['Fecha', 'Forma de pago', 'Categoría', 'Nota', 'Importe'],
      r.list.map((e) => [Core.longDate(e.date), Core.nameOf(Core.METHODS, e.method), Core.nameOf(Core.CATS, e.cat), latin(e.note), num(e.amount)]), { 4: { halign: 'right' }, 3: { cellWidth: 55 } });
    if (r.moves.length) table(`Ahorro (fondo actual: ${num(r.fund)})`, ['Fecha', 'Movimiento', 'Nota', 'Importe'],
      r.moves.map((m) => [Core.longDate(m.date), m.out ? 'Retiro' : 'Aportación', latin(m.note), num(m.out ? -m.amount : m.amount)]), { 3: { halign: 'right' } });
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) doc.setPage(i).setFont('helvetica', 'normal').setFontSize(8).setTextColor(120).text(`Mis Gastos - página ${i} de ${n}`, W - M, H - 8, { align: 'right' });
    return doc.output('blob');
  }

  async function xlsx(r) {
    await load('vendor/exceljs.min.js');
    const wb = new window.ExcelJS.Workbook();
    wb.creator = 'Mis Gastos'; wb.created = new Date();
    const F = '#,##0.00', RED = '-#,##0.00', last = r.list.length + 1;
    const sheet = (name, cols, top = 1) => {
      const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: top }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToHeight: 0 } });
      cols.forEach(([, width, numFmt], i) => { const c = ws.getColumn(i + 1); c.width = width; if (numFmt) c.numFmt = numFmt; });
      const row = ws.getRow(top); row.values = cols.map((c) => c[0]);
      row.eachCell((c, i) => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B5D63' } }; c.alignment = { horizontal: cols[i - 1][2] ? 'right' : 'left', indent: cols[i - 1][0] === 'Estado' ? 1 : 0 }; });
      return ws;
    };
    const five = [['Gastado', 14, F], ['Límite', 14, F], ['Disponible', 14, `${F};${RED}`], ['Usado', 10, '0%'], ['Estado', 18]];
    // Disponible y Usado son fórmulas: se recalculan si cambias un gasto o un límite
    const put = (ws, lead, m, spentFormula) => {
      const n = ws.rowCount + 1, L = (i) => String.fromCharCode(64 + lead.length + i);
      ws.getRow(n).values = [...lead, spentFormula ? { formula: spentFormula(n), result: m.spent } : m.spent,
        m.limit || null, m.limit ? { formula: `${L(2)}${n}-${L(1)}${n}`, result: m.left } : null,
        m.limit ? { formula: `${L(1)}${n}/${L(2)}${n}`, result: m.spent / m.limit } : null, Core.LEVEL[m.level]];
      ws.getCell(n, lead.length + 5).alignment = { indent: 1 };
      const color = { over: 'FFB41E1E', full: 'FFB41E1E', warn: 'FF965A00' }[m.level];
      if (color) ws.getCell(n, lead.length + 5).font = { bold: true, color: { argb: color } };
    };
    const byCol = (col) => (n) => `SUMIFS(Gastos!$E$2:$E$${Math.max(2, last)},Gastos!$${col}$2:$${col}$${Math.max(2, last)},A${n})`;

    const res = sheet('Resumen', [['Forma de pago', 26], ...five], 5);
    res.getCell('A1').value = 'Informe de gastos'; res.getCell('A1').font = { bold: true, size: 16 };
    res.getCell('A2').value = `${Core.longDate(r.from)} – ${Core.longDate(r.to)} · Importes en ${r.currency}`;
    res.getCell('A3').value = 'Total gastado'; res.getCell('A3').font = { bold: true };
    res.getCell('B3').value = { formula: `SUM(Gastos!$E$2:$E$${Math.max(2, last)})`, result: r.total }; res.getCell('B3').font = { bold: true };
    r.methods.forEach((m) => put(res, [m.name], m, byCol('B')));

    const per = sheet('Periodos', [['Periodo', 34], ['Forma de pago', 16], ...five]);
    r.rows.forEach((m) => put(per, [m.label, m.name], m));
    per.autoFilter = { from: 'A1', to: { row: 1, column: 7 } };
    const cat = sheet('Categorías', [['Categoría', 32], ...five]);
    r.cats.forEach((c) => put(cat, [c.name], c, byCol('C')));

    const det = sheet('Gastos', [['Fecha', 13], ['Forma de pago', 16], ['Categoría', 32], ['Nota', 40], ['Importe', 14, F]]);
    det.getColumn(1).numFmt = 'dd/mm/yyyy'; det.getColumn(1).alignment = { horizontal: 'left' };
    r.list.forEach((e) => { const [y, m, d] = e.date.split('-').map(Number);
      det.addRow([new Date(Date.UTC(y, m - 1, d)), Core.nameOf(Core.METHODS, e.method), Core.nameOf(Core.CATS, e.cat), e.note, e.amount]); });
    det.autoFilter = { from: 'A1', to: { row: 1, column: 5 } };
    if (r.moves.length) {
      const aho = sheet('Ahorro', [['Fecha', 13], ['Movimiento', 16], ['Nota', 40], ['Importe', 14, `${F};${RED}`]]);
      aho.getColumn(1).numFmt = 'dd/mm/yyyy'; aho.getColumn(1).alignment = { horizontal: 'left' };
      r.moves.forEach((m) => { const [y, mo, d] = m.date.split('-').map(Number);
        aho.addRow([new Date(Date.UTC(y, mo - 1, d)), m.out ? 'Retiro' : 'Aportación', m.note, m.out ? -m.amount : m.amount]); });
    }
    return new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  async function save(blob, name) {
    if (window.AndroidApp) { // app de Android: guarda en Descargas
      const b64 = await new Promise((ok, fail) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1] || ''); f.onerror = fail; f.readAsDataURL(blob); });
      if (!window.AndroidApp.saveFile(name, blob.type.split(';')[0], b64)) throw new Error('No se pudo guardar');
      return;
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  return { pdf, xlsx, save };
})();
