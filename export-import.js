(function (global) {
  "use strict";

  const textEncoder = new TextEncoder();

  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function escapeXml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function dateStamp() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function buildZipStore(entries) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = textEncoder.encode(entry.name);
      const dataBytes =
        typeof entry.content === "string"
          ? textEncoder.encode(entry.content)
          : entry.content;
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      const localHeader = new ArrayBuffer(30 + nameBytes.length);
      const lv = new DataView(localHeader);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8
      lv.setUint16(8, 0, true); // STORE
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0x5421, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      new Uint8Array(localHeader, 30).set(nameBytes);

      localParts.push(new Uint8Array(localHeader), dataBytes);

      const centralHeader = new ArrayBuffer(46 + nameBytes.length);
      const cv = new DataView(centralHeader);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x5421, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      new Uint8Array(centralHeader, 46).set(nameBytes);

      centralParts.push(new Uint8Array(centralHeader));
      offset += 30 + nameBytes.length + size;
    }

    const centralSize = centralParts.reduce((acc, part) => acc + part.length, 0);
    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, new Uint8Array(eocd)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
  }

  function colName(index) {
    let n = index + 1;
    let out = "";
    while (n > 0) {
      const rem = (n - 1) % 26;
      out = String.fromCharCode(65 + rem) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  }

  function strCell(colIndex, rowNum, text, styleIndex = 0) {
    const ref = `${colName(colIndex)}${rowNum}`;
    const styleAttr = styleIndex ? ` s="${styleIndex}"` : "";
    return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(text)}</t></is></c>`;
  }

  function numCell(colIndex, rowNum, num, styleIndex = 0) {
    const ref = `${colName(colIndex)}${rowNum}`;
    const styleAttr = styleIndex ? ` s="${styleIndex}"` : "";
    return `<c r="${ref}"${styleAttr}><v>${Number(num).toFixed(2)}</v></c>`;
  }

  function formatFullDate(isoString) {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat("tr-TR", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  }

  function exportTransactionsXlsx(transactions, totals) {
    const rows = [];

    rows.push(
      `<row r="1">${strCell(0, 1, "Gelir & Gider Raporu", 1)}${strCell(1, 1, formatFullDate(new Date().toISOString()), 0)}</row>`
    );

    rows.push(
      `<row r="2">${strCell(0, 2, "Net Bakiye", 1)}${numCell(1, 2, totals.net, 2)}${strCell(2, 2, "Toplam Gelir", 1)}${numCell(3, 2, totals.income, 2)}${strCell(4, 2, "Toplam Gider", 1)}${numCell(5, 2, totals.expense, 2)}</row>`
    );

    rows.push(
      `<row r="4">${strCell(0, 4, "Tarih", 1)}${strCell(1, 4, "Tür", 1)}${strCell(2, 4, "Açıklama", 1)}${strCell(3, 4, "Not", 1)}${strCell(4, 4, "Tutar (₺)", 1)}</row>`
    );

    transactions.forEach((tx, idx) => {
      const r = idx + 5;
      const signedAmount = tx.type === "income" ? tx.amount : -tx.amount;
      const typeLabel = tx.type === "income" ? "Gelir" : "Gider";
      rows.push(
        `<row r="${r}">${strCell(0, r, formatFullDate(tx.createdAt))}${strCell(1, r, typeLabel)}${strCell(2, r, tx.title)}${strCell(3, r, tx.note || "")}${numCell(4, r, signedAmount, 2)}</row>`
      );
    });

    const sheetXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<cols>` +
      `<col min="1" max="1" width="18" customWidth="1"/>` +
      `<col min="2" max="2" width="12" customWidth="1"/>` +
      `<col min="3" max="3" width="28" customWidth="1"/>` +
      `<col min="4" max="4" width="32" customWidth="1"/>` +
      `<col min="5" max="5" width="16" customWidth="1"/>` +
      `<col min="6" max="6" width="16" customWidth="1"/>` +
      `</cols>` +
      `<sheetData>${rows.join("")}</sheetData>` +
      `</worksheet>`;

    const stylesXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00 &quot;₺&quot;"/></numFmts>` +
      `<fonts count="2">` +
      `<font><sz val="11"/><name val="Calibri"/></font>` +
      `<font><b/><sz val="11"/><name val="Calibri"/></font>` +
      `</fonts>` +
      `<fills count="2">` +
      `<fill><patternFill patternType="none"/></fill>` +
      `<fill><patternFill patternType="gray125"/></fill>` +
      `</fills>` +
      `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
      `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
      `<cellXfs count="3">` +
      `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
      `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
      `<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` +
      `</cellXfs>` +
      `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
      `</styleSheet>`;

    const contentTypesXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
      `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
      `</Types>`;

    const rootRelsXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
      `</Relationships>`;

    const workbookXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheets><sheet name="Gelir Gider" sheetId="1" r:id="rId1"/></sheets>` +
      `</workbook>`;

    const workbookRelsXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
      `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `</Relationships>`;

    const blob = buildZipStore([
      { name: "[Content_Types].xml", content: contentTypesXml },
      { name: "_rels/.rels", content: rootRelsXml },
      { name: "xl/workbook.xml", content: workbookXml },
      { name: "xl/_rels/workbook.xml.rels", content: workbookRelsXml },
      { name: "xl/styles.xml", content: stylesXml },
      { name: "xl/worksheets/sheet1.xml", content: sheetXml },
    ]);

    downloadBlob(blob, `gelir-gider-${dateStamp()}.xlsx`);
  }

  function wrapLines(ctx, text, maxWidth) {
    if (!text) return [];
    const words = text.split(/\s+/);
    const lines = [];
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function dataUrlToBytes(dataUrl) {
    const base64 = dataUrl.split(",")[1];
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function buildPdfFromJpegs(pages) {
    const chunks = [];
    const offsets = [0];
    let bytePos = 0;

    function pushBytes(bytes) {
      chunks.push(bytes);
      bytePos += bytes.length;
    }

    function pushText(str) {
      pushBytes(textEncoder.encode(str));
    }

    pushText("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

    const pageCount = pages.length;
    const pageIds = [];
    // Object layout: 1 = Catalog, 2 = Pages, then 3 objects per page (Page, Content, Image)
    for (let i = 0; i < pageCount; i++) {
      pageIds.push(3 + i * 3);
    }

    function beginObj(id) {
      offsets[id] = bytePos;
      pushText(`${id} 0 obj\n`);
    }

    beginObj(1);
    pushText("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

    beginObj(2);
    const kids = pageIds.map((id) => `${id} 0 R`).join(" ");
    pushText(`<< /Type /Pages /Kids [ ${kids} ] /Count ${pageCount} >>\nendobj\n`);

    const a4W = 595.28;
    const a4H = 841.89;

    pages.forEach((page, i) => {
      const pageObjId = 3 + i * 3;
      const contentObjId = pageObjId + 1;
      const imgObjId = pageObjId + 2;

      beginObj(pageObjId);
      pushText(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${a4W} ${a4H}] /Resources << /XObject << /Im0 ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
      );

      const streamCmd = `q\n${a4W} 0 0 ${a4H} 0 0 cm\n/Im0 Do\nQ\n`;
      beginObj(contentObjId);
      pushText(`<< /Length ${streamCmd.length} >>\nstream\n${streamCmd}endstream\nendobj\n`);

      beginObj(imgObjId);
      pushText(
        `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`
      );
      pushBytes(page.bytes);
      pushText("\nendstream\nendobj\n");
    });

    const xrefOffset = bytePos;
    const totalObjs = 2 + pageCount * 3;
    pushText(`xref\n0 ${totalObjs + 1}\n`);
    pushText("0000000000 65535 f \n");
    for (let id = 1; id <= totalObjs; id++) {
      pushText(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
    }
    pushText(
      `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
    );

    return new Blob(chunks, { type: "application/pdf" });
  }

  function exportTransactionsPdf(transactions, totals, currencyFormatter) {
    const W = 1240;
    const H = 1754;
    const margin = 88;
    const contentW = W - margin * 2;
    const bottomLimit = H - 96;

    const fontStack =
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';

    const pages = [];

    function createPage(pageNumber) {
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = "#71717A";
      ctx.font = `500 20px ${fontStack}`;
      ctx.textAlign = "right";
      ctx.fillText(`Sayfa ${pageNumber}`, W - margin, H - 46);
      ctx.textAlign = "left";

      return { canvas, ctx };
    }

    function drawTableHeader(ctx, y) {
      ctx.fillStyle = "#F4F4F5";
      ctx.fillRect(margin, y, contentW, 46);
      ctx.fillStyle = "#52525B";
      ctx.font = `600 21px ${fontStack}`;
      ctx.fillText("Tarih", margin + 16, y + 30);
      ctx.fillText("Tür", margin + 230, y + 30);
      ctx.fillText("Açıklama & Not", margin + 350, y + 30);
      ctx.textAlign = "right";
      ctx.fillText("Tutar", W - margin - 16, y + 30);
      ctx.textAlign = "left";
      return y + 58;
    }

    let pageNum = 1;
    let { canvas, ctx } = createPage(pageNum);
    let y = 96;

    // Header
    ctx.fillStyle = "#18181B";
    ctx.font = `700 42px ${fontStack}`;
    ctx.fillText("Gelir & Gider Raporu", margin, y);

    ctx.fillStyle = "#71717A";
    ctx.font = `400 22px ${fontStack}`;
    ctx.fillText(
      `Oluşturulma: ${formatFullDate(new Date().toISOString())}  ·  Toplam ${transactions.length} kayıt`,
      margin,
      y + 38
    );
    y += 72;

    // Summary boxes
    const boxGap = 20;
    const boxW = (contentW - boxGap * 2) / 3;
    const boxH = 108;
    const summaryBoxes = [
      {
        label: "Net Bakiye",
        value: currencyFormatter.format(totals.net),
        color: totals.net > 0 ? "#15803D" : totals.net < 0 ? "#B91C1C" : "#18181B",
      },
      {
        label: "Toplam Gelir",
        value: currencyFormatter.format(totals.income),
        color: "#15803D",
      },
      {
        label: "Toplam Gider",
        value: currencyFormatter.format(totals.expense),
        color: "#B91C1C",
      },
    ];

    summaryBoxes.forEach((box, idx) => {
      const bx = margin + idx * (boxW + boxGap);
      ctx.fillStyle = "#F7F7F5";
      ctx.strokeStyle = "#E4E4E7";
      ctx.lineWidth = 2;
      ctx.fillRect(bx, y, boxW, boxH);
      ctx.strokeRect(bx, y, boxW, boxH);

      ctx.fillStyle = "#71717A";
      ctx.font = `500 21px ${fontStack}`;
      ctx.fillText(box.label, bx + 20, y + 38);

      ctx.fillStyle = box.color;
      ctx.font = `700 30px ${fontStack}`;
      ctx.fillText(box.value, bx + 20, y + 82);
    });

    y += boxH + 36;
    y = drawTableHeader(ctx, y);

    if (transactions.length === 0) {
      ctx.fillStyle = "#71717A";
      ctx.font = `400 24px ${fontStack}`;
      ctx.fillText("Henüz kayıt bulunmuyor.", margin + 16, y + 36);
    } else {
      for (const tx of transactions) {
        ctx.font = `600 23px ${fontStack}`;
        const titleLines = wrapLines(ctx, tx.title, 480);
        ctx.font = `400 20px ${fontStack}`;
        const noteLines = tx.note ? wrapLines(ctx, tx.note, 480) : [];

        const rowH = Math.max(
          56,
          24 + titleLines.length * 28 + (noteLines.length ? noteLines.length * 24 + 6 : 0)
        );

        if (y + rowH > bottomLimit) {
          pages.push({
            width: W,
            height: H,
            bytes: dataUrlToBytes(canvas.toDataURL("image/jpeg", 0.92)),
          });
          pageNum += 1;
          ({ canvas, ctx } = createPage(pageNum));
          y = 92;
          y = drawTableHeader(ctx, y);
        }

        ctx.fillStyle = "#52525B";
        ctx.font = `400 20px ${fontStack}`;
        ctx.fillText(formatFullDate(tx.createdAt), margin + 16, y + 26);

        const isIncome = tx.type === "income";
        ctx.fillStyle = isIncome ? "#15803D" : "#B91C1C";
        ctx.font = `600 21px ${fontStack}`;
        ctx.fillText(isIncome ? "Gelir" : "Gider", margin + 230, y + 26);

        let textY = y + 26;
        ctx.fillStyle = "#18181B";
        ctx.font = `600 23px ${fontStack}`;
        for (const line of titleLines) {
          ctx.fillText(line, margin + 350, textY);
          textY += 28;
        }

        if (noteLines.length) {
          ctx.fillStyle = "#71717A";
          ctx.font = `400 20px ${fontStack}`;
          textY += 2;
          for (const line of noteLines) {
            ctx.fillText(line, margin + 350, textY);
            textY += 24;
          }
        }

        ctx.fillStyle = isIncome ? "#15803D" : "#B91C1C";
        ctx.font = `700 23px ${fontStack}`;
        ctx.textAlign = "right";
        const sign = isIncome ? "+" : "-";
        ctx.fillText(
          `${sign}${currencyFormatter.format(tx.amount)}`,
          W - margin - 16,
          y + 26
        );
        ctx.textAlign = "left";

        y += rowH;
        ctx.strokeStyle = "#EFEFEA";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(margin, y);
        ctx.lineTo(W - margin, y);
        ctx.stroke();
        y += 8;
      }
    }

    pages.push({
      width: W,
      height: H,
      bytes: dataUrlToBytes(canvas.toDataURL("image/jpeg", 0.92)),
    });

    const pdfBlob = buildPdfFromJpegs(pages);
    downloadBlob(pdfBlob, `gelir-gider-raporu-${dateStamp()}.pdf`);
  }

  async function shareTransactionsJson(transactions) {
    const payload = {
      app: "sade-gelir-gider",
      version: 1,
      exportedAt: new Date().toISOString(),
      transactions,
    };

    const jsonText = JSON.stringify(payload, null, 2);
    const filename = `gelir-gider-kayitlari-${dateStamp()}.json`;
    const blob = new Blob([jsonText], { type: "application/json" });

    if (typeof File === "function" && navigator.canShare) {
      const file = new File([blob], filename, { type: "application/json" });
      if (navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            title: "Gelir & Gider Kayıtları",
            text: `${transactions.length} adet gelir/gider kaydı`,
            files: [file],
          });
          return "shared";
        } catch (err) {
          if (err && err.name === "AbortError") {
            return "cancelled";
          }
        }
      }
    }

    downloadBlob(blob, filename);
    return "downloaded";
  }

  function parseImportedJson(rawText) {
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error("Geçersiz JSON dosyası.");
    }

    const list = Array.isArray(parsed)
      ? parsed
      : parsed && Array.isArray(parsed.transactions)
        ? parsed.transactions
        : null;

    if (!list) {
      throw new Error("Dosyada geçerli kayıt listesi bulunamadı.");
    }

    const valid = [];
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      if (item.type !== "income" && item.type !== "expense") continue;

      const amount = Number(item.amount);
      if (!Number.isFinite(amount) || amount <= 0) continue;

      const title = typeof item.title === "string" ? item.title.trim() : "";
      if (!title) continue;

      const note = typeof item.note === "string" ? item.note.trim() : "";
      const dateObj = new Date(item.createdAt);
      const createdAt = Number.isNaN(dateObj.getTime())
        ? new Date().toISOString()
        : dateObj.toISOString();

      const id =
        typeof item.id === "string" && item.id.trim()
          ? item.id.trim()
          : `${createdAt}-${item.type}-${Math.round(amount * 100)}-${title}`;

      valid.push({
        id,
        type: item.type,
        amount: Math.round(amount * 100) / 100,
        title: title.slice(0, 80),
        note: note.slice(0, 160),
        createdAt,
      });
    }

    if (valid.length === 0) {
      throw new Error("Dosyada içe aktarılacak geçerli kayıt yok.");
    }

    return valid;
  }

  global.GelirGiderIO = {
    exportTransactionsXlsx,
    exportTransactionsPdf,
    shareTransactionsJson,
    parseImportedJson,
  };
})(window);
