import PDFDocument from "pdfkit";
import { Writable } from "stream";
import { robotoBase64 } from "./fontBase64.js";

export function generateAuditPdf(data: any, contractAddress: string, chain: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: "A4" });
    const chunks: Buffer[] = [];

    // Берем шрифт из Base64 (гарантированно работает везде)
    const fontBuffer = Buffer.from(robotoBase64, "base64");
    doc.registerFont("Roboto", fontBuffer);
    doc.font("Roboto");

    const stream = new Writable({
      write(chunk, encoding, callback) {
        chunks.push(chunk);
        callback();
      },
    });

    stream.on("finish", () => resolve(Buffer.concat(chunks)));
    doc.pipe(stream);

    // --- ШАПКА ---
    doc.fontSize(22).fillColor("#2c3e50").text("EZ Smart Contract Auditor", { align: "center" });
    doc.moveDown();
    doc.fontSize(14).fillColor("#7f8c8d").text("AI-Powered Security Report", { align: "center" });
    doc.moveDown(2);

    // --- ИНФО ---
    doc.fontSize(12).fillColor("#000000").text("Contract Details", { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(10).text(`Address: ${contractAddress}`);
    doc.text(`Network: ${chain.toUpperCase()}`);
    doc.text(`Date: ${new Date().toUTCString()}`);
    doc.moveDown(1.5);

    // --- ОЦЕНКА ---
    doc.fontSize(12).text("Security Score", { underline: true });
    doc.moveDown(0.5);
    const score = Number(data.score) || 0;
    doc.fontSize(36).fillColor(score >= 80 ? "#27ae60" : "#e74c3c").text(`${score}/100`);
    doc.moveDown(1);

    // --- РЕЗЮМЕ ---
    doc.fontSize(12).fillColor("#000000").text("Summary", { underline: true });
    doc.moveDown(0.5);
    const summary = typeof data.summary === "string" ? data.summary : "No summary available.";
    doc.fontSize(10).text(summary, { align: "justify" });
    doc.moveDown(1.5);

    // --- РИСКИ ---
    doc.fontSize(12).text("Risks Found", { underline: true });
    doc.moveDown(0.5);
    
    if (Array.isArray(data.risks) && data.risks.length > 0) {
      data.risks.forEach((risk: any, index: number) => {
        const riskText = typeof risk === "string" ? risk : JSON.stringify(risk);
        doc.fontSize(10).text(`${index + 1}. ${riskText}`, { align: "justify" });
        doc.moveDown(0.3);
      });
    } else {
      doc.fontSize(10).text("No critical risks detected.");
    }

    doc.end();
  });
}
