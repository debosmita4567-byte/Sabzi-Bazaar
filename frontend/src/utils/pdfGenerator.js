import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

/**
 * jsPDF built-in Helvetica font only supports Latin-1 / ASCII characters.
 * Items stored as "Potato – আলু" cause broken "à¦..." glyphs if passed raw.
 * This helper extracts clean readable English/ASCII text for crisp invoices.
 */
function sanitizePdfText(value, fallback = '') {
  if (value === null || value === undefined) return fallback;
  let s = String(value)
    .replace(/[–—]/g, '-')
    .replace(/₹/g, 'Rs. ');

  // Remove trailing bilingual separator + Indic script (Bengali/Hindi Unicode blocks)
  s = s.replace(/\s*[-/|]\s*[\u0900-\u0DFF][\s\u0900-\u0DFF/(),-]*/g, '');
  // Strip any remaining Indic or non-printable Unicode chars that Helvetica cannot render
  s = s.replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
  // Clean leftover trailing punctuation after stripping Indic text
  s = s.replace(/[-/|,\s]+$/g, '').trim();

  return s || fallback;
}

/**
 * Generate & download (or open for print) a professional Customer Sales Invoice PDF or Supplier Purchase Bill PDF
 * using jsPDF + jspdf-autotable.
 */
export function generateBillPDF(bill, mode = 'download') {
  if (!bill) return;

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const isPurchase = bill.billType === 'supplier_purchase';
  const shop = bill.shopDetails || {
    name: 'Maa Durga Sabzi & Fruit Bazar',
    address: 'Stall #12, Sabzi Mandi Market Road',
    phone: '+91 98765 43210'
  };
  const party = bill.partyDetails || {};

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 595, 92, 'F');

  doc.setTextColor(52, 211, 153);
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text(sanitizePdfText(shop.name, 'SabziBazar AI'), 40, 38);

  doc.setTextColor(226, 232, 240);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(sanitizePdfText(shop.address, ''), 40, 55);
  doc.text(`Phone: ${sanitizePdfText(shop.phone, '')}`, 40, 70);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(isPurchase ? 'SUPPLIER PURCHASE BILL' : 'TAX / CASH INVOICE', 555, 38, { align: 'right' });
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Invoice No: ${sanitizePdfText(bill.invoiceNumber, 'N/A')}`, 555, 55, { align: 'right' });
  if (bill.orderNumber) {
    doc.text(`Order No: ${sanitizePdfText(bill.orderNumber)}`, 555, 70, { align: 'right' });
  }

  // Party & Metadata Section
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(isPurchase ? 'Supplier Details:' : 'Customer Details:', 40, 118);
  doc.setFont('helvetica', 'normal');
  doc.text(`Name: ${sanitizePdfText(party.name, 'Walk-in Customer')}`, 40, 134);
  if (party.phone) doc.text(`Phone: ${sanitizePdfText(party.phone)}`, 40, 149);
  if (party.address) doc.text(`Address: ${sanitizePdfText(party.address)}`, 40, 164, { maxWidth: 280 });

  doc.setFont('helvetica', 'bold');
  doc.text('Invoice Summary:', 360, 118);
  doc.setFont('helvetica', 'normal');
  const dt = bill.createdAt ? new Date(bill.createdAt).toLocaleString('en-IN') : new Date().toLocaleString('en-IN');
  doc.text(`Date: ${sanitizePdfText(dt)}`, 360, 134);
  doc.text(`Payment Method: ${sanitizePdfText(bill.paymentMethod, 'Cash on Delivery')}`, 360, 149);
  doc.text(`Payment Status: ${sanitizePdfText(bill.paymentStatus, 'Pending')}`, 360, 164);

  // Items Table
  const rows = (bill.items || []).map((item, idx) => [
    idx + 1,
    sanitizePdfText(item.name, 'Produce Item'),
    `${item.qty} ${sanitizePdfText(item.unit, 'kg')}`,
    `Rs. ${(Number(item.unitPrice) || 0).toFixed(2)}`,
    `Rs. ${(Number(item.total) || 0).toFixed(2)}`
  ]);

  autoTable(doc, {
    startY: 190,
    head: [['#', 'Product Name', 'Quantity', 'Price / Unit', 'Total']],
    body: rows,
    theme: 'grid',
    headStyles: { fillColor: [5, 150, 105], textColor: 255, fontStyle: 'bold' },
    styles: { fontSize: 9.5, cellPadding: 6 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 32 },
      2: { halign: 'center', cellWidth: 80 },
      3: { halign: 'right', cellWidth: 85 },
      4: { halign: 'right', cellWidth: 85, fontStyle: 'bold' }
    }
  });

  const finalY = (doc.lastAutoTable?.finalY || 260) + 20;

  // Totals Box
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(330, finalY, 225, 105, 6, 6, 'FD');

  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text('Subtotal:', 345, finalY + 22);
  doc.text(`Rs. ${(Number(bill.subtotal) || 0).toFixed(2)}`, 540, finalY + 22, { align: 'right' });

  doc.text('Discount:', 345, finalY + 40);
  doc.text(`- Rs. ${(Number(bill.discount) || 0).toFixed(2)}`, 540, finalY + 40, { align: 'right' });

  doc.text('Delivery Charges:', 345, finalY + 58);
  doc.text(`Rs. ${(Number(bill.deliveryCharges) || 0).toFixed(2)}`, 540, finalY + 58, { align: 'right' });

  doc.setDrawColor(148, 163, 184);
  doc.line(345, finalY + 68, 540, finalY + 68);

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(5, 150, 105);
  doc.text('Final Amount:', 345, finalY + 88);
  doc.text(`Rs. ${(Number(bill.finalAmount) || 0).toFixed(2)}`, 540, finalY + 88, { align: 'right' });

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('Thank you for choosing fresh Indian vegetables & fruits!', 40, finalY + 135);
  doc.text('Generated automatically by SabziBazar AI', 40, finalY + 150);

  if (mode === 'print') {
    doc.autoPrint();
    const blobUrl = doc.output('bloburl');
    window.open(blobUrl, '_blank');
  } else {
    doc.save(`${sanitizePdfText(bill.invoiceNumber, 'Invoice')}.pdf`);
  }
}
